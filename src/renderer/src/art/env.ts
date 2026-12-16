import type Phaser from 'phaser'
import type { GuardDef, Level, Rect, State } from '../game/rules'
import { TUNE } from '../game/rules'
import { HALL_PAL_KEYS, hex, PAL, snapToPalette } from './palette'
import { artKey, type Theme } from './actors'
import {
  buildHangingBrazierFrame,
  buildTorchFrame,
  remapEgyptBrazier,
  remapEgyptGlyphs,
  remapEgyptRuins,
  remapEgyptTomb,
  remapEgyptTorch
} from './egypt-tiles'
import { CHECKPOINT, GOLDEN_PAINTING, GUARD } from './sprites'

const hallArt = {
  masonry: new URL('../assets/env/church-masonry.png', import.meta.url).href,
  window: new URL('../assets/env/church-window.png', import.meta.url).href,
  sconce: new URL('../assets/env/church-sconce.png', import.meta.url).href,
  stone: new URL('../assets/env/old-castle-stone.png', import.meta.url).href,
  ledge: new URL('../assets/env/gothic-castle-ledge.png', import.meta.url).href,
  ladder: new URL('../assets/env/castle-ladder.png', import.meta.url).href,
  chandelier: new URL('../assets/env/castle-chandelier.png', import.meta.url).href,
  door: new URL('../assets/env/castle-door.png', import.meta.url).href,
  banner: new URL('../assets/env/castle-banner.png', import.meta.url).href
}
const egyptArt = {
  egyptTomb: new URL('../assets/env/egyptian-tomb.png', import.meta.url).href,
  egyptRuins: new URL('../assets/env/classical-ruin-tiles.png', import.meta.url).href,
  egyptBrazier: new URL('../assets/env/grotto-torch.png', import.meta.url).href,
  egyptTorch: new URL('../assets/env/egypt-torch.png', import.meta.url).href,
  egyptGlyphs: new URL('../assets/env/egypt-hieroglyphs.png', import.meta.url).href
}
const art = { ...hallArt, ...egyptArt }
type Sheet = keyof typeof art
type EgyptSheet = keyof typeof egyptArt
const sheets = Object.keys(art) as Sheet[]
const key = (sheet: Sheet) => `museum-${sheet}`
const rawKey = (sheet: Sheet) => `${key(sheet)}-source`
const TORCH_FRAMES = 5
const BRAZIER_FRAMES = 3
const TORCH_KEY = (i: number) => `museum-egypt-torch-${i}`
const BRAZIER_KEY = (i: number) => `museum-egypt-brazier-${i}`
const HANGING_BRAZIER_KEY = (i: number) => `museum-egypt-hanging-brazier-${i}`
const TORCH_ANIM = 'museum-egypt-torch:burn'
const BRAZIER_ANIM = 'museum-egypt-brazier:burn'
const HANGING_BRAZIER_ANIM = 'museum-egypt-hanging-brazier:burn'
const T = 16
const OVERLAY = 'museum-light'
const HALL = 'museum-hall'

const EGYPT_REMAP: Record<EgyptSheet, (data: Uint8ClampedArray, w: number, h: number) => Uint8ClampedArray> = {
  egyptTomb: (d) => remapEgyptTomb(d),
  egyptRuins: (d) => remapEgyptRuins(d),
  egyptBrazier: (d, w, h) => remapEgyptBrazier(d, w, h),
  egyptTorch: (d) => remapEgyptTorch(d),
  egyptGlyphs: (d) => remapEgyptGlyphs(d)
}

export function preloadEnvironment(scene: Phaser.Scene): void {
  for (const sheet of sheets) {
    if (!scene.textures.exists(key(sheet))) scene.load.image(rawKey(sheet), art[sheet])
  }
}

function registerFrameTexture(scene: Phaser.Scene, texKey: string, w: number, h: number, data: Uint8ClampedArray): void {
  if (scene.textures.exists(texKey)) return
  const tex = scene.textures.createCanvas(texKey, w, h)!
  const pixels = tex.context.createImageData(w, h)
  pixels.data.set(data)
  tex.context.putImageData(pixels, 0, 0)
  tex.refresh()
}

function registerAnim(scene: Phaser.Scene, animName: string, keys: string[], frameRate: number): void {
  if (!scene.anims.exists(animName)) {
    scene.anims.create({ key: animName, frames: keys.map((k) => ({ key: k })), frameRate, repeat: -1 })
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
    if (sheet in egyptArt) {
      pixels.data.set(EGYPT_REMAP[sheet as EgyptSheet](pixels.data, source.width, source.height))
      if (sheet === 'egyptTorch') {
        for (let i = 0; i < TORCH_FRAMES; i++) {
          registerFrameTexture(scene, TORCH_KEY(i), T, T, buildTorchFrame(pixels.data, source.width, i))
        }
        registerAnim(scene, TORCH_ANIM, Array.from({ length: TORCH_FRAMES }, (_, i) => TORCH_KEY(i)), 8)
      } else if (sheet === 'egyptBrazier') {
        for (let i = 0; i < BRAZIER_FRAMES; i++) {
          const frame = new Uint8ClampedArray(T * 32 * 4)
          for (let y = 0; y < 32; y++) {
            const src = (y * source.width + i * T) * 4
            frame.set(pixels.data.subarray(src, src + T * 4), y * T * 4)
          }
          registerFrameTexture(scene, BRAZIER_KEY(i), T, 32, frame)
          registerFrameTexture(scene, HANGING_BRAZIER_KEY(i), T, 22, buildHangingBrazierFrame(pixels.data, source.width, i))
        }
        registerAnim(scene, BRAZIER_ANIM, Array.from({ length: BRAZIER_FRAMES }, (_, i) => BRAZIER_KEY(i)), 6)
        registerAnim(scene, HANGING_BRAZIER_ANIM, Array.from({ length: BRAZIER_FRAMES }, (_, i) => HANGING_BRAZIER_KEY(i)), 6)
      }
    } else {
      // Preserve the shaded stonework while shifting the castle's green and ochre to blue-violet.
      if (sheet === 'stone' || sheet === 'ledge') {
        for (let i = 0; i < pixels.data.length; i += 4) {
          const [r, g, b] = pixels.data.subarray(i, i + 3)
          if (sheet === 'ledge' && r > g * 1.15 && r > 60) continue
          const luma = r * 0.21 + g * 0.72 + b * 0.07
          pixels.data.set([luma + 19, luma + 13, luma + 39], i)
        }
      }
      pixels.data.set(snapToPalette(pixels.data, HALL_PAL_KEYS))
    }
    ctx.putImageData(pixels, 0, 0)
    texture.refresh()
    scene.textures.remove(rawKey(sheet))
  }
}

type Layer = { name: string; data?: number[] }
type MapProperty = { name: string; value: unknown }
type Plan = { width: number; height: number; layers: Layer[]; properties?: MapProperty[] }

/** Resolve the visual map theme from map properties or dev hash preview (`theme=egypt`). */
export function resolveTheme(
  plan: Pick<Plan, 'properties'>,
  hash = typeof location !== 'undefined' ? location.hash : '',
  dev = Boolean(import.meta.env.DEV)
): Theme {
  if (dev && /(?:^|[#,&#])theme=egypt(?=$|[,&])/.test(hash)) return 'egypt'
  return plan.properties?.find((p) => p.name === 'theme')?.value === 'egypt' ? 'egypt' : 'hall'
}

export function drawEnvironment(scene: Phaser.Scene, plan: Plan, level: Level, viewWidth: number, viewHeight: number): MuseumLighting {
  registerSheets(scene)
  const theme = resolveTheme(plan)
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

  if (theme === 'egypt') {
    const result = drawEgyptEnvironment(scene, plan, level, {
      width, height, ground, ladders, decor, ctx, images, fill, tile, visit
    })
    hall.refresh()
    scene.add.image(0, 0, HALL).setOrigin(0)
    for (const flame of result.flames) {
      const sprite = scene.add.sprite(flame.x, flame.y, flame.texKey).setOrigin(flame.ox, flame.oy)
      sprite.play({ key: flame.anim, startFrame: flame.startFrame })
    }
    const light = new MuseumLighting(scene, width, height, viewWidth, viewHeight, level, result.shadows, [], result.lamps, 'egypt')
    scene.events.once('shutdown', () => {
      scene.textures.remove(HALL)
      scene.textures.remove(OVERLAY)
    })
    return light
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
  const exit = level.exit
  const doorLeft = Math.max(T, exit.x - 22)
  prop('door', doorLeft, exit.y - 66, 44, 66)
  lamps.push({ x: doorLeft + 22, y: exit.y - 40, radius: 31 })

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
  const light = new MuseumLighting(scene, width, height, viewWidth, viewHeight, level, shadows, windows, lamps, 'hall')
  scene.events.once('shutdown', () => {
    scene.textures.remove(HALL)
    scene.textures.remove(OVERLAY)
  })
  return light
}

type EgyptCtx = {
  width: number
  height: number
  ground: number[]
  ladders: number[]
  decor: number[]
  ctx: CanvasRenderingContext2D
  images: Record<Sheet, HTMLCanvasElement>
  fill: (color: number, x: number, y: number, w: number, h: number) => void
  tile: (sheet: Sheet, sx: number, sy: number, x: number, y: number) => void
  visit: (draw: (x: number, y: number, i: number, col: number, row: number) => void) => void
}

type FlameSpawn = { x: number; y: number; ox: number; oy: number; texKey: string; anim: string; startFrame: number }

function drawEgyptEnvironment(
  scene: Phaser.Scene,
  plan: Plan,
  level: Level,
  { width, height, ground, ladders, decor, ctx, images, fill, tile, visit }: EgyptCtx
): { shadows: Rect[]; lamps: { x: number; y: number; radius: number }[]; flames: FlameSpawn[] } {
  const shadows = [...level.shadows]
  const lamps: { x: number; y: number; radius: number }[] = []
  const flames: FlameSpawn[] = []

  // Deep tomb sandstone masonry walls with warm dado and cavetto cornice along solid edges.
  fill(PAL.tomb1, 0, 0, width, height)
  visit((x, y, i, col, row) => {
    if (ground[i]) return
    ctx.globalAlpha = 0.36
    tile('egyptRuins', 376 + ((col + row) % 2) * T, 80, x, y)
    if ((col + row * 2) % 5 === 0) {
      ctx.globalAlpha = 0.16
      tile('egyptRuins', 264 + (col % 3) * T, 48, x, y)
    }
    ctx.globalAlpha = 1
    if (ground[i + plan.width] === 1) {
      fill(PAL.wood0, x, y + 6, T, 10)
      fill(PAL.sand0, x, y + 6, T, 2)
      fill(PAL.gold0, x, y + 8, T, 1)
      fill(PAL.tomb0, x + 1, y + 10, T - 2, 5)
    }
    if (ground[i - plan.width] === 1) {
      fill(PAL.sand1, x, y, T, 3)
      fill(col % 2 ? PAL.lapis0 : PAL.gold1, x + 2, y + 1, 4, 1)
      fill(col % 2 ? PAL.gold1 : PAL.lapis0, x + 10, y + 1, 4, 1)
      fill(PAL.tomb0, x, y + 3, T, 2)
      fill(PAL.sand0, x, y + 5, T, 2)
    }
  })

  // Decor layer: plinth+urns, ropes, carved wall reliefs, animated torches, hieroglyph bands, braziers.
  visit((x, y, i, col, row) => {
    switch (decor[i]) {
      case 9: {
        const plinth = scene.textures.get(artKey('egyptPlinth')).getSourceImage() as HTMLCanvasElement
        ctx.drawImage(plinth, x + 8 - plinth.width / 2, y + T - plinth.height)
        const tall = col % 2 === 0
        const [sx, sy, sw, sh] = tall ? [488, 128, 16, 32] : [504, 136, 16, 24]
        ctx.drawImage(images.egyptRuins, sx, sy, sw, sh, x, y + T - plinth.height - sh + 2, sw, sh)
        lamps.push({ x: x + 8, y: y - 2, radius: 28 })
        break
      }
      case 10: {
        const post = scene.textures.get(artKey('ropePost')).getSourceImage() as HTMLCanvasElement
        const rope = scene.textures.get(artKey('ropeSegment')).getSourceImage() as HTMLCanvasElement
        ctx.drawImage(rope, x, y + T - 12)
        for (const dx of [0, 15]) ctx.drawImage(post, x + dx - Math.floor(post.width / 2), y + T - post.height)
        break
      }
      case 5: {
        // Wall relief stele replacing Hall moonlit windows (Eye of Horus & Ankh from CC0 glyph sheet).
        const sx0 = x - 12, sy0 = y - 6
        fill(PAL.tomb0, sx0, sy0, 40, 44)
        fill(PAL.sand3, sx0 + 1, sy0 + 1, 38, 2)
        fill(PAL.sand2, sx0 + 1, sy0 + 3, 38, 3)
        fill(PAL.lapis0, sx0 + 2, sy0 + 6, 36, 2)
        fill(PAL.gold1, sx0 + 4, sy0 + 6, 32, 1)
        fill(PAL.sand1, sx0 + 2, sy0 + 8, 36, 34)
        fill(PAL.tomb0, sx0 + 3, sy0 + 9, 34, 32)
        const gx = (col + row) % 2 === 0 ? 66 : 99
        ctx.drawImage(images.egyptGlyphs, gx, 0, 32, 32, sx0 + 4, sy0 + 9, 32, 32)
        fill(PAL.sand0, sx0 + 1, sy0 + 42, 38, 1)
        break
      }
      case 6: {
        const ty = ground[i + plan.width] === 1 ? y - 10 : y
        fill(PAL.tomb0, x + 5, ty + 8, 6, 8)
        fill(PAL.wood1, x + 6, ty + 9, 4, 6)
        fill(PAL.gold0, x + 6, ty + 9, 4, 2)
        flames.push({ x: x + 8, y: ty, ox: 0.5, oy: 0, texKey: TORCH_KEY(0), anim: TORCH_ANIM, startFrame: (col + row) % TORCH_FRAMES })
        lamps.push({ x: x + 8, y: ty + 5, radius: 50 })
        break
      }
      case 7: {
        const hasLeft = decor[i - 1] === 7, hasRight = decor[i + 1] === 7
        if (!hasLeft && !hasRight) {
          fill(PAL.tomb0, x - T - 1, y - 1, T * 3 + 2, 18)
          ctx.drawImage(images.egyptTomb, 64, 0, 48, 16, x - T, y, 48, 16)
          ctx.drawImage(images.egyptTomb, 0, 48, 48, 7, x - T, y + 4, 48, 7)
          for (const capX of [x - T + 1, x + 2 * T - 3]) {
            fill(PAL.lapis0, capX, y + 2, 2, 12)
            fill(PAL.gold1, capX, y + 4, 2, 8)
          }
        } else {
          fill(PAL.tomb0, x, y - 1, T, 18)
          ctx.drawImage(images.egyptTomb, (col % 3) * T + 64, 0, T, 16, x, y, T, 16)
          ctx.drawImage(images.egyptTomb, (col % 4) * T, 48, T, 7, x, y + 4, T, 7)
          if (!hasLeft) {
            fill(PAL.tomb0, x - 1, y - 1, 2, 18)
            fill(PAL.lapis0, x + 1, y + 2, 2, 12)
            fill(PAL.gold1, x + 1, y + 4, 2, 8)
          }
          if (!hasRight) {
            fill(PAL.tomb0, x + T - 1, y - 1, 2, 18)
            fill(PAL.lapis0, x + T - 3, y + 2, 2, 12)
            fill(PAL.gold1, x + T - 3, y + 4, 2, 8)
          }
        }
        break
      }
    }
  })

  // Braziers (*) sit on a floor pedestal when grounded, or hang on bronze chains under a ceiling.
  visit((x, y, i, col) => {
    if (decor[i] !== 8) return
    if (ground[i + plan.width] === 1) {
      flames.push({ x: x + 8, y: y + T, ox: 0.5, oy: 1, texKey: BRAZIER_KEY(0), anim: BRAZIER_ANIM, startFrame: col % BRAZIER_FRAMES })
      lamps.push({ x: x + 8, y: y - 8, radius: 58 })
    } else {
      for (const cx of [x + 2, x + 14]) {
        fill(PAL.tomb0, cx - 1, y - 16, 3, 35)
        for (let cy = y - 16; cy < y + 18; cy += 2) {
          fill((cy >> 1) % 2 ? PAL.gold1 : PAL.gold0, cx, cy, 1, 2)
        }
      }
      flames.push({ x: x + 8, y: y + 5, ox: 0.5, oy: 0, texKey: HANGING_BRAZIER_KEY(0), anim: HANGING_BRAZIER_ANIM, startFrame: col % BRAZIER_FRAMES })
      lamps.push({ x: x + 8, y: y + 12, radius: 58 })
    }
  })

  // Egyptian sandstone pylon exit portal + winged sun-disk + flanking terracotta urns.
  const exit = level.exit
  const doorLeft = Math.max(T, exit.x - 22)
  const doorTop = exit.y - 66
  fill(PAL.tomb0, doorLeft, doorTop, 44, 66)
  fill(PAL.sand1, doorLeft + 1, doorTop + 1, 42, 65)
  fill(PAL.sand2, doorLeft + 2, doorTop + 2, 20, 64)
  fill(PAL.sand0, doorLeft + 38, doorTop + 2, 5, 64)
  fill(PAL.sand3, doorLeft + 1, doorTop + 1, 42, 2)
  fill(PAL.lapis0, doorLeft + 2, doorTop + 4, 40, 2)
  fill(PAL.gold1, doorLeft + 2, doorTop + 6, 40, 2)
  // Winged sun-disk centered on the lintel.
  fill(PAL.lapis1, doorLeft + 9, doorTop + 9, 26, 3)
  fill(PAL.gold2, doorLeft + 11, doorTop + 10, 22, 2)
  fill(PAL.gold3, doorLeft + 19, doorTop + 8, 6, 6)
  fill(PAL.red2, doorLeft + 20, doorTop + 9, 4, 4)
  // Recessed cedar double doors with bronze studs and ring handles.
  fill(PAL.tomb0, doorLeft + 9, doorTop + 15, 26, 51)
  fill(PAL.wood0, doorLeft + 10, doorTop + 16, 24, 50)
  fill(PAL.wood1, doorLeft + 11, doorTop + 17, 10, 49)
  fill(PAL.wood2, doorLeft + 12, doorTop + 18, 2, 48)
  fill(PAL.wood1, doorLeft + 23, doorTop + 17, 10, 49)
  fill(PAL.wood2, doorLeft + 24, doorTop + 18, 2, 48)
  fill(PAL.tomb0, doorLeft + 21, doorTop + 16, 2, 50)
  for (const barY of [doorTop + 24, doorTop + 42, doorTop + 56]) {
    fill(PAL.gold0, doorLeft + 11, barY, 22, 2)
    fill(PAL.gold1, doorLeft + 12, barY, 9, 1)
    fill(PAL.gold1, doorLeft + 23, barY, 9, 1)
  }
  fill(PAL.gold2, doorLeft + 18, doorTop + 36, 2, 4)
  fill(PAL.gold2, doorLeft + 24, doorTop + 36, 2, 4)
  const exitRow = Math.floor(exit.y / T) - 1
  for (const [ux, sx, sy, sh] of [
    [doorLeft - 14, 504, 136, 24],
    [doorLeft + 44, 488, 128, 32]
  ] as const) {
    const col = Math.floor((ux + 8) / T)
    const idx = exitRow * plan.width + col
    if (col >= 0 && col < plan.width && !ground[idx] && ground[idx + plan.width]) {
      ctx.drawImage(images.egyptRuins, sx, sy, 16, sh, ux, exit.y - sh, 16, sh)
    }
  }
  lamps.push({ x: doorLeft + 22, y: exit.y - 38, radius: 46 })

  // Shadow shafts & carved lotus divider pillars (|).
  for (const shaft of level.shadows) {
    fill(PAL.tomb0, shaft.x - 4, shaft.y, shaft.w + 8, shaft.h)
    fill(PAL.sand0, shaft.x - 4, shaft.y, 2, shaft.h)
    fill(PAL.wood0, shaft.x + shaft.w + 2, shaft.y, 2, shaft.h)
  }
  visit((x, y, i) => {
    if (decor[i] !== 3) return
    const isTop = decor[i - plan.width] !== 3
    const isBottom = decor[i + plan.width] !== 3
    if (isTop) {
      let h = T
      while (decor[i + h / T * plan.width] === 3) h += T
      shadows.push({ x, y, w: T, h })
    }
    fill(PAL.tomb0, x, y, T, T)
    fill(PAL.sand0, x + 3, y, 10, T)
    fill(PAL.sand1, x + 3, y, 7, T)
    fill(PAL.sand2, x + 4, y, 3, T)
    fill(PAL.sand3, x + 4, y, 1, T)
    fill(PAL.sand0, x + 7, y, 1, T)
    fill(PAL.sand0, x + 3, y + 15, 10, 1)
    if (isTop) {
      fill(PAL.sand1, x + 1, y, 14, 6)
      fill(PAL.sand2, x + 1, y, 9, 5)
      fill(PAL.sand3, x + 1, y, 14, 1)
      fill(PAL.sand0, x + 2, y + 3, 2, 2)
      fill(PAL.sand0, x + 7, y + 3, 2, 2)
      fill(PAL.sand0, x + 12, y + 3, 2, 2)
      fill(PAL.tomb0, x + 2, y + 6, 12, 3)
      fill(PAL.lapis0, x + 3, y + 6, 10, 2)
      fill(PAL.lapis1, x + 4, y + 6, 4, 1)
      fill(PAL.gold2, x + 3, y + 8, 10, 1)
    }
    if (isBottom) {
      fill(PAL.sand0, x + 1, y + 11, 14, 5)
      fill(PAL.sand1, x + 1, y + 11, 10, 4)
      fill(PAL.sand2, x + 2, y + 11, 6, 2)
      fill(PAL.tomb0, x + 1, y + 15, 14, 1)
    }
  })

  // Ladders, walkable sandstone platforms/walls, ceiling corbels, and sandstone furniture (=).
  visit((x, y, i, col, row) => {
    if (ladders[i]) {
      fill(PAL.tomb0, x + 1, y, 2, T)
      fill(PAL.wood0, x + 2, y, 2, T)
      fill(PAL.wood2, x + 2, y, 1, T)
      fill(PAL.tomb0, x + 13, y, 2, T)
      fill(PAL.wood0, x + 12, y, 2, T)
      fill(PAL.wood2, x + 12, y, 1, T)
      for (const ry of [y + 3, y + 11]) {
        fill(PAL.tomb0, x + 2, ry + 2, 12, 1)
        fill(PAL.wood2, x + 3, ry, 10, 2)
        fill(PAL.sand1, x + 4, ry, 8, 1)
        fill(PAL.sand2, x + 2, ry, 2, 2)
        fill(PAL.sand2, x + 12, ry, 2, 2)
      }
    }
    const top = !ground[i - plan.width] && row > 0
    if (ground[i] === 1) {
      fill(PAL.sand0, x, y, T, T)
      if (top) {
        tile('egyptTomb', (1 + col % 2) * T, 64, x, y)
        fill(PAL.sand3, x, y, T, 2)
        fill(PAL.sand2, x, y + 2, T, 2)
        fill(PAL.sand0, x, y + 4, T, 1)
        fill(PAL.tomb0, x + T - 1, y, 1, 3)
      } else {
        tile('egyptRuins', 264 + ((col + row) % 3) * T, 48 + (row % 2) * T, x, y)
        ctx.fillStyle = 'rgba(20, 13, 10, 0.20)'
        ctx.fillRect(x, y, T, T)
      }
    }
    if (ground[i] && !ground[i + plan.width] && row < plan.height - 1 && col % 3 === 1) {
      fill(PAL.tomb1, x + 2, y + T, 9, 3)
      fill(PAL.sand0, x + 3, y + T, 6, 6)
      fill(PAL.wood0, x + 3, y + T + 6, 3, 3)
    }
    if (ground[i] === 4) {
      // Carved sandstone tomb display pedestals / relic shelves.
      fill(PAL.tomb0, x, y, T, T)
      fill(PAL.sand1, x, y + 1, T, 2)
      if (top) fill(PAL.sand3, x, y, T, 1)
      fill(PAL.sand0, x, y + 3, T, 10)
      fill(PAL.tomb1, x + 2, y + 4, T - 4, 8)
      fill(PAL.lapis0, x + 2, y + 4, T - 4, 1)
      fill(PAL.gold1, x + 3, y + 11, T - 6, 1)
      if (col % 2 === 0) {
        fill(PAL.flame0, x + 6, y + 8, 4, 3)
        fill(PAL.flame1, x + 7, y + 6, 2, 4)
        fill(PAL.gold2, x + 6, y + 5, 4, 1)
      } else {
        fill(PAL.gold2, x + 6, y + 7, 4, 4)
        fill(PAL.gold3, x + 7, y + 6, 2, 2)
      }
      fill(PAL.sand2, x, y + 13, T, 2)
      fill(PAL.wood0, x, y + 15, T, 1)
    }
  })

  return { shadows, lamps, flames }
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
const WARN_STEPS = 8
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
    windows: { x: number; y: number }[], lamps: { x: number; y: number; radius: number }[],
    private readonly theme: Theme = 'hall'
  ) {
    const egypt = theme === 'egypt'
    this.ambient = document.createElement('canvas')
    this.ambient.width = width
    this.ambient.height = height
    const ctx = this.ambient.getContext('2d')!
    ctx.fillStyle = egypt ? 'rgba(20, 12, 8, 0.45)' : 'rgba(14, 11, 26, 0.49)'
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'destination-out'
    for (const w of windows) glow(ctx, w.x, w.y - 16, 54, '0,0,0', 0.55)
    for (const l of lamps) glow(ctx, l.x, l.y, l.radius, '0,0,0', egypt ? 0.68 : 0.59)
    ctx.globalCompositeOperation = 'source-over'
    for (const w of windows) {
      const shaft = ctx.createLinearGradient(0, w.y - 19, 0, w.y + 80)
      shaft.addColorStop(0, 'rgba(158, 192, 232, 0.19)')
      shaft.addColorStop(1, 'rgba(90, 122, 176, 0)')
      ctx.fillStyle = shaft
      polygon(ctx, [w.x - 9, w.y - 19, w.x + 9, w.y - 19, w.x + 55, w.y + 80, w.x + 5, w.y + 80])
      ctx.fill()
    }
    for (const l of lamps) {
      if (egypt) {
        glow(ctx, l.x, l.y, l.radius, '230,124,46', 0.24)
        glow(ctx, l.x, l.y, Math.round(l.radius * 0.55), '255,224,138', 0.18)
      } else {
        glow(ctx, l.x, l.y, l.radius, '232,184,74', 0.16)
      }
    }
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
        beam.addColorStop(0, watch ? (egypt ? 'rgba(255,232,148,0.52)' : 'rgba(255,240,160,0.48)') : hex(PAL.red2) + 'd9')
        beam.addColorStop(1, watch ? (egypt ? 'rgba(230,140,52,0.30)' : 'rgba(232,184,74,0.26)') : hex(PAL.red1) + '99')
        const glow = anim === 'stand' ? makeGlow(x, y, 12, egypt ? '230,124,46' : '232,184,74', 0.23)
          : watch ? makeGlow(x, y, 25, egypt ? '255,236,184' : '255,244,214', egypt ? 0.72 : 0.68)
          : makeGlow(x, y, 16, '192,52,74', 0.48)
        return { x, y, end, glow, beam }
      }
      return { guard, away: makeLantern('stand', -guard.facing), warn: makeLantern('turn', guard.facing),
        watch: makeLantern('watch', guard.facing), frame: HIDDEN }
    })
  }

  draw(camera: Phaser.Cameras.Scene2D.Camera, state: State, level: Level): void {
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
        : Math.min(WARN_STEPS - 1, Math.max(0, Math.floor((1 - g.phaseLeft / TUNE.warn) * WARN_STEPS)))
      if (!this.guardVisible(light, frame)) frame = HIDDEN
      if (frame !== light.frame) { light.frame = frame; dirty = true }
    }
    if (this.painting && this.showAccent(this.painting, !state.loot)) dirty = true
    for (let i = 0; i < this.checkpoints.length; i++) {
      const c = level.checkpoints[i]
      const on = c.x === state.checkpoint.x && c.y === state.checkpoint.y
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
      ctx.fillStyle = this.theme === 'egypt' ? 'rgba(16, 9, 6, 0.64)' : 'rgba(14, 11, 26, 0.58)'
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
    if (frame !== AWAY) return this.intersects(z.x, z.y, z.x + z.w, z.y + z.h)
    const { glow } = light.away
    return this.intersects(
      Math.max(z.x, glow.x), Math.max(z.y, glow.y),
      Math.min(z.x + z.w, glow.x + glow.w), Math.min(z.y + z.h, glow.y + glow.h)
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
      const pulse = 0.65 + 0.35 * Math.cos(frame * Math.PI / 2)
      ctx.globalAlpha = watch ? 1 : pulse
      ctx.fillStyle = watch ? (this.theme === 'egypt' ? 'rgba(230,144,56,0.20)' : hex(PAL.gold2) + '20') : hex(PAL.red2) + '55'
      ctx.fillRect(z.x, z.y, z.w, z.h)
      const spread = z.h
      ctx.beginPath()
      ctx.moveTo(x, y - 2)
      ctx.lineTo(end, y - spread * 0.62)
      ctx.lineTo(end, y + spread * 0.56)
      ctx.lineTo(x, y + 3)
      ctx.closePath()
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = watch ? 'rgba(0,0,0,0.96)' : 'rgba(0,0,0,0.32)'
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = beam
      ctx.fill()
      ctx.fillStyle = watch ? hex(PAL.gold3) + 'b3' : hex(PAL.red2)
      ctx.fillRect(z.x, z.y, 1, z.h)
      ctx.fillRect(z.x + z.w - 1, z.y, 1, z.h)
      ctx.globalAlpha = 1
    }
    ctx.fillStyle = glow.color
    ctx.fillRect(glow.x, glow.y, glow.w, glow.h)
    ctx.restore()
  }
}
