import type Phaser from 'phaser'
import { artKey } from './art/actors'
import { PAL } from './art/palette'
import { FLY, PIGEON, SLIME_DRIP, SPIDER } from './art/distractions'
import type { IncomingDistraction } from '../../shared/distractions.mjs'
import type { Pt } from './game/rules'

const flySetting = 'fly-distraction'

export const fliesEnabled = (): boolean => localStorage.getItem(flySetting) !== 'off'
export const toggleFlies = (): void => localStorage.setItem(flySetting, fliesEnabled() ? 'off' : 'on')

export function distractionView(scene: Phaser.Scene, width: number, height: number, style: Phaser.Types.GameObjects.Text.TextStyle) {
  let current: IncomingDistraction | undefined
  let started = 0
  const layer = scene.add.container().setDepth(13)
  const strands = scene.add.graphics()
  const label = scene.add.text(width / 2, 32, '', {
    ...style, backgroundColor: '#0e0b1a'
  }).setOrigin(0.5).setPadding(5, 3)
  let art: Phaser.GameObjects.Image[] = []

  const add = (set: string, frame?: string, scale = 1) => {
    const image = scene.add.image(0, 0, artKey(set, frame)).setScale(scale)
    layer.add(image)
    art.push(image)
    return image
  }
  return (incoming: IncomingDistraction | undefined, now: number, crown: Pt, face: Pt, facing: number) => {
    if (incoming !== current) {
      current = incoming
      started = now
      layer.removeAll(true)
      // Keep the graphics and text separate from the replaceable sprite group.
      art = []
      if (current?.kind === 'spider') for (let i = 0; i < 3; i++) add('spider', 'walk0', 2)
      if (current?.kind === 'slime') {
        for (let x = 0; x < width; x += 32) add('slimeEdge').setOrigin(0).setX(x)
        for (let i = 0; i < 8; i++) add('slimeDrip', 'bead', 2)
      }
      if (current?.kind === 'pigeon') {
        add('pigeon', 'land0')
        add('pigeon', 'land0', 2)
        add('pigeonSplat')
      }
      if (current?.kind === 'fly') {
        add('fly', 'buzz0')
        add('fly', 'buzz0', 2)
      }
      if (current) label.setText(`${current.kind[0].toUpperCase()}${current.kind.slice(1)} from ${current.from}!`)
    }
    label.setDepth(14).setVisible(!!current)
    strands.setDepth(12).clear()
    const t = (now - started) / 1000
    switch (current?.kind) {
      case 'spider':
        art.forEach((spider, i) => {
          const x = Math.round(width * (0.14 + i * 0.34) + Math.sin(t * 1.8 + i) * (24 + i * 7))
          const y = Math.min(height - 24, Math.round(t * (75 + i * 20) - i * 8))
          strands.lineStyle(1, PAL.moon1, 0.65).lineBetween(x, 0, x, y)
          spider.setPosition(x, y).setTexture(artKey('spider', SPIDER.anims.walk[Math.floor(t * 9 + i) % 4]))
        })
        break
      case 'slime':
        art.slice(Math.ceil(width / 32)).forEach((drop, i) => {
          const age = (t + i * 0.29) % 2.15
          const frame = SLIME_DRIP.anims.drip[Math.min(3, Math.floor(age * 8))]
          drop.setPosition(Math.round((i + 0.5) * width / 8), Math.round(8 + Math.max(0, age - 0.375) ** 2 * 95))
            .setTexture(artKey('slimeDrip', frame)).setVisible(t > i * 0.07)
        })
        break
      case 'pigeon': {
        const land = Math.min(1, t / 0.5)
        art[0].setPosition(Math.round(crown.x + (1 - land) * 55), Math.round(crown.y - 7 - (1 - land) * 60))
          .setTexture(artKey('pigeon', land < 1 ? PIGEON.anims.land[Math.floor(land * 2)] : PIGEON.anims.stand[Math.floor(t * 3) % 2]))
        art[1].setPosition(Math.round((t * 210) % (width + 48) - 24), Math.round(height * 0.37 + Math.sin(t * 4) * 16))
          .setTexture(artKey('pigeon', PIGEON.anims.land[Math.floor(t * 8) % 2]))
        art[2].setPosition(crown.x - 8, crown.y + 11).setVisible(t > 0.9 && t < 1.6)
        break
      }
      case 'fly':
        art.forEach((fly, i) => {
          const angle = t * 11 + i * 2
          const x = i === 0 ? crown.x + facing * 4 : face.x
          const y = i === 0 ? crown.y + 10 : face.y
          fly.setPosition(Math.round(x + Math.cos(angle) * (6 + i * 10)), Math.round(y + Math.sin(angle * 1.4) * (4 + i * 6)))
            .setTexture(artKey('fly', FLY.anims.buzz[Math.floor(t * 16) % 2]))
        })
        break
    }
  }
}
