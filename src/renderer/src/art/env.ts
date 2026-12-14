import type Phaser from 'phaser'
import type { GuardDef, Level, Rect, State } from '../game/rules'
import { TUNE } from '../game/rules'
import { hex, PAL, snapToPalette } from './palette'
import { artKey } from './actors'
import { CHECKPOINT, GOLDEN_PAINTING, GUARD } from './sprites'

const art = {
  masonry: new URL('../assets/env/church-masonry.png', import.meta.url).href,
  window: new URL('../assets/env/church-window.png', import.meta.url).href,
  sconce: new URL('../assets/env/church-sconce.png', import.meta.url).href,
  stone: new URL('../assets/env/old-castle-stone.png', import.meta.url).href,
  ledge: new URL('../assets/env/gothic-castle-ledge.png', import.meta.url).href,
  ladder: new URL('../assets/env/castle-ladder.png', import.meta.url).href,
  chandelier: new URL('../assets/env/castle-chandelier.png', import.meta.url).href,
  door: new URL('../assets/env/castle-door.png', import.meta.url).href,
  banner: new URL('../assets/env/castle-banner.png', import.meta.url).href,
}
type Sheet = keyof typeof art
const sheets = Object.keys(art) as Sheet[]
const key = (sheet: Sheet) => `museum-${sheet}`
const rawKey = (sheet: Sheet) => `${key(sheet)}-source`
const T = 16
const OVERLAY = 'museum-light'
const HALL = 'museum-hall'

export function preloadEnvironment(scene: Phaser.Scene): void {
  for (const sheet of sheets) {
    if (!scene.textures.exists(key(sheet))) scene.load.image(rawKey(sheet), art[sheet])
  }
}

function registerSheets(scene: Phaser.Scene): void {
  for (const sheet of sheets) {
    if (scene.textures.exists(key(sheet))) continue
    const source = scene.textures.get(rawKey(sheet)).getSourceImage() as HTMLImageElement
    const texture = scene.textures.createCanvas(key(sheet), source.width, source.height)!
    const ctx = texture.context
    ctx.drawImage(source, 0, 0)
    const pixels = ctx.getImageData(0, 0, source.width, source.height)
    // Preserve the shaded stonework while shifting the castle's green and ochre to blue-violet.
    if (sheet === 'stone' || sheet === 'ledge') {
      for (let i = 0; i < pixels.data.length; i += 4) {
        const [r, g, b] = pixels.data.subarray(i, i + 3)
        if (sheet === 'ledge' && r > g * 1.15 && r > 60) continue
        const luma = r * 0.21 + g * 0.72 + b * 0.07
        pixels.data.set([luma + 19, luma + 13, luma + 39], i)
      }
    }
    pixels.data.set(snapToPalette(pixels.data))
    ctx.putImageData(pixels, 0, 0)
    texture.refresh()
    scene.textures.remove(rawKey(sheet))
  }
}

type Layer = { name: string; data?: number[] }
type Plan = { width: number; height: number; layers: Layer[] }

export function drawEnvironment(scene: Phaser.Scene, plan: Plan, level: Level, viewWidth: number, viewHeight: number): MuseumLighting {
  registerSheets(scene)
  const width = plan.width * T, height = plan.height * T
  const getLayer = (name: string) => plan.layers.find((layer) => layer.name === name)!.data!
  const ground = getLayer('ground'), ladders = getLayer('ladders'), decor = getLayer('decor')
  const hall = scene.textures.createCanvas(HALL, width, height)!
  const ctx = hall.context
  ctx.imageSmoothingEnabled = false
  const fill = (color: number, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = hex(color)
    ctx.fillRect(x, y, w, h)
  }
  const images = Object.fromEntries(sheets.map((sheet) => [
    sheet, scene.textures.get(key(sheet)).getSourceImage()
  ])) as Record<Sheet, HTMLCanvasElement>
  const tile = (sheet: Sheet, sx: number, sy: number, x: number, y: number) => {
    ctx.drawImage(images[sheet], sx, sy, T, T, x, y, T, T)
  }
  const prop = (sheet: Sheet, x: number, y: number, w: number, h: number) => {
    ctx.drawImage(images[sheet], x, y, w, h)
  }
  const visit = (draw: (x: number, y: number, i: number, col: number, row: number) => void) => {
    for (let i = 0; i < ground.length; i++) {
      const col = i % plan.width, row = Math.floor(i / plan.width)
      draw(col * T, row * T, i, col, row)
    }
  }

  // Recessed ashlar, with a dado and cornice at each gallery's solid perimeter.
  fill(PAL.night1, 0, 0, width, height)
  visit((x, y, i, col, row) => {
    if (ground[i]) return
    ctx.globalAlpha = 0.65
    tile('masonry', 0, (row + (col % 3 === 0 ? 1 : 0)) % 3 * T, x, y)
    ctx.globalAlpha = 1
    if (ground[i + plan.width] === 1) {
      fill(PAL.night2, x, y + 5, T, 11)
      fill(PAL.night3, x, y + 5, T, 2)
      fill(PAL.night1, x + 1, y + 9, T - 2, 6)
    }
    if (ground[i - plan.width] === 1) {
      fill(PAL.night3, x, y, T, 3)
      fill(PAL.night0, x, y + 3, T, 2)
      fill(PAL.night2, x, y + 5, T, 2)
    }
  })

  const lamps: { x: number; y: number; radius: number }[] = []
  const windows: { x: number; y: number }[] = []
  const shadows = [...level.shadows]
  visit((x, y, i) => {
    switch (decor[i]) {
      case 9: {
        const plinth = scene.textures.get(artKey('plinth')).getSourceImage() as HTMLCanvasElement
        ctx.drawImage(plinth, x + 8 - plinth.width / 2, y + T - plinth.height)
        lamps.push({ x: x + 8, y: y + 3, radius: 29 })
        break
      }
      case 10: {
        const post = scene.textures.get(artKey('ropePost')).getSourceImage() as HTMLCanvasElement
        const rope = scene.textures.get(artKey('ropeSegment')).getSourceImage() as HTMLCanvasElement
        ctx.drawImage(rope, x, y + T - 12)
        for (const dx of [0, 15]) ctx.drawImage(post, x + dx - Math.floor(post.width / 2), y + T - post.height)
        break
      }
      case 5:
        prop('window', x - 12, y - 19, 40, 102)
        windows.push({ x: x + 8, y: y + 49 })
        break
      case 6:
        prop('sconce', x - 9, y - 12, 34, 51)
        lamps.push({ x: x + 8, y: y + 10, radius: 27 })
        break
      case 7:
        prop('banner', x - 2, y, 20, 42)
        break
    }
  })
  visit((x, y, i) => {
    if (decor[i] === 8) {
      fill(PAL.marble0, x + 7, y - 16, 2, 22)
      prop('chandelier', x - 19, y + 5, 54, 55)
      lamps.push({ x: x + 8, y: y + 23, radius: 37 })
    }
  })
  const { exit } = level
  prop('door', exit.x - 22, exit.y - 66, 44, 66)
  lamps.push({ x: exit.x, y: exit.y - 40, radius: 31 })

  // Deep reveals anchor the freestanding columns and ladder wells in the architecture.
  for (const shaft of level.shadows) {
    fill(PAL.night0, shaft.x - 4, shaft.y, shaft.w + 8, shaft.h)
    fill(PAL.night3, shaft.x - 4, shaft.y, 2, shaft.h)
    fill(PAL.night2, shaft.x + shaft.w + 2, shaft.y, 2, shaft.h)
  }
  visit((x, y, i) => {
    if (decor[i] !== 3) return
    if (decor[i - plan.width] !== 3) {
      let h = T
      while (decor[i + h / T * plan.width] === 3) h += T
      shadows.push({ x, y, w: T, h })
    }
    fill(PAL.night0, x, y, T, T)
    fill(PAL.night3, x + 3, y, 10, T)
    fill(PAL.night4, x + 4, y, 3, T)
    fill(PAL.night2, x + 7, y, 1, T)
    fill(PAL.night2, x + 11, y, 2, T)
    fill(PAL.night2, x + 3, y + 15, 10, 1)
    if (decor[i - plan.width] !== 3 || decor[i + plan.width] !== 3) {
      const edge = decor[i - plan.width] !== 3 ? y : y + 10
      fill(PAL.night2, x, edge, T, 6)
      fill(PAL.night5, x, edge, T, 1)
      fill(PAL.night4, x + 1, edge + 2, T - 2, 2)
    }
  })

  const displayCase = scene.textures.get(artKey('displayCase')).getSourceImage() as HTMLCanvasElement
  visit((x, y, i, col, row) => {
    if (ladders[i]) prop('ladder', x + 1, y, 14, T)
    const top = !ground[i - plan.width] && row > 0
    if (ground[i] === 1) {
      fill(PAL.night2, x, y, T, T)
      if (top) {
        tile('ledge', col % 2 * T, 0, x, y)
        fill(PAL.marble2, x, y, T, 2)
        fill(PAL.marble0, x + T - 1, y, 1, 3)
      } else {
        tile('stone', 0, (col + row) % 3 === 0 ? 32 : 0, x, y)
      }
    }
    if (ground[i] && !ground[i + plan.width] && row < plan.height - 1 && col % 3 === 1) {
      fill(PAL.night1, x + 2, y + T, 9, 3)
      fill(PAL.night3, x + 3, y + T, 6, 6)
      fill(PAL.night2, x + 3, y + T + 6, 3, 3)
    }
    if (ground[i] === 4) {
      if (y >= 352 && y < 416) {
        // Use a two-tile vitrine when the adjacent tile belongs to this same shelf.
        let first = col
        while (first > 0 && ground[i - (col - first) - 1] === 4) first--
        if ((col - first) % 2) return
        if (col + 1 < plan.width && ground[i + 1] === 4) {
          ctx.drawImage(displayCase, 0, 0, 32, 24, x, y, T * 2, T)
          return
        }
      }
      // Modular glass vitrines with timber frames and an object on each shelf.
      fill(PAL.wood0, x, y, T, T)
      fill(PAL.wood2, x, y + 1, T, 1)
      fill(PAL.guard1, x + 2, y + 3, T - 3, 10)
      fill(PAL.night2, x + 3, y + 5, T - 5, 8)
      fill(PAL.moon0, x + 3, y + 4, 1, 4)
      fill(PAL.gold0, x + 7, y + 10, 5, 3)
      fill(PAL.marble1, x + 8, y + 7, 3, 4)
      fill(PAL.wood2, x, y + 13, T, 2)
      if (top) fill(PAL.marble1, x, y, T, 1)
    }
  })
  hall.refresh()
  scene.add.image(0, 0, HALL).setOrigin(0)
  const light = new MuseumLighting(scene, width, height, viewWidth, viewHeight, level, shadows, windows, lamps)
  scene.events.once('shutdown', () => {
    scene.textures.remove(HALL)
    scene.textures.remove(OVERLAY)
  })
  return light
}

function polygon(ctx: CanvasRenderingContext2D, points: number[]): void {
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
}

function glowGradient(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number): CanvasGradient {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r)
  gradient.addColorStop(0, `rgba(${color}, ${alpha})`)
  gradient.addColorStop(1, `rgba(${color}, 0)`)
  return gradient
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number): void {
  ctx.fillStyle = glowGradient(ctx, x, y, r, color, alpha)
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

type Glow = Rect & { color: CanvasGradient }
type Accent = Glow & { cutout: CanvasGradient; visible: boolean }
type Lantern = { x: number; y: number; end: number; glow: Glow; beam: CanvasGradient }
type GuardLight = { guard: GuardDef; away: Lantern; warn: Lantern; watch: Lantern; frame: number }
const WARN_STEPS = 32
const AWAY = WARN_STEPS + 1
const WATCH = AWAY + 1
const HIDDEN = -1

export class MuseumLighting {
  private readonly ambient: HTMLCanvasElement
  private readonly texture: Phaser.Textures.CanvasTexture
  private readonly image: Phaser.GameObjects.Image
  private readonly lanterns: GuardLight[]
  private readonly painting?: Accent
  private readonly checkpoints: Accent[]
  private left = Infinity
  private top = Infinity
  private viewLeft = 0
  private viewTop = 0
  private viewRight = 0
  private viewBottom = 0

  constructor(
    scene: Phaser.Scene, width: number, height: number,
    private readonly viewWidth: number, private readonly viewHeight: number,
    level: Level, private readonly shadows: Rect[],
    windows: { x: number; y: number }[], lamps: { x: number; y: number; radius: number }[]
  ) {
    this.ambient = document.createElement('canvas')
    this.ambient.width = width
    this.ambient.height = height
    const ctx = this.ambient.getContext('2d')!
    ctx.fillStyle = 'rgba(14, 11, 26, 0.49)'
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'destination-out'
    for (const w of windows) glow(ctx, w.x, w.y - 16, 54, '0,0,0', 0.55)
    for (const l of lamps) glow(ctx, l.x, l.y, l.radius, '0,0,0', 0.59)
    ctx.globalCompositeOperation = 'source-over'
    for (const w of windows) {
      const shaft = ctx.createLinearGradient(0, w.y - 19, 0, w.y + 80)
      shaft.addColorStop(0, 'rgba(158, 192, 232, 0.19)')
      shaft.addColorStop(1, 'rgba(90, 122, 176, 0)')
      ctx.fillStyle = shaft
      polygon(ctx, [w.x - 9, w.y - 19, w.x + 9, w.y - 19, w.x + 55, w.y + 80, w.x + 5, w.y + 80])
      ctx.fill()
    }
    for (const l of lamps) glow(ctx, l.x, l.y, l.radius, '232,184,74', 0.16)
    this.texture = scene.textures.createCanvas(OVERLAY, viewWidth, viewHeight)!
    this.image = scene.add.image(0, 0, OVERLAY).setOrigin(0).setDepth(10)

    const surface = this.texture.context
    const makeGlow = (x: number, y: number, r: number, color: string, alpha: number): Glow => ({
      x: x - r, y: y - r, w: r * 2, h: r * 2, color: glowGradient(surface, x, y, r, color, alpha)
    })
    const accent = (x: number, y: number, r: number, alpha: number): Accent => ({
      ...makeGlow(x, y, r, '255,224,138', alpha),
      cutout: glowGradient(surface, x, y, r, '0,0,0', 0.72), visible: false
    })
    if (level.painting) this.painting = accent(level.painting.x, level.painting.y - GOLDEN_PAINTING.size.h / 2, 42, 0.24)
    this.checkpoints = level.checkpoints.map((c) => accent(c.x, c.y - CHECKPOINT.size.h + CHECKPOINT.light.y, 24, 0.29))

    this.lanterns = level.guards.map((guard) => {
      const makeLantern = (anim: 'stand' | 'turn' | 'watch', facing: number): Lantern => {
        const pin = GUARD.lantern[anim]
        const x = guard.x - GUARD.size.w / 2 + (facing < 0 ? GUARD.size.w - 1 - pin.x : pin.x)
        const y = guard.y - GUARD.size.h + pin.y
        const end = facing < 0 ? guard.zone.x : guard.zone.x + guard.zone.w
        const watch = anim === 'watch'
        const beam = surface.createLinearGradient(x, y, end === x ? end + facing : end, y)
        beam.addColorStop(0, watch ? 'rgba(255,240,160,0.48)' : 'rgba(255,240,160,0.19)')
        beam.addColorStop(1, watch ? 'rgba(232,184,74,0.26)' : 'rgba(232,184,74,0.06)')
        const glow = anim === 'stand' ? makeGlow(x, y, 12, '232,184,74', 0.23)
          : makeGlow(x, y, watch ? 25 : 16, '255,244,214', watch ? 0.68 : 0.29)
        return { x, y, end, glow, beam }
      }
      return { guard, away: makeLantern('stand', -guard.facing), warn: makeLantern('turn', guard.facing),
        watch: makeLantern('watch', guard.facing), frame: HIDDEN }
    })
  }

  draw(camera: Phaser.Cameras.Scene2D.Camera, state: State, level: Level, passed?: ReadonlySet<number>): void {
    // PRE_RENDER runs after Phaser updates follow scroll. Use exact view edges rather than
    // the camera's rounded worldView, and keep the texture on the world pixel grid.
    const dx = camera.width * camera.originX * (1 - 1 / camera.zoomX)
    const dy = camera.height * camera.originY * (1 - 1 / camera.zoomY)
    this.viewLeft = camera.scrollX + dx
    this.viewTop = camera.scrollY + dy
    this.viewRight = this.viewLeft + camera.width / camera.zoomX
    this.viewBottom = this.viewTop + camera.height / camera.zoomY
    const left = Math.floor(this.viewLeft), top = Math.floor(this.viewTop)
    let dirty = left !== this.left || top !== this.top

    for (let i = 0; i < this.lanterns.length; i++) {
      const light = this.lanterns[i], g = state.guards[i]
      let frame = g.phase === 'away' ? AWAY : g.phase === 'watch' ? WATCH
        : Math.round((1 - g.phaseLeft / TUNE.warn) * WARN_STEPS)
      if (!this.guardVisible(light, frame)) frame = HIDDEN
      if (frame !== light.frame) { light.frame = frame; dirty = true }
    }
    if (this.painting && this.showAccent(this.painting, !state.loot)) dirty = true
    for (let i = 0; i < this.checkpoints.length; i++) {
      const c = level.checkpoints[i]
      const on = passed ? passed.has(i) : c.x === state.checkpoint.x && c.y === state.checkpoint.y
      if (this.showAccent(this.checkpoints[i], on)) dirty = true
    }
    if (!dirty) return

    this.left = left
    this.top = top
    this.image.setPosition(left, top)
    const ctx = this.texture.context
    ctx.clearRect(0, 0, this.viewWidth, this.viewHeight)
    // Static wall lights are baked once. Copy only the viewport's portion.
    ctx.drawImage(this.ambient, left, top, this.viewWidth, this.viewHeight, 0, 0, this.viewWidth, this.viewHeight)
    ctx.setTransform(1, 0, 0, 1, -left, -top)
    for (const light of this.lanterns) {
      const { frame } = light
      if (frame !== HIDDEN) this.drawGuard(ctx, light.guard.zone,
        frame === AWAY ? light.away : frame === WATCH ? light.watch : light.warn, frame)
    }
    for (const r of this.shadows) {
      if (r.x >= left + this.viewWidth || r.x + r.w <= left || r.y >= top + this.viewHeight || r.y + r.h <= top) continue
      ctx.clearRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = 'rgba(14, 11, 26, 0.58)'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    }
    if (this.painting?.visible) this.drawAccent(ctx, this.painting)
    for (const light of this.checkpoints) if (light.visible) this.drawAccent(ctx, light)
    ctx.resetTransform()
    this.texture.refresh()
  }

  private intersects(left: number, top: number, right: number, bottom: number): boolean {
    return left < this.viewRight && right > this.viewLeft && top < this.viewBottom && bottom > this.viewTop
  }

  private guardVisible(light: GuardLight, frame: number): boolean {
    const z = light.guard.zone
    if (frame === WATCH) return this.intersects(z.x, z.y, z.x + z.w, z.y + z.h)
    const { x, y, end, glow } = frame === AWAY ? light.away : light.warn
    const far = frame === AWAY ? x : x + (end - x) * frame / WARN_STEPS
    const spread = frame === AWAY ? 0 : frame / WARN_STEPS * 0.78 * z.h
    return this.intersects(
      Math.max(z.x, Math.min(glow.x, far)), Math.max(z.y, Math.min(glow.y, y - spread * 0.62)),
      Math.min(z.x + z.w, Math.max(glow.x + glow.w, far)), Math.min(z.y + z.h, Math.max(glow.y + glow.h, y + spread * 0.56))
    )
  }

  private showAccent(light: Accent, on: boolean): boolean {
    const visible = on && this.intersects(light.x, light.y, light.x + light.w, light.y + light.h)
    if (visible === light.visible) return false
    light.visible = visible
    return true
  }

  private drawAccent(ctx: CanvasRenderingContext2D, light: Accent): void {
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = light.cutout
    ctx.fillRect(light.x, light.y, light.w, light.h)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = light.color
    ctx.fillRect(light.x, light.y, light.w, light.h)
  }

  private drawGuard(ctx: CanvasRenderingContext2D, z: Rect, { x, y, end, glow, beam }: Lantern, frame: number): void {
    ctx.save()
    ctx.beginPath()
    ctx.rect(z.x, z.y, z.w, z.h)
    ctx.clip()
    if (frame !== AWAY) {
      const watch = frame === WATCH
      const progress = watch ? 1 : frame / WARN_STEPS
      if (watch) {
        ctx.fillStyle = 'rgba(232,184,74,0.07)'
        ctx.fillRect(z.x, z.y, z.w, z.h)
      }
      const far = x + (end - x) * progress
      const spread = (watch ? 1 : progress * 0.78) * z.h
      ctx.beginPath()
      ctx.moveTo(x, y - 2)
      ctx.lineTo(far, y - spread * 0.62)
      ctx.lineTo(far, y + spread * 0.56)
      ctx.lineTo(x, y + 3)
      ctx.closePath()
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = watch ? 'rgba(0,0,0,0.96)' : 'rgba(0,0,0,0.32)'
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = beam
      ctx.fill()
    }
    ctx.fillStyle = glow.color
    ctx.fillRect(glow.x, glow.y, glow.w, glow.h)
    ctx.restore()
  }
}
