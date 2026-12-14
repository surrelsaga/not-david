import Phaser from 'phaser'
import hall from './maps/grand-hall.json'
import { drawEnvironment, preloadEnvironment } from './art/env'
import { artKey, preloadActors } from './art/actors'
import { drawMuseumFrame } from './art/panel'
import { FONT } from './art/font'
import { PAL, hex } from './art/palette'
import { levelFromTiled, newState } from './game/rules'
import { W, H, SCALE } from './scenes'
import { menuRows, onMenuKey } from './menu'
import { endFaceSession } from './face/session'
import { startSignals } from './signals'

export const uiText = (size: number, color: number = PAL.marble4): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: FONT, fontSize: `${16 * size / SCALE}px`, color: hex(color), resolution: SCALE
})

export class Title extends Phaser.Scene {
  constructor() { super('Title') }

  preload(): void {
    preloadEnvironment(this)
    preloadActors(this)
    if (!this.cache.audio.exists('ui')) this.load.audio('ui', new URL('./assets/sfx/ui.ogg', import.meta.url).href)
  }

  create(): void {
    endFaceSession(this.game)
    const camera = this.cameras.main.setOrigin(0).setZoom(SCALE).setScroll(16, 313)
    const level = levelFromTiled(hall)
    const state = newState(level)
    const light = drawEnvironment(this, hall, level, W, H)
    const renderLight = () => light.draw(camera, state, level)
    camera.on('prerender', renderLight)
    this.events.once('shutdown', () => camera.off('prerender', renderLight))

    const uiStart = this.children.length
    this.add.rectangle(0, 0, W, H, PAL.night0, 0.33).setOrigin(0).setDepth(11)
    this.add.image(403, 109, artKey('goldenPainting')).setScale(2).setDepth(12)
    const gleam = this.add.graphics().setDepth(12)
    gleam.fillStyle(PAL.gold3).fillRect(422, 88, 1, 7).fillRect(419, 91, 7, 1)
    this.tweens.add({ targets: gleam, alpha: 0.16, duration: 1100, yoyo: true, repeat: -1 })

    const frame = this.add.graphics().setDepth(12)
    drawMuseumFrame(frame, 26, 70, 205, 114)
    this.add.text(28, 20, 'STATUE HEIST', {
      ...uiText(10, PAL.gold3), stroke: hex(PAL.night0), strokeThickness: 3
    }).setDepth(12)

    const menu = menuRows(this, 35, 88, 187, 24, [
      { label: 'Solo', action: () => {
        startSignals(() => endFaceSession(this.game))
        this.scene.start('Story')
      } },
      { label: 'Multiplayer', tag: 'Coming soon' },
      { label: 'Settings', action: () => { this.scene.pause(); this.scene.launch('Settings', { from: 'Title' }) } },
      { label: 'Quit', action: () => window.close() }
    ], uiText(3))
    // Privacy + credits disclosure: collapsed by default, ▸ turns to ▾ and the panel opens underneath.
    const notice = this.add.graphics()
    const arrow = this.add.triangle(41, 201, 0, 0, 0, 8, 5, 4, PAL.gold3).setOrigin(0.5)
    const header = this.add.text(50, 201, 'Read before you play', uiText(3, PAL.gold3)).setOrigin(0, 0.5)
    this.add.text(446, 201, 'Solo turns on your camera  (P)', uiText(2, PAL.moon1)).setOrigin(1, 0.5)
    const details = [
      this.add.text(38, 214, [
        'Your face is read on this computer only.',
        'No video or photo is saved or sent.',
        'The Caught Cam lives in memory only.',
        'Back to title = camera off, face wiped.',
        'Picking Solo means you agree.'
      ], { ...uiText(2), lineSpacing: 0 }),
      this.add.text(250, 214, [
        'Face tracking: Presage SmartSpectra',
        'Art: ansimuz, rubberduck (CC0)',
        'Font: m5x7 by Daniel Linssen',
        'Sound: Kenney, Fantozzi,',
        '  SubspaceAudio (CC0)'
      ], { ...uiText(2, PAL.moon1), lineSpacing: 0 })
    ]
    let open = false
    const toggle = (show = !open) => {
      open = show
      notice.clear()
      drawMuseumFrame(notice, 26, 188, 428, open ? 76 : 26)
      arrow.setAngle(open ? 90 : 0)
      for (const text of details) {
        text.setVisible(open).setAlpha(0)
        if (open) this.tweens.add({ targets: text, alpha: 1, duration: 160 })
      }
    }
    toggle(false)
    header.setInteractive({ useHandCursor: true }).on('pointerdown', () => toggle())
    arrow.setInteractive({ useHandCursor: true }).on('pointerdown', () => toggle())

    for (const item of this.children.getChildren().slice(uiStart)) {
      (item as Phaser.GameObjects.Image).setScrollFactor(0).setDepth(Math.max(12, (item as Phaser.GameObjects.Image).depth))
    }
    onMenuKey(this, (key) => {
      if (key === 'arrowup' || key === 'w') menu.move(-1)
      if (key === 'arrowdown' || key === 's') menu.move(1)
      if (key === 'enter' || key === ' ') menu.activate()
      if (key === 'p') toggle()
    })
  }
}
