import type Phaser from 'phaser'
import { artKey } from './art/actors'
import { PAL } from './art/palette'
import { FLY, PIGEON, SPIDER } from './art/distractions'
import { DISTRACTION_MS, type IncomingDistraction } from '../../shared/distractions.mjs'
import type { Pt } from './game/rules'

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
  { x: -0.06, y: 0.30, delay: 0.00, scale: 2, perch: -24 },
  { x: 1.06, y: 0.20, delay: 0.22, scale: 2, perch: 0 },
  { x: 0.44, y: -0.10, delay: 0.42, scale: 1.5, perch: 27 },
  { x: -0.06, y: 0.84, delay: 0.69, scale: 1.5, perch: 0 },
  { x: 1.06, y: 0.65, delay: 0.90, scale: 2, perch: 0 }
]
const drips = [
  { x: -6, y: 5, length: 10, delay: 0.20 },
  { x: 2, y: 8, length: 18, delay: 0.04 },
  { x: 11, y: 5, length: 8, delay: 0.36 }
]
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

export function distractionView(scene: Phaser.Scene, width: number, height: number, style: Phaser.Types.GameObjects.Text.TextStyle) {
  let current: IncomingDistraction | undefined
  const layer = scene.add.container().setDepth(13)
  const strands = scene.add.graphics().setDepth(12)
  const label = scene.add.text(width / 2, 32, '', {
    ...style, backgroundColor: '#0e0b1a'
  }).setOrigin(0.5).setPadding(5, 3).setDepth(14)
  let art: Phaser.GameObjects.Image[] = []
  let slime: { x: number; y: number; scale: number; drip: Phaser.GameObjects.Graphics }[] = []

  const add = (set: string, frame?: string, scale = 1) => {
    const image = scene.add.image(0, 0, artKey(set, frame)).setScale(scale)
    layer.add(image)
    art.push(image)
  }
  return (incoming: IncomingDistraction | undefined, now: number, crown: Pt, face: Pt, facing: number) => {
    if (incoming !== current) {
      current = incoming
      layer.removeAll(true)
      art = []
      slime = []
      switch (current?.kind) {
        case 'spider':
          spiders.forEach(({ scale }) => add('spider', 'walk0', scale))
          break
        case 'slime': {
          const count = Math.random() < 0.5 ? 3 : 4
          for (let i = 0; i < count; i++) {
            const x = i === 0 ? width * (0.43 + Math.random() * 0.14)
              : width * (i % 2 ? 0.14 + Math.random() * 0.13 : 0.73 + Math.random() * 0.13)
            const y = height * (i === 3 ? 0.67 + Math.random() * 0.07 : 0.30 + Math.random() * 0.20)
            add('slimeSplat')
            const drip = scene.add.graphics()
            layer.add(drip)
            slime.push({ x: Math.round(x), y: Math.round(y), scale: i === 0 ? 4 : 1 + Math.random() * 0.6, drip })
          }
          break
        }
        case 'pigeon':
          pigeons.forEach(({ scale }) => add('pigeon', 'land0', scale))
          for (const scale of [1.25, 1.5, 4]) add('pigeonSplat', undefined, scale)
          break
        case 'fly':
          for (const scale of [1.25, 1.5, 2]) add('fly', 'buzz0', scale)
          break
      }
      if (current) label.setText(`${current.kind[0].toUpperCase()}${current.kind.slice(1)} from ${current.from}!`)
    }
    label.setVisible(!!current)
    strands.clear()
    if (!current) return
    const remaining = current.expiresAt - now
    const t = clamp((DISTRACTION_MS - remaining) / 1000, 0, DISTRACTION_MS / 1000)
    const fade = clamp(remaining / 550, 0, 1)
    layer.setAlpha(fade)
    label.setAlpha(fade)

    switch (current.kind) {
      case 'spider':
        spiders.forEach(({ x, y, delay, scale }, i) => {
          const age = t - delay
          const spider = art[i].setVisible(age >= 0)
          if (age < 0) return
          const fall = clamp(age / (i === 0 ? 1.05 : 0.88 + i * 0.08), 0, 1)
          const px = Math.round(width * x + Math.sin(age * 3 + i) * (i === 0 ? 5 : 10))
          const py = Math.round(-18 * scale + (height * y + 18 * scale) * (1 - (1 - fall) ** 2)
            + Math.sin(age * 4 + i) * 4 * fall)
          strands.lineStyle(1, PAL.moon1, 0.75 * fade).lineBetween(px, 0, px, py)
          spider.setPosition(px, py).setTexture(artKey('spider', SPIDER.anims.walk[Math.floor(age * 9 + i) % 4]))
        })
        break
      case 'slime':
        slime.forEach(({ x, y, scale, drip }, i) => {
          const flight = 0.18 + i * 0.025
          const age = t - flight
          const pop = age < 0.09 ? 0.6 + 0.45 * clamp(age / 0.09, 0, 1) : 1.05 - 0.05 * clamp((age - 0.09) / 0.06, 0, 1)
          const travel = clamp(t / flight, 0, 1)
          const blob = art[i]
          blob.setPosition(Math.round(width + (x - width) * travel), Math.round(height * 0.25 + (y - height * 0.25) * travel))
            .setScale(age < 0 ? scale * (0.14 + 0.26 * travel) : scale * pop)
            .setAlpha(age < 0 ? 0.8 : 0.62)
          drip.clear().setAlpha(0.62)
          if (age < 0) return
          drips.forEach((stem, j) => {
            const length = Math.floor(stem.length * scale * 0.72 * clamp((age - stem.delay) / 2.35, 0, 1))
            if (!length) return
            const px = Math.round(x + stem.x * scale * pop)
            const py = Math.round(y + stem.y * scale * pop)
            const w = Math.max(1, Math.round(scale * (j === 1 ? 0.74 : 0.52)))
            drip.fillStyle(PAL.slime0).fillRect(px, py, w, length)
            drip.fillStyle(PAL.slime1).fillRect(px + 1, py, Math.max(1, w - 1), length)
              .fillRect(px - 1, py + length - w, w + 2, w)
            if (w > 1) drip.fillStyle(PAL.slime2).fillRect(px, py + 2, 1, Math.max(1, length - 3))
          })
        })
        break
      case 'pigeon':
        pigeons.forEach(({ x, y, delay, perch }, i) => {
          const age = t - delay
          const bird = art[i].setVisible(age >= 0)
          if (age < 0) return
          const land = clamp(age / (0.67 + i * 0.04), 0, 1)
          const hop = land === 1 ? Math.max(0, Math.sin(age * 6 + i) - 0.1) : 0
          const endX = perch ? clamp(crown.x + perch, 28, width - 28) : width * (i === 1 ? 0.79 : i === 3 ? 0.22 : 0.68)
          const endY = perch ? clamp(crown.y - 10, 48, height - 36) : height * (i === 1 ? 0.36 : i === 3 ? 0.73 : 0.78)
          const px = width * x + (endX - width * x) * land + hop * (i % 2 ? -14 : 14)
          const py = height * y + (endY - height * y) * land - Math.sin(land * Math.PI) * 26 - hop * 11
          bird.setPosition(Math.round(px), Math.round(py)).setFlipX(x > 0.5)
            .setTexture(artKey('pigeon', land < 1 || hop > 0.4 ? PIGEON.anims.land[Math.floor(age * 12) % 2]
              : PIGEON.anims.stand[Math.floor(age * 4) % 2]))
        })
        for (let i = 0; i < 3; i++) {
          const age = t - [1.08, 1.36, 1.67][i]
          art[pigeons.length + i].setVisible(age > 0)
            .setPosition(i === 0 ? clamp(crown.x - 20, 20, width - 20) : width * (i === 1 ? 0.78 : 0.53),
              i === 0 ? clamp(crown.y + 10, 56, height - 26) : height * (i === 1 ? 0.42 : 0.45))
            .setAlpha(i === 2 ? 0.87 : 0.95)
        }
        break
      case 'fly':
        art.forEach((fly, i) => {
          const angle = t * 11 + i * 2.1
          const x = i === 0 ? crown.x + facing * 4 : i === 1 ? face.x : crown.x
          const y = i === 1 ? face.y : crown.y + 10
          fly.setPosition(Math.round(x + Math.cos(angle) * (8 + i * 11)), Math.round(y + Math.sin(angle * 1.4) * (7 + i * 7)))
            .setTexture(artKey('fly', FLY.anims.buzz[Math.floor(t * 16 + i) % 2]))
        })
        break
    }
  }
}
