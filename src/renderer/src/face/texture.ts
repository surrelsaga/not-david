import type Phaser from 'phaser'
import { signals } from '../signals'
import { cropBox, FACE_W, FACE_H, recolour, type Look, type SkinPalette } from './crop'

function canvas(): HTMLCanvasElement {
  const face = document.createElement('canvas')
  face.width = FACE_W
  face.height = FACE_H
  return face
}

const face = canvas()
const ctx = face.getContext('2d', { willReadFrequently: true })!
ctx.fillStyle = '#b57e5a'
ctx.fillRect(0, 0, FACE_W, FACE_H)
ctx.fillStyle = '#2a1a14'
ctx.fillRect(8, 16, 4, 4)
ctx.fillRect(20, 16, 4, 4)
ctx.fillRect(12, 27, 8, 3)
let raw = ctx.getImageData(0, 0, FACE_W, FACE_H) // last un-recoloured face (placeholder until the camera gives one)

let lastAt = -Infinity
let lastLook: Look | undefined
let skinPalette: SkinPalette | undefined
let paletteAt = -Infinity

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
    ctx.clearRect(0, 0, FACE_W, FACE_H)
    ctx.save()
    ctx.translate(FACE_W, 0)
    ctx.scale(-1, 1)
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, FACE_W, FACE_H)
    ctx.restore()
    raw = ctx.getImageData(0, 0, FACE_W, FACE_H)
  } else if (existing && look === lastLook) return // no new frame: keep the last image

  const pixels = new ImageData(new Uint8ClampedArray(raw.data), FACE_W, FACE_H)
  const reusePalette = skinPalette && look === lastLook && now >= paletteAt && now - paletteAt < 500
  skinPalette = recolour(pixels.data, FACE_W, FACE_H, look, reusePalette ? skinPalette : undefined)
  if (skinPalette && !reusePalette) paletteAt = now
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
