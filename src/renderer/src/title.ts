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
import { playSound } from './audio'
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
    drawMuseumFrame(frame, 26, 60, 205, 114)
    this.add.text(28, 12, 'STATUE HEIST', {
      ...uiText(10, PAL.gold3), stroke: hex(PAL.night0), strokeThickness: 3
    }).setDepth(12)

    const menu = menuRows(this, 35, 78, 187, 24, [
      { label: 'Solo', action: () => {
        if (!agreed) { flashBox(); return }
        startSignals(() => endFaceSession(this.game))
        this.scene.start('Story')
      } },
      { label: 'Multiplayer', tag: 'Coming soon' },
      { label: 'Settings', action: () => { this.scene.pause(); this.scene.launch('Settings', { from: 'Title' }) } },
      { label: 'Quit', action: () => window.close() }
    ], uiText(3))
    // One disclosure row (like HTML <details>): ▸ opens the privacy notice + credits underneath; the agree
    // checkbox sits at the end of the notice, so you can't tick it without opening it. Solo is locked until ticked.
    let agreed = !!this.registry.get('camera-consent')
    let open = false
    const notice = this.add.graphics()
    const arrow = this.add.triangle(41, 191, 0, 0, 0, 8, 5, 4, PAL.gold3).setOrigin(0.5)
    const header = this.add.text(50, 191, 'Privacy & consent  (P)', uiText(3, PAL.gold3)).setOrigin(0, 0.5)
    const status = this.add.text(446, 191, '', uiText(2)).setOrigin(1, 0.5)
    const column = (x: number, title: string, lines: string[]) => [
      this.add.text(x, 203, title, uiText(2, PAL.gold3)),
      this.add.text(x, 214, lines.map((line) => `- ${line}`), { ...uiText(2), lineSpacing: 1 })
    ]
    const box = this.add.graphics()
    const agreeText = this.add.text(52, 251, "I've read this and agree  (C)", uiText(2)).setOrigin(0, 0.5)
    const details = [
      ...column(38, 'Privacy', [
        'This game uses your laptop camera',
        'Everything runs on this computer',
        'Nothing is recorded, saved or sent'
      ]),
      ...column(250, 'Credits', [
        'Face tracking: Presage SmartSpectra',
        'Art: ansimuz, rubberduck',
        'Font: m5x7 by Daniel Linssen',
        'Sound: Kenney, Fantozzi, SubspaceAudio'
      ]),
      box, agreeText
    ]
    const drawBox = (flash = false) => {
      box.clear().fillStyle(PAL.night0).fillRect(38, 247, 9, 9)
        .lineStyle(1, flash ? PAL.red2 : PAL.gold2).strokeRect(38.5, 247.5, 8, 8)
      if (agreed) box.fillStyle(PAL.gold3).fillRect(40, 251, 1, 2).fillRect(41, 252, 1, 2).fillRect(42, 253, 1, 1)
        .fillRect(43, 252, 1, 1).fillRect(44, 250, 1, 2).fillRect(45, 249, 1, 1)
      agreeText.setColor(hex(agreed ? PAL.gold3 : PAL.marble4))
      status.setText(agreed ? 'Agreed' : 'Read before you play').setColor(hex(agreed ? PAL.gold3 : PAL.moon1))
      menu.setTag(0, agreed ? '' : 'Read privacy first')
    }
    const toggle = (show = !open) => {
      open = show
      notice.clear()
      drawMuseumFrame(notice, 26, 178, 428, open ? 86 : 26)
      arrow.setAngle(open ? 90 : 0)
      for (const item of details) {
        item.setVisible(open).setAlpha(0)
        if (open) this.tweens.add({ targets: item, alpha: 1, duration: 160 })
      }
    }
    const agree = () => {
      if (!open) return toggle(true)
      agreed = !agreed
      this.registry.set('camera-consent', agreed)
      playSound(this, 'ui', 0.22)
      drawBox()
    }
    const flashBox = () => {
      toggle(true)
      drawBox(true)
      this.tweens.add({ targets: agreeText, x: 55, duration: 50, yoyo: true, repeat: 2, onComplete: () => drawBox() })
    }
    toggle(false)
    drawBox()
    agreeText.setInteractive({ useHandCursor: true }).on('pointerdown', agree)
    box.setInteractive({ hitArea: new Phaser.Geom.Rectangle(36, 245, 13, 13), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true })
      .on('pointerdown', agree)
    for (const target of [arrow, header, status]) target.setInteractive({ useHandCursor: true }).on('pointerdown', () => toggle())

    for (const item of this.children.getChildren().slice(uiStart)) {
      (item as Phaser.GameObjects.Image).setScrollFactor(0).setDepth(Math.max(12, (item as Phaser.GameObjects.Image).depth))
    }
    onMenuKey(this, (key) => {
      if (key === 'arrowup' || key === 'w') menu.move(-1)
      if (key === 'arrowdown' || key === 's') menu.move(1)
      if (key === 'enter' || key === ' ') menu.activate()
      if (key === 'p') toggle()
      if (key === 'c') agree()
    })
  }
}
