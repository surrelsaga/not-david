import Phaser from 'phaser'
import { W, H, SCALE } from './scenes'
import { signals, type HeadPose } from './signals'
import { validationMessage } from './signals/messages'

const FIT_MS = 8000
const BAR_WIDTH = 224
const TEXT = { fontFamily: 'monospace', fontSize: '10px', color: '#f2ebde', align: 'center', resolution: SCALE }

export class Fitting extends Phaser.Scene {
  private elapsed = 0
  private samples = 0
  private total: HeadPose = { x: 0, y: 0, size: 0 }
  private fitted = false
  private bar!: Phaser.GameObjects.Rectangle
  private status!: Phaser.GameObjects.Text
  private enter!: Phaser.Input.Keyboard.Key

  constructor() { super('Fitting') }

  create(): void {
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    this.elapsed = 0
    this.samples = 0
    this.total = { x: 0, y: 0, size: 0 }
    this.fitted = false
    this.enter = this.input.keyboard!.addKey('ENTER')

    this.add.rectangle(W / 2, H / 2, 326, 176, 0x1a1530).setStrokeStyle(1, 0x3a3260)
    this.add.text(W / 2, 83, 'Disguise fitting', { ...TEXT, fontSize: '22px', color: '#e8b84a' }).setOrigin(0.5)
    this.add.text(W / 2, 121, 'Sit still with a relaxed, blank face.\nLook at the screen.', TEXT).setOrigin(0.5)
    this.add.rectangle(W / 2, 151, BAR_WIDTH, 8, 0x3a3260)
    this.bar = this.add.rectangle((W - BAR_WIDTH) / 2, 151, 0, 8, 0xe8b84a).setOrigin(0, 0.5)
    this.status = this.add.text(W / 2, 171, '', { ...TEXT, wordWrap: { width: 300 } }).setOrigin(0.5, 0)
    this.add.text(W / 2, 205, 'Enter to skip', { ...TEXT, fontSize: '8px', color: '#9ec0e8' }).setOrigin(0.5)
  }

  update(_time: number, delta: number): void {
    const head = signals.head
    if (Phaser.Input.Keyboard.JustDown(this.enter)) {
      if (head && !this.fitted) signals.setBaseline(head)
      this.scene.start('Heist')
      return
    }
    if (this.fitted) return

    if (!signals.ready) {
      this.status.setText('Starting camera…')
      return
    }
    if (signals.validationCode !== 0 || !head) {
      this.status.setText(validationMessage(signals.validationCode, signals.validationHint) || validationMessage(1, ''))
      return
    }

    this.status.setText('Hold that pose…')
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
    this.status.setText('Disguise fitted!')
    this.time.delayedCall(650, () => this.scene.start('Heist'))
  }
}
