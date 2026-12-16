import Phaser from 'phaser'
import { openMultiplayer, tutorialDone, type ScanDestination } from './tutorial-progress'
import { endFaceSession } from './face/session'
import { W, H, SCALE } from './scenes'
import { FONT } from './art/font'
import { drawMuseumPanel } from './art/panel'
import { hex, PAL } from './art/palette'
import { camera, restartCamera, signals, type HeadPose } from './signals'
import { faceLost, validationMessage } from './signals/messages'

const FIT_MS = 8000
const BAR_WIDTH = 224
const TEXT = { fontFamily: FONT, fontSize: `${48 / SCALE}px`, color: hex(PAL.marble4), align: 'center', resolution: SCALE }

export class Fitting extends Phaser.Scene {
  private elapsed = 0
  private samples = 0
  private total: HeadPose = { x: 0, y: 0, size: 0 }
  private fitted = false
  private bar!: Phaser.GameObjects.Rectangle
  private status!: Phaser.GameObjects.Text
  private enter!: Phaser.Input.Keyboard.Key

  constructor() { super('Fitting') }

  private next?: ScanDestination['next']

  create(data?: ScanDestination): void {
    this.next = data?.next
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    this.elapsed = 0
    this.samples = 0
    this.total = { x: 0, y: 0, size: 0 }
    this.fitted = false
    this.input.keyboard!.on('keydown-SPACE', restartCamera)
    this.events.once('shutdown', () => this.input.keyboard?.off('keydown-SPACE', restartCamera))
    this.enter = this.input.keyboard!.addKey('ENTER')
    this.events.once('shutdown', () => this.input.keyboard?.clearCaptures())

    const center = W / 2
    const title = { ...TEXT, fontSize: `${96 / SCALE}px` }
    drawMuseumPanel(this.add.graphics(), W, H, center - 163, H / 2 - 88, 326, 176)
    this.add.text(center, 78, 'Disguise fitting', { ...title, color: hex(PAL.night0) }).setOrigin(0.5)
    this.add.text(center, 77, 'Disguise fitting', { ...title, color: hex(PAL.gold2) }).setOrigin(0.5)
    this.add.text(center, 112, 'Sit still with a relaxed, blank face.\nLook at the screen.', TEXT).setOrigin(0.5)
    this.add.rectangle(center, 146, BAR_WIDTH + 2, 10, PAL.night0).setStrokeStyle(1, PAL.night5)
    this.bar = this.add.rectangle((W - BAR_WIDTH) / 2, 146, 0, 8, PAL.gold2).setOrigin(0, 0.5)
    this.status = this.add.text(center, 165, '', { ...TEXT, wordWrap: { width: 290 } }).setOrigin(0.5, 0)
    this.add.text(center, 202, 'Enter to skip', { ...TEXT, fontSize: `${32 / SCALE}px`, color: hex(PAL.moon1) }).setOrigin(0.5)
      .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.skip())
  }

  private skip(): void {
    if (signals.head && !this.fitted) signals.setBaseline(signals.head)
    this.continue()
  }

  private continue(): void {
    if (this.next !== 'multiplayer') {
      this.scene.start('Heist', {})
    } else if (!tutorialDone(this)) {
      this.scene.start('Heist', { map: 'tutorial', returnToMultiplayer: true })
    } else {
      endFaceSession(this.game)
      openMultiplayer(this)
    }
  }

  private showStatus(text: string): void {
    if (this.status.text !== text) this.status.setText(text)
  }

  update(_time: number, delta: number): void {
    const head = signals.head
    if (Phaser.Input.Keyboard.JustDown(this.enter)) {
      this.skip()
      return
    }
    if (this.fitted) return

    if (!signals.ready) {
      this.showStatus(camera.message || 'Starting camera…')
      return
    }
    if (signals.validationCode !== 0 || faceLost(signals) || !head) {
      this.showStatus(validationMessage(signals.validationCode || 1))
      return
    }

    this.showStatus('Hold that pose…')
    this.elapsed = Math.min(FIT_MS, this.elapsed + delta)
    this.bar.setSize(BAR_WIDTH * this.elapsed / FIT_MS, 8)
    this.samples++
    this.total.x += head.x
    this.total.y += head.y
    this.total.size += head.size
    if (this.elapsed < FIT_MS) return

    signals.setBaseline({
      x: this.total.x / this.samples,
      y: this.total.y / this.samples,
      size: this.total.size / this.samples
    })
    this.fitted = true
    this.showStatus('Disguise fitted!')
    this.time.delayedCall(650, () => this.continue())
  }
}
