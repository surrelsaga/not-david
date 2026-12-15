import type Phaser from 'phaser'
import { artKey } from './art/actors'
import { PAL } from './art/palette'
import { FEATHER, FLY, LENS_FLY, PIGEON, SPIDER, SPIDER_BIG } from './art/distractions'
import { DISTRACTION_MS, type IncomingDistraction } from '../../shared/distractions.mjs'
import type { Pt } from './game/rules'
import { isMuted, playSound } from './audio'

const flySetting = 'fly-distraction'

export const fliesEnabled = (): boolean => localStorage.getItem(flySetting) !== 'off'
export const toggleFlies = (): void => localStorage.setItem(flySetting, fliesEnabled() ? 'off' : 'on')

const spiders = [
  { x: 0.50, y: 0.50, delay: 0.00, scale: 2, big: true },
  { x: 0.25, y: 0.62, delay: 0.00, scale: 1, big: false },
  { x: 0.78, y: 0.42, delay: 0.24, scale: 2, big: false },
  { x: 0.35, y: 0.74, delay: 0.42, scale: 1, big: false },
  { x: 0.89, y: 0.72, delay: 0.58, scale: 1, big: false },
  { x: 0.65, y: 0.78, delay: 0.72, scale: 2, big: false },
  { x: 0.14, y: 0.42, delay: 0.85, scale: 2, big: false }
] as const

const pigeons = [
  { delay: 0.00, duration: 1.55, y: 0.30, scale: 1.50, dir: 1 },
  { delay: 0.18, duration: 1.65, y: 0.44, scale: 1.25, dir: -1 },
  { delay: 0.34, duration: 1.72, y: 0.56, scale: 1.75, dir: 1 },
  { delay: 0.48, duration: 1.60, y: 0.24, scale: 1.25, dir: 1 },
  { delay: 0.62, duration: 1.70, y: 0.50, scale: 1.50, dir: -1 },
  { delay: 0.74, duration: 1.58, y: 0.37, scale: 1.25, dir: 1 }
] as const

const feathers = [
  { time: 0.14, x: 0.10, y: 0.29, driftX: 16, dropY: 36, scale: 1 },
  { time: 0.26, x: 0.86, y: 0.43, driftX: -18, dropY: 42, scale: 1.25 },
  { time: 0.42, x: 0.28, y: 0.34, driftX: 14, dropY: 38, scale: 1 },
  { time: 0.58, x: 0.64, y: 0.45, driftX: -14, dropY: 46, scale: 1.25 },
  { time: 0.74, x: 0.42, y: 0.54, driftX: 18, dropY: 34, scale: 1 },
  { time: 0.92, x: 0.76, y: 0.31, driftX: -15, dropY: 44, scale: 1 },
  { time: 1.10, x: 0.52, y: 0.49, driftX: 12, dropY: 40, scale: 1.25 },
  { time: 1.28, x: 0.22, y: 0.46, driftX: 16, dropY: 36, scale: 1 }
] as const

const droppings = [
  { dropTime: 0.86, splatTime: 1.02, x: 0.31, y: 0.38, scale: 1.5, dripLen: 8 },
  { dropTime: 1.16, splatTime: 1.32, x: 0.55, y: 0.48, scale: 1.75, dripLen: 10 },
  { dropTime: 1.44, splatTime: 1.60, x: 0.73, y: 0.37, scale: 1.25, dripLen: 7 }
] as const

export const SLIME_SPLATS = [
  { sprite: 'slimeL', w: 76, h: 60, x: 0.24, y: 0.40, delay: 0.26, flipX: false, flipY: false, drips: [{ x: 26, y: 46, w: 4, len: 24 }, { x: 50, y: 43, w: 3, len: 16 }] },
  { sprite: 'slimeL', w: 76, h: 60, x: 0.74, y: 0.44, delay: 0.30, flipX: true,  flipY: false, drips: [{ x: 26, y: 46, w: 4, len: 26 }, { x: 50, y: 43, w: 3, len: 18 }] },
  { sprite: 'slimeL', w: 76, h: 60, x: 0.48, y: 0.65, delay: 0.34, flipX: false, flipY: true,  drips: [{ x: 26, y: 42, w: 4, len: 22 }, { x: 50, y: 42, w: 3, len: 15 }] },
  { sprite: 'slimeW', w: 68, h: 46, x: 0.49, y: 0.31, delay: 0.38, flipX: false, flipY: false, drips: [{ x: 26, y: 35, w: 4, len: 20 }, { x: 46, y: 31, w: 3, len: 14 }] },
  { sprite: 'slimeW', w: 68, h: 46, x: 0.17, y: 0.72, delay: 0.42, flipX: true,  flipY: false, drips: [{ x: 26, y: 35, w: 3, len: 18 }] },
  { sprite: 'slimeM', w: 54, h: 44, x: 0.86, y: 0.71, delay: 0.46, flipX: false, flipY: false, drips: [{ x: 24, y: 34, w: 3, len: 20 }] },
  { sprite: 'slimeM', w: 54, h: 44, x: 0.08, y: 0.51, delay: 0.49, flipX: true,  flipY: false, drips: [{ x: 24, y: 34, w: 3, len: 19 }] },
  { sprite: 'slimeM', w: 54, h: 44, x: 0.59, y: 0.48, delay: 0.52, flipX: false, flipY: true,  drips: [{ x: 24, y: 31, w: 3, len: 16 }] },
  { sprite: 'slimeS', w: 34, h: 28, x: 0.09, y: 0.28, delay: 0.55, flipX: false, flipY: false, drips: [{ x: 17, y: 19, w: 2, len: 14 }] },
  { sprite: 'slimeS', w: 34, h: 28, x: 0.90, y: 0.29, delay: 0.58, flipX: true,  flipY: false, drips: [{ x: 17, y: 19, w: 2, len: 15 }] },
  { sprite: 'slimeS', w: 34, h: 28, x: 0.34, y: 0.75, delay: 0.61, flipX: false, flipY: true,  drips: [{ x: 17, y: 19, w: 2, len: 14 }] },
  { sprite: 'slimeS', w: 34, h: 28, x: 0.36, y: 0.49, delay: 0.64, flipX: true,  flipY: true,  drips: [{ x: 17, y: 19, w: 2, len: 15 }] }
] as const

const slimeGlobs = [
  { fromX: -18, fromY: 0.22, toIdx: 0, end: 0.26 },
  { fromX: 498, fromY: 0.28, toIdx: 1, end: 0.30 },
  { fromX: 498, fromY: 0.76, toIdx: 2, end: 0.34 }
] as const

const slimeSplatAudio = [
  { time: 0.26, volume: 0.52, detune: 0 },
  { time: 0.36, volume: 0.38, detune: 240 },
  { time: 0.48, volume: 0.34, detune: -150 },
  { time: 0.60, volume: 0.30, detune: 130 }
] as const

const lensStops = [
  { x: 0.34, y: 0.42 },
  { x: 0.60, y: 0.54 },
  { x: 0.45, y: 0.46 }
] as const

const swarmOffsets = [
  { rx: 19, ry: 12, speed: 4.6, phase: 0.0 },
  { rx: 25, ry: 15, speed: 5.3, phase: 2.1 },
  { rx: 30, ry: 18, speed: 4.1, phase: 4.2 }
] as const

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))
const lerp = (a: number, b: number, fraction: number) => a + (b - a) * fraction
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return s - Math.floor(s)
}

export function distractionView(scene: Phaser.Scene, width: number, height: number, style: Phaser.Types.GameObjects.Text.TextStyle) {
  let current: IncomingDistraction | undefined
  let previousTime = -1
  let buzz: Phaser.Sound.BaseSound | undefined
  let swoop = { x: 0, y: 0 }
  const layer = scene.add.container().setDepth(13)
  const strands = scene.add.graphics().setDepth(12)
  const drips = scene.add.graphics()
  layer.add(drips)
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
    return image
  }

  return (incoming: IncomingDistraction | undefined, now: number, crown: Pt, _face: Pt, _facing: number) => {
    if (incoming !== current) {
      stopBuzz()
      current = incoming
      previousTime = -1
      drips.clear()
      art.forEach((image) => image.destroy())
      art = []
      switch (current?.kind) {
        case 'spider':
          spiders.forEach(({ scale, big }) => add(big ? 'spiderBig' : 'spider', 'walk0', scale))
          break
        case 'slime':
          slimeGlobs.forEach(() => add('slimeBall'))
          SLIME_SPLATS.forEach(({ sprite, flipX, flipY }) => {
            add(sprite).setFlip(flipX, flipY)
          })
          break
        case 'pigeon':
          pigeons.forEach(({ scale, dir }) => add('pigeon', 'up', scale).setFlipX(dir < 0))
          feathers.forEach(({ scale }) => add('feather', 'tilt0', scale))
          droppings.forEach(() => add('pigeonDrop'))
          droppings.forEach(({ scale }) => add('pigeonSplat', undefined, scale))
          swoop = { x: clamp(crown.x, 34, width - 34), y: clamp(crown.y - 12, 48, height - 22) }
          break
        case 'fly':
          add('lensFly', 'beat0', 1).setTint(PAL.night0)
          add('lensFly', 'beat0', 1)
          for (const scale of [1, 1, 1.25]) add('fly', 'buzz0', scale)
          break
      }
      if (current) label.setText(`${current.kind[0].toUpperCase()}${current.kind.slice(1)} from ${current.from}!`)
    }
    strands.clear()
    drips.clear()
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
        if (crossed(0.42)) playSound(scene, 'distractionSkitter', 0.25, -180)
        const opacity = fade(4, 0.62)
        const pull = clamp((t - 3.30) / 0.70) ** 2
        layer.setAlpha(opacity)
        label.setAlpha(opacity)
        if (t < 0.42) {
          const leadLen = Math.round(lerp(4, 24, t / 0.42))
          strands.lineStyle(1, PAL.moon1, 0.65 * opacity).lineBetween(Math.round(width * 0.50), 0, Math.round(width * 0.50), leadLen)
        }
        spiders.forEach(({ x, y, delay, scale, big }, i) => {
          const setName = big ? 'spiderBig' : 'spider'
          const frames = big ? SPIDER_BIG.anims.walk : SPIDER.anims.walk
          const age = t - 0.42 - delay
          const spider = art[i].setVisible(age >= 0 || i === 1)
          if (age < 0) {
            if (i === 1) {
              const sx = Math.round(width * x + Math.sin(t * 7) * 3)
              const sy = Math.round(lerp(-10, 30, clamp(t / 0.42)))
              strands.lineStyle(1, PAL.moon1, 0.75 * opacity).lineBetween(sx, 0, sx, sy)
              spider.setPosition(sx, sy).setTexture(artKey(setName, frames[Math.floor(t * 10) % 4]))
            }
            return
          }
          const fall = clamp(age / (big ? 0.95 : 0.85 + i * 0.06))
          const elastic = fall >= 1 ? 1 : clamp(1 - Math.exp(-6 * fall) * Math.cos(fall * 10), 0, 1.08)
          const lunge = big ? Math.sin(clamp((t - 1.95) / 0.50) * Math.PI) * 12 : 0
          const px = Math.round(width * x + Math.sin(age * 3 + i) * (big ? 5 : 10))
          const startY = i === 1 ? 30 : -18 * scale
          const restY = height * y + lunge + Math.sin(age * 4 + i) * 4 * fall
          const reelY = (big ? 75 : 60) * pull
          const py = Math.round(lerp(startY, restY, elastic) - reelY)
          if (py > -14) {
            strands.lineStyle(1, PAL.moon1, 0.75 * opacity).lineBetween(px, 0, px, Math.max(0, py))
          }
          const fps = pull > 0 ? 14 : 9
          spider.setPosition(px, py).setTexture(artKey(setName, frames[Math.floor(age * fps + i) % 4]))
        })
        break
      }
      case 'slime': {
        if (start && t < 0.28) playSound(scene, 'distractionWhoosh', 0.46)
        for (const hit of slimeSplatAudio) {
          if (crossed(hit.time)) playSound(scene, 'distractionSplat', hit.volume, hit.detune)
        }
        label.setAlpha(fade(1.95, 0.45))
        slimeGlobs.forEach((glob, i) => {
          const target = SLIME_SPLATS[glob.toIdx]
          const travel = clamp(t / glob.end)
          const visible = t < glob.end
          art[i].setVisible(visible)
          if (!visible) return
          const gx = Math.round(lerp(glob.fromX, width * target.x, travel))
          const gy = Math.round(lerp(height * glob.fromY, height * target.y, travel ** 1.7) - Math.sin(travel * Math.PI) * 20)
          art[i].setPosition(gx, gy).setScale(lerp(1.0, 1.45, travel))
        })
        const slideOffset = slimeGlobs.length
        SLIME_SPLATS.forEach((splat, i) => {
          const age = t - splat.delay
          const end = 1.80 + (i / (SLIME_SPLATS.length - 1)) * 0.15
          const opacity = fade(end, 0.78)
          const img = art[slideOffset + i]
          if (age < 0 || opacity <= 0) {
            img.setVisible(false)
            return
          }
          const pop = age < 0.055 ? lerp(0.55, 1.12, clamp(age / 0.055)) : lerp(1.12, 1, clamp((age - 0.055) / 0.045))
          const slide = Math.round(14 * (1 - opacity))
          const sx = Math.round(width * splat.x)
          const sy = Math.round(height * splat.y + slide)
          img.setVisible(true).setPosition(sx, sy).setScale(pop).setAlpha(0.62 * opacity)
          for (const drip of splat.drips) {
            const length = Math.round(drip.len * clamp((age - 0.06) / 0.85))
            if (length < 2) continue
            const localX = splat.flipX ? splat.w - drip.x : drip.x
            const left = Math.round(sx + (localX - splat.w / 2 - drip.w / 2) * pop)
            const top = Math.round(sy + (drip.y - splat.h / 2) * pop)
            const alpha = 0.62 * opacity
            drips.fillStyle(PAL.slime0, alpha).fillRect(left - 1, top, drip.w + 2, length)
              .fillRect(left, top + length, drip.w, 1)
            drips.fillStyle(PAL.slime1, alpha).fillRect(left, top, drip.w, length - 1)
            if (length > 5 && drip.w >= 3) {
              drips.fillStyle(PAL.slime2, alpha).fillRect(left, top + 2, 1, length - 4)
            }
          }
        })
        break
      }
      case 'pigeon': {
        if (start && t < 0.4) playSound(scene, 'distractionFlock', 0.5)
        for (let i = 0; i < droppings.length; i++) {
          if (crossed(droppings[i].splatTime)) playSound(scene, 'distractionSplat', 0.22, 420 + i * 60)
        }
        label.setAlpha(fade(3.05, 0.5))
        pigeons.forEach(({ delay, duration, y, dir }, i) => {
          const age = t - delay
          const flight = clamp(age / duration)
          const bird = art[i].setVisible(age >= 0 && flight < 1)
          if (age < 0 || flight >= 1) return
          const baseY = height * y
          const px = dir > 0 ? lerp(-22, width + 22, flight) : lerp(width + 22, -22, flight)
          const dip = i === 2 ? (swoop.y - baseY) * clamp(1 - ((px - swoop.x) / (width * 0.27)) ** 2) ** 2 : 0
          const py = baseY + dip + Math.sin(flight * 8 + i) * (i === 2 ? 4 : 11) + Math.sin(age * 24 + i) * 2
          const overThief = Math.abs(px - crown.x) < 28 && Math.abs(py - crown.y - 12) < 28
          bird.setPosition(Math.round(px), Math.round(py)).setAlpha(overThief ? 0.85 : 1)
            .setTexture(artKey('pigeon', PIGEON.anims.flap[Math.floor(age * 14) % 4]))
        })
        const featherOffset = pigeons.length
        feathers.forEach((f, i) => {
          const age = t - f.time
          const img = art[featherOffset + i]
          if (age < 0 || age > 1.35) {
            img.setVisible(false)
            return
          }
          const prog = age / 1.35
          const fx = Math.round(width * f.x + f.driftX * prog + Math.sin(age * 6 + i) * 9)
          const fy = Math.round(height * f.y + f.dropY * prog)
          img.setVisible(true).setPosition(fx, fy).setAlpha(clamp((1 - prog) / 0.35))
            .setTexture(artKey('feather', FEATHER.anims.flutter[Math.floor(age * 5 + i) % 2]))
        })
        const dropOffset = featherOffset + feathers.length
        const splatOffset = dropOffset + droppings.length
        droppings.forEach((d, i) => {
          const dropImg = art[dropOffset + i]
          const splatImg = art[splatOffset + i]
          const sx = Math.round(width * d.x)
          const sy = Math.round(height * d.y)
          const falling = t >= d.dropTime && t < d.splatTime
          dropImg.setVisible(falling)
          if (falling) {
            const p = (t - d.dropTime) / (d.splatTime - d.dropTime)
            dropImg.setPosition(sx, Math.round(lerp(sy - 26, sy, p * p)))
          }
          const splatAge = t - d.splatTime
          const opacity = fade(2.85 + i * 0.1, 0.65)
          if (splatAge < 0 || opacity <= 0) {
            splatImg.setVisible(false)
            return
          }
          const pop = splatAge < 0.06 ? lerp(0.65, 1.12, clamp(splatAge / 0.06)) : lerp(1.12, 1.0, clamp((splatAge - 0.06) / 0.05))
          const slide = Math.round(6 * (1 - opacity))
          splatImg.setVisible(true).setPosition(sx, sy + slide).setScale(d.scale * pop).setAlpha(0.92 * opacity)
          const len = Math.round(d.dripLen * clamp(splatAge / 0.7))
          if (len >= 2) {
            const alpha = 0.85 * opacity
            drips.fillStyle(PAL.guard1, alpha).fillRect(sx - 1, sy + slide + 4, 3, len)
            drips.fillStyle(PAL.marble4, alpha).fillRect(sx, sy + slide + 4, 1, len - 1)
          }
        })
        break
      }
      case 'fly': {
        const shadow = art[0]
        const lensFly = art[1]
        const blockSpan = (3.52 - 0.38) / lensStops.length
        let x: number, y: number, flying = false, grooming = false, scale = 1, rot = 0, flyAge = t
        if (t < 0.38) {
          flying = true
          const p = clamp(t / 0.38)
          const target = lensStops[0]
          x = lerp(-24, target.x * width, p)
          y = lerp(0.62 * height, target.y * height, p) - Math.sin(p * Math.PI) * 24
          scale = lerp(0.60, 1.0, p)
          rot = -0.25 * (1 - p)
        } else if (t <= 3.52) {
          const inPeak = t - 0.38
          const block = Math.min(lensStops.length - 1, Math.floor(inPeak / blockSpan))
          const age = inPeak - block * blockSpan
          flyAge = age
          const target = lensStops[block]
          const last = lensStops[block - 1] ?? target
          const flightWindow = block === 0 ? 0 : 0.30
          const dart = block === 0 ? 1 : clamp(age / flightWindow)
          if (dart < 1) {
            flying = true
            x = lerp(last.x * width, target.x * width, dart)
            y = lerp(last.y * height, target.y * height, dart) - Math.sin(dart * Math.PI) * 28
            rot = Math.sin(dart * Math.PI) * (target.x > last.x ? 0.28 : -0.28)
          } else {
            const stopAge = age - flightWindow
            const crawlWindow = 0.35
            if (stopAge < crawlWindow) {
              const step = Math.floor(stopAge / 0.12)
              const dirSign = block === 1 ? -1 : 1
              x = target.x * width + dirSign * (step * 4)
              y = target.y * height + ((step % 2) * 2 - 1) * 2
              rot = dirSign * 0.18
            } else {
              grooming = true
              const dirSign = block === 1 ? -1 : 1
              x = target.x * width + dirSign * 8
              y = target.y * height - 1
              rot = dirSign * 0.08
            }
          }
        } else {
          flying = true
          const exit = clamp((t - 3.52) / 0.48)
          const last = lensStops[lensStops.length - 1]
          x = lerp(last.x * width + 8, width + 28, exit)
          y = lerp(last.y * height, 0.48 * height, exit) - Math.sin(exit * Math.PI) * 14
          scale = lerp(1.0, 0.65, exit)
          rot = 0.22
        }

        const overThief = Math.abs(x - crown.x) < 32 && Math.abs(y - crown.y - 12) < 30
        const flyAlpha = fade(4, 0.18) * (overThief ? 0.68 : 1)
        const frame = flying
          ? LENS_FLY.anims.flight[Math.floor(t * 24) % 2]
          : grooming
            ? LENS_FLY.anims.groom[Math.floor(flyAge * 10) % 2]
            : LENS_FLY.anims.walk[Math.floor(flyAge * 10) % 2]
        const tex = artKey('lensFly', frame)
        lensFly.setPosition(Math.round(x), Math.round(y)).setTexture(tex).setScale(scale).setRotation(rot).setAlpha(flyAlpha)
        shadow.setPosition(Math.round(x + (flying ? 5 : 2)), Math.round(y + (flying ? 7 : 3)))
          .setTexture(tex).setScale(scale).setRotation(rot).setAlpha(flyAlpha * (flying ? 0.16 : 0.34))

        if (!buzz && t < 3.85 && !scene.sound.locked && !isMuted(scene) && scene.cache.audio.exists('distractionBuzz')) {
          buzz = scene.sound.add('distractionBuzz', { loop: true, volume: 0.18 })
          buzz.play()
        }
        if (buzz && 'setPan' in buzz) {
          const stereo = buzz as Phaser.Sound.WebAudioSound
          stereo.setPan(clamp(2 * x / width - 1, -1, 1)).setVolume((flying ? 0.24 : 0.09) * fade(4, 0.20))
        }
        label.setAlpha(fade(4, 0.55))
        for (let i = 0; i < 3; i++) {
          const s = swarmOffsets[i]
          const segFloat = t * s.speed + s.phase
          const seg = Math.floor(segFloat)
          const segFrac = clamp((segFloat - seg) / 0.45)
          const a0 = hash(seg + i * 17) * Math.PI * 2
          const a1 = hash(seg + 1 + i * 17) * Math.PI * 2
          const x0 = Math.cos(a0) * s.rx
          const y0 = Math.sin(a0) * s.ry
          const x1 = Math.cos(a1) * s.rx
          const y1 = Math.sin(a1) * s.ry
          const exitPush = t > 3.55 ? lerp(0, 65, clamp((t - 3.55) / 0.45)) : 0
          const px = crown.x + lerp(x0, x1, segFrac) + exitPush
          const py = crown.y + 4 + lerp(y0, y1, segFrac)
          art[2 + i].setVisible(t >= 0.25).setPosition(Math.round(px), Math.round(py)).setFlipX(x1 < x0)
            .setAlpha(fade(4, 0.45)).setTexture(artKey('fly', FLY.anims.buzz[Math.floor(t * 18 + i) % 2]))
        }
        break
      }
    }
    previousTime = t
  }
}
