import type Phaser from 'phaser'
import { artKey } from './art/actors'
import { PAL } from './art/palette'
import { FLY, LENS_FLY, PIGEON, SLIME_GLASS, SPIDER } from './art/distractions'
import { DISTRACTION_MS, type IncomingDistraction } from '../../shared/distractions.mjs'
import type { Pt } from './game/rules'
import { isMuted, playSound } from './audio'

const flySetting = 'fly-distraction'

export const fliesEnabled = (): boolean => localStorage.getItem(flySetting) !== 'off'
export const toggleFlies = (): void => localStorage.setItem(flySetting, fliesEnabled() ? 'off' : 'on')

const spiders = [
  { x: 0.50, y: 0.52, delay: 0.20, scale: 4 },
  { x: 0.14, y: 0.67, delay: 0.00, scale: 1.5 },
  { x: 0.76, y: 0.41, delay: 0.38, scale: 2.5 },
  { x: 0.33, y: 0.71, delay: 0.57, scale: 1.5 },
  { x: 0.89, y: 0.76, delay: 0.73, scale: 1.5 },
  { x: 0.63, y: 0.82, delay: 0.91, scale: 2.5 },
  { x: 0.24, y: 0.38, delay: 1.12, scale: 2.5 }
]
const pigeons = [
  { delay: 0.00, duration: 1.65, y: 0.31, scale: 2 },
  { delay: 0.14, duration: 1.74, y: 0.44, scale: 1.5 },
  { delay: 0.32, duration: 1.81, y: 0.58, scale: 2 },
  { delay: 0.48, duration: 1.69, y: 0.24, scale: 1.5 },
  { delay: 0.63, duration: 1.82, y: 0.48, scale: 2 }
]
const droppings = [
  { time: 0.96, x: 0.36, y: 0.31, scale: 1.5 },
  { time: 1.21, x: 0.58, y: 0.41, scale: 2 },
  { time: 1.49, x: 0.79, y: 0.26, scale: 1.25 }
]
const slimeDrips = [
  { x: 22, y: 54, w: 5, length: 22 },
  { x: 41, y: 58, w: 5, length: 32 },
  { x: 60, y: 56, w: 7, length: 18 },
  { x: 78, y: 59, w: 6, length: 30 },
  { x: 96, y: 54, w: 5, length: 24 }
]
const satelliteSplats = [
  { x: 0.08, y: 0.26, scale: 1.15, flip: true },
  { x: 0.91, y: 0.29, scale: 1.00, flip: false },
  { x: 0.13, y: 0.87, scale: 1.35, flip: false },
  { x: 0.90, y: 0.83, scale: 1.45, flip: true }
]
const lensStops = [
  { x: 0.38, y: 0.38 },
  { x: 0.64, y: 0.54 },
  { x: 0.46, y: 0.45 }
]

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))
const lerp = (a: number, b: number, fraction: number) => a + (b - a) * fraction

export function distractionView(scene: Phaser.Scene, width: number, height: number, style: Phaser.Types.GameObjects.Text.TextStyle) {
  let current: IncomingDistraction | undefined
  let previousTime = -1
  let buzz: Phaser.Sound.BaseSound | undefined
  let swoop = { x: 0, y: 0 }
  const layer = scene.add.container().setDepth(13)
  const strands = scene.add.graphics().setDepth(12)
  const slimeStems = scene.add.graphics()
  layer.add(slimeStems)
  const label = scene.add.text(width / 2, 32, '', {
    ...style, backgroundColor: '#0e0b1a'
  }).setOrigin(0.5).setPadding(5, 3).setDepth(14)
  let art: Phaser.GameObjects.Image[] = []

  const stopBuzz = () => {
    buzz?.destroy()
    buzz = undefined
  }
  scene.events.once('shutdown', stopBuzz)

  const add = (set: string, frame?: string, scale = 1) => {
    const image = scene.add.image(0, 0, artKey(set, frame)).setScale(scale)
    layer.add(image)
    art.push(image)
  }

  return (incoming: IncomingDistraction | undefined, now: number, crown: Pt, _face: Pt, _facing: number) => {
    if (incoming !== current) {
      stopBuzz()
      current = incoming
      previousTime = -1
      slimeStems.clear()
      art.forEach((image) => image.destroy())
      art = []
      switch (current?.kind) {
        case 'spider':
          spiders.forEach(({ scale }) => add('spider', 'walk0', scale))
          break
        case 'slime':
          add('slimeBall')
          add('slimeGlass')
          satelliteSplats.forEach(({ scale, flip }) => {
            add('slimeSplat', undefined, scale)
            art[art.length - 1].setFlipX(flip)
          })
          break
        case 'pigeon':
          pigeons.forEach(({ scale }) => add('pigeon', 'up', scale))
          droppings.forEach(({ scale }) => add('pigeonSplat', undefined, scale))
          swoop = { x: clamp(crown.x, 34, width - 34), y: clamp(crown.y - 12, 48, height - 22) }
          break
        case 'fly':
          add('lensFly', 'beat0', 3)
          for (const scale of [1, 1.25, 1.5]) add('fly', 'buzz0', scale)
          break
      }
      if (current) label.setText(`${current.kind[0].toUpperCase()}${current.kind.slice(1)} from ${current.from}!`)
    }
    strands.clear()
    label.setVisible(!!current)
    if (!current) return

    const t = clamp((DISTRACTION_MS - (current.expiresAt - now)) / 1000, 0, DISTRACTION_MS / 1000)
    const crossed = (time: number) => previousTime < time && t >= time
    const start = crossed(0)
    const fade = (end: number, duration: number) => clamp((end - t) / duration)
    layer.setAlpha(1)
    label.setAlpha(1)

    switch (current.kind) {
      case 'spider': {
        if (start) playSound(scene, 'distractionSkitter', 0.4)
        const opacity = fade(4, 0.55)
        layer.setAlpha(opacity)
        label.setAlpha(opacity)
        spiders.forEach(({ x, y, delay, scale }, i) => {
          const age = t - 0.4 - delay
          const spider = art[i].setVisible(age >= 0 || i === 1)
          if (age < 0) {
            if (i === 1) spider.setPosition(Math.round(width * x + Math.sin(i) * 10), Math.round(lerp(-15, 20, t / 0.4)))
            return
          }
          const fall = clamp(age / (i === 0 ? 1.05 : 0.88 + i * 0.08))
          const px = Math.round(width * x + Math.sin(age * 3 + i) * (i === 0 ? 5 : 10))
          const startY = i === 1 ? 20 : -18 * scale
          const py = Math.round(lerp(startY, height * y, 1 - (1 - fall) ** 2) + Math.sin(age * 4 + i) * 4 * fall)
          strands.lineStyle(1, PAL.moon1, 0.75 * opacity).lineBetween(px, 0, px, py)
          spider.setPosition(px, py).setTexture(artKey('spider', SPIDER.anims.walk[Math.floor(age * 9 + i) % 4]))
        })
        break
      }
      case 'slime': {
        if (start && t < 0.3) playSound(scene, 'distractionWhoosh', 0.5)
        if (crossed(0.3) && t < 1.8) playSound(scene, 'distractionSplat', 0.55)
        const age = t - 0.3
        const travel = clamp(t / 0.3)
        const x = width * 0.5
        const y = height * 0.52
        const opacity = fade(1.8, 0.78)
        label.setAlpha(fade(1.8, 0.45))
        art[0].setVisible(age < 0)
          .setPosition(Math.round(lerp(width + 18, x, travel)), Math.round(lerp(height * 0.33, y, travel ** 2)))
          .setScale(lerp(1.5, 3, travel))
        const pop = age < 0.07 ? lerp(0.7, 1.05, clamp(age / 0.07)) : lerp(1.05, 1, clamp((age - 0.07) / 0.05))
        const slide = Math.round(20 * (1 - opacity))
        const sx = width * 1.03 / SLIME_GLASS.size.w * pop
        const sy = height * 0.86 / SLIME_GLASS.size.h * pop
        art[1].setVisible(age >= 0 && opacity > 0).setPosition(x, y + slide).setScale(sx, sy).setAlpha(0.52 * opacity)
        satelliteSplats.forEach(({ x, y, scale }, i) => {
          art[i + 2].setVisible(age >= 0 && opacity > 0).setScale(scale * pop)
            .setPosition(Math.round(width * x), Math.round(height * y + slide)).setAlpha(0.49 * opacity)
        })
        slimeStems.clear().setAlpha(0.52 * opacity)
        if (age < 0 || opacity === 0) break
        slimeDrips.forEach((stem, i) => {
          const left = Math.round(x + (stem.x - stem.w / 2 - SLIME_GLASS.size.w / 2) * sx)
          const top = Math.round(y + slide + (stem.y - SLIME_GLASS.size.h / 2) * sy)
          const length = Math.round(stem.length * clamp((age - i * 0.04) / 1.5))
          if (length < 2) return
          const w = Math.max(2, Math.round(stem.w * sx * 0.55))
          slimeStems.fillStyle(PAL.slime0).fillRect(left, top, w, length - 1)
            .fillRect(left + 1, top + length - 1, w - 2, 1)
          slimeStems.fillStyle(PAL.slime1).fillRect(left + 1, top, w - 2, length - 1)
          if (length > 6) slimeStems.fillStyle(PAL.slime2).fillRect(left + 2, top + 3, 1, length - 5)
        })
        break
      }
      case 'pigeon':
        if (start && t < 0.4) playSound(scene, 'distractionFlock', 0.5)
        label.setAlpha(fade(2.85, 0.5))
        pigeons.forEach(({ delay, duration, y }, i) => {
          const age = t - delay
          const flight = clamp(age / duration)
          const bird = art[i].setVisible(age >= 0 && flight < 1)
          if (age < 0 || flight >= 1) return
          const baseY = height * y
          const px = lerp(-21, width + 21, flight)
          const dip = i === 2 ? (swoop.y - baseY) * clamp(1 - ((px - swoop.x) / (width * 0.27)) ** 2) ** 2 : 0
          const py = baseY + dip + Math.sin(flight * 8 + i) * (i === 2 ? 4 : 12) + Math.sin(age * 25 + i) * 2
          bird.setPosition(Math.round(px), Math.round(py))
            .setTexture(artKey('pigeon', PIGEON.anims.flap[Math.floor(age * 14) % 4]))
        })
        droppings.forEach(({ time, x, y, scale }, i) => {
          const age = t - time
          const opacity = fade(2.68 + i * 0.08, 0.55)
          art[pigeons.length + i].setVisible(age >= 0 && opacity > 0)
            .setPosition(Math.round(width * x), Math.round(height * y + 4 * clamp(age)))
            .setScale(scale * lerp(0.75, 1, clamp(age / 0.08))).setAlpha(opacity * 0.92)
        })
        break
      case 'fly': {
        const block = Math.min(lensStops.length - 1, Math.floor(t / 1.24))
        const age = t - block * 1.24
        const target = lensStops[block]
        const last = lensStops[block - 1] ?? { x: -0.07, y: 0.67 }
        const approach = clamp(age / 0.4)
        const flying = approach < 1 || t > 3.68
        const hop = clamp((age - 0.52) / 0.31)
        const stride = Math.floor(hop * 3) * (block === 1 ? -4 : 4)
        const lastStride = block === 0 ? 0 : block === 1 ? 12 : -12
        const lift = hop < 1 ? Math.abs(Math.sin(hop * Math.PI * 3)) * 5 : 0
        const exit = clamp((t - 3.68) / 0.32)
        const x = lerp(last.x * width + lastStride, target.x * width, approach) + stride + width * 0.65 * exit
        const y = lerp(last.y, target.y, approach) * height - (flying ? Math.sin(approach * Math.PI) * 34 : lift) - height * 0.38 * exit
        const overThief = Math.abs(x - crown.x) < 33 && Math.abs(y - crown.y - 12) < 32
        art[0].setPosition(Math.round(x), Math.round(y))
          .setTexture(artKey('lensFly', flying ? LENS_FLY.anims.flight[Math.floor(t * 24) % 2]
            : LENS_FLY.anims.groom[Math.floor(age * 12) % 2]))
          .setAlpha(fade(4, 0.16) * (overThief ? 0.65 : 1))
        if (!buzz && t < 3.85 && !scene.sound.locked && !isMuted(scene) && scene.cache.audio.exists('distractionBuzz')) {
          buzz = scene.sound.add('distractionBuzz', { loop: true, volume: 0.19 })
          buzz.play()
        }
        if (buzz && 'setPan' in buzz) {
          const stereo = buzz as Phaser.Sound.WebAudioSound
          stereo.setPan(clamp(2 * x / width - 1, -1, 1)).setVolume((flying ? 0.25 : 0.095) * fade(4, 0.20))
        }
        label.setAlpha(fade(4, 0.55))
        for (let i = 1; i <= 3; i++) {
          const angle = t * (8 + i * 1.3) + i * 2.1 + Math.sin(t * 13 + i)
          const px = crown.x + Math.cos(angle) * (12 + i * 7 + Math.sin(t * 17 + i) * 6)
          const py = crown.y + 5 + Math.sin(angle * 1.31) * (8 + i * 5)
          art[i].setVisible(t >= 0.4).setPosition(Math.round(px), Math.round(py)).setAlpha(fade(4, 0.45))
            .setTexture(artKey('fly', FLY.anims.buzz[Math.floor(t * 16 + i) % 2]))
        }
        break
      }
    }
    previousTime = t
  }
}
