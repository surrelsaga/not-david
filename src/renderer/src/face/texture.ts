import type Phaser from 'phaser'
import { signals, usingCamera } from '../signals'
import { artKey } from '../art/actors'
import { drawFaceTile, encodeFaceTile, readFaceTile } from '../../../shared/face-tile.mjs'
import { RemoteFaces } from './remote'
import { cropBox, FACE_W, FACE_H, medianFilter, recolour, unsharpMask, type Look, type SkinPalette } from './crop'

function canvas(w = FACE_W, h = FACE_H): HTMLCanvasElement {
  const face = document.createElement('canvas')
  face.width = w
  face.height = h
  return face
}

const face = canvas()
const ctx = face.getContext('2d', { willReadFrequently: true })!
const raw = ctx.getImageData(0, 0, FACE_W, FACE_H) // last cleaned face, before recolouring
const pixels = ctx.createImageData(FACE_W, FACE_H)

const WORK_W = 3 * FACE_W, WORK_H = 3 * FACE_H
const work = canvas(WORK_W, WORK_H)
const workCtx = work.getContext('2d', { willReadFrequently: true })!
const filtered = workCtx.createImageData(WORK_W, WORK_H)
workCtx.setTransform(-1, 0, 0, 1, WORK_W, 0)
ctx.imageSmoothingEnabled = true
ctx.imageSmoothingQuality = 'high'

let lastAt = -Infinity
let frameAt = -Infinity
let frameSource: typeof signals.source = null
let lastLook: Look | undefined
let skinPalette: SkinPalette | undefined
let paletteAt = -Infinity

export interface CaughtFace {
  canvas: HTMLCanvasElement
  caption: string
}

export const wallKey = 'wall-of-shame'
export const wallTexture = (index: number): string => `caught-face-${index}`
const remoteKey = 'remote-faces'
const remoteTexture = (id: string): string => `remote-face-${id}`

function remoteFaces(game: Phaser.Game): RemoteFaces<HTMLCanvasElement> | undefined {
  return game.registry.get(remoteKey)
}

export function clearRemoteFaces(game: Phaser.Game): void {
  remoteFaces(game)?.clear()
  game.registry.remove(remoteKey)
}

export function receiveFace(game: Phaser.Game, id: string, tile: string | null, detach: (id: string) => void): void {
  let faces = remoteFaces(game)
  if (tile === null) { faces?.remove(id); return }
  const bytes = readFaceTile(tile)
  if (!bytes) return
  if (!faces) {
    faces = new RemoteFaces((playerId) => {
      detach(playerId)
      game.textures.remove(remoteTexture(playerId))
    })
    game.registry.set(remoteKey, faces)
  }
  const now = performance.now(), key = remoteTexture(id)
  const texture = faces.get(id, now)
    ? game.textures.get(key) as Phaser.Textures.CanvasTexture
    : game.textures.createCanvas(key, FACE_W, FACE_H)!
  const context = texture.getContext()
  const image = context.createImageData(FACE_W, FACE_H)
  drawFaceTile(bytes, image.data)
  context.putImageData(image, 0, 0)
  texture.refresh()
  faces.set(id, texture.canvas, now)
}

export function latestFaceTexture(game: Phaser.Game, id: string, now: number): Phaser.Textures.Texture | undefined {
  if (remoteFaces(game)?.get(id, now)) return game.textures.get(remoteTexture(id))
}

export function clearCaughtFaces(game: Phaser.Game): void {
  const wall: CaughtFace[] | undefined = game.registry.get(wallKey)
  wall?.forEach(({ canvas }, index) => {
    const key = wallTexture(index)
    if (game.textures.exists(key)) game.textures.remove(key)
    canvas.width = canvas.height = 0
  })
  if (wall) wall.length = 0
  game.registry.remove(wallKey)
  if (game.textures.exists('caughtcam')) {
    const snapshot = game.textures.get('caughtcam').getSourceImage() as HTMLCanvasElement
    game.textures.remove('caughtcam')
    snapshot.width = snapshot.height = 0
  }
}

export function clearFace(game: Phaser.Game): void {
  clearCaughtFaces(game)
  clearRemoteFaces(game)
  ctx.clearRect(0, 0, FACE_W, FACE_H)
  workCtx.clearRect(0, 0, WORK_W, WORK_H)
  for (const buffer of [raw, pixels, filtered]) buffer.data.fill(0)
  lastAt = paletteAt = frameAt = -Infinity
  frameSource = null
  lastLook = skinPalette = undefined
  if (game.textures.exists('face')) {
    const texture = game.textures.get('face') as Phaser.Textures.CanvasTexture
    texture.clear()
  }
}

export function localHeadTexture(): string {
  return usingCamera && (!signals.ready || !frameSource || frameSource !== signals.source) ? artKey('stoneHead') : 'face'
}

export function canSendFace(): boolean {
  const source = signals.source
  if (!source || source !== frameSource || !signals.head || signals.validationCode !== 0 || performance.now() - frameAt > 250) return false
  if (!(source instanceof HTMLVideoElement)) return true
  const track = (source.srcObject as MediaStream | null)?.getVideoTracks()[0]
  return !!track && track.readyState === 'live' && track.enabled && !track.muted && !source.paused
}

export function localFaceTile(): string | undefined {
  return encodeFaceTile(pixels.data)
}

export function sourceSize(source: HTMLVideoElement | HTMLCanvasElement): { w: number; h: number } {
  return 'videoWidth' in source
    ? { w: source.readyState >= 2 ? source.videoWidth : 0, h: source.videoHeight }
    : { w: source.width, h: source.height }
}

export function updateFace(game: Phaser.Game, look: Look, now: number): void {
  const existing = game.textures.exists('face')
  if (existing && look === lastLook && now >= lastAt && now - lastAt < 1000 / 15) return
  const source = signals.source, head = signals.head
  const { w, h } = source ? sourceSize(source) : { w: 0, h: 0 }
  if (source && head && head.size > 0 && w && h) {
    const { sx, sy, sw, sh } = cropBox(head, w, h)
    workCtx.clearRect(0, 0, WORK_W, WORK_H)
    workCtx.drawImage(source, sx, sy, sw, sh, 0, 0, WORK_W, WORK_H)
    // Canvas readback supplies its own ImageData. Reuse the destination for each filter.
    medianFilter(workCtx.getImageData(0, 0, WORK_W, WORK_H).data, filtered.data, WORK_W, WORK_H)
    workCtx.putImageData(filtered, 0, 0)
    ctx.clearRect(0, 0, FACE_W, FACE_H)
    ctx.drawImage(work, 0, 0, FACE_W, FACE_H)
    unsharpMask(ctx.getImageData(0, 0, FACE_W, FACE_H).data, raw.data, FACE_W, FACE_H)
    frameAt = performance.now()
    frameSource = source
  } else if (existing && look === lastLook) return // no new frame: keep the last image

  pixels.data.set(raw.data)
  const reusePalette = skinPalette && now >= paletteAt && now - paletteAt < 500
  const palette = recolour(pixels.data, FACE_W, FACE_H, look, reusePalette ? skinPalette : undefined)
  if (palette && !reusePalette) {
    skinPalette = palette
    paletteAt = now
  }
  ctx.putImageData(pixels, 0, 0)
  const texture = existing
    ? game.textures.get('face') as Phaser.Textures.CanvasTexture
    : game.textures.createCanvas('face', FACE_W, FACE_H)!
  texture.getContext().putImageData(pixels, 0, 0)
  texture.refresh()
  lastLook = look
  lastAt = now
}

export function snapshotFace(): HTMLCanvasElement {
  const copy = canvas()
  copy.getContext('2d')!.drawImage(face, 0, 0)
  return copy
}
