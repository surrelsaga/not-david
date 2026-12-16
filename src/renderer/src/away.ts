import Phaser from 'phaser'
import { drawMuseumFrame } from './art/panel'
import { PAL } from './art/palette'
import { onMenuKey } from './menu'
import { H, SCALE, W, type Heist } from './scenes'
import { camera, cameraAway, restartCamera, signals } from './signals'
import { validationMessage } from './signals/messages'
import { uiText } from './title'

export class Away extends Phaser.Scene {
  private backSince?: number
  private ready = false
  private message!: Phaser.GameObjects.Text
  private hint!: Phaser.GameObjects.Text

  constructor() { super('Away') }

  create(): void {
    this.backSince = undefined
    this.ready = false
    this.scene.bringToTop()
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    this.add.rectangle(0, 0, W, H, PAL.night0, 0.67).setOrigin(0).setInteractive()
    drawMuseumFrame(this.add.graphics(), 80, 70, 320, 130)
    const heist = this.scene.get('Heist') as Heist
    const heading = heist.match || heist.isMpTutorial ? 'Camera lost' : 'Paused'
    this.add.text(W / 2, 84, heading, uiText(6, PAL.gold3)).setOrigin(0.5, 0)
    this.message = this.add.text(W / 2, 116, '', { ...uiText(4), align: 'center' }).setOrigin(0.5, 0)
    this.hint = this.add.text(W / 2, 162, '', {
      ...uiText(3, PAL.moon1), align: 'center', wordWrap: { width: 292 }
    }).setOrigin(0.5, 0)
    this.add.text(W / 2, 211, 'Esc  Settings', uiText(3, PAL.moon1)).setOrigin(0.5, 0)
    onMenuKey(this, (key) => {
      if (this.scene.isActive('Settings')) return
      if (key === 'escape') {
        this.scene.launch('Settings', { from: 'Heist' })
        return
      }
      if (key !== ' ') return
      if (camera.message) { restartCamera(); return }
      if (!this.ready || !signals.ready || cameraAway()) return
      heist.resumeAfterAway()
      this.scene.stop()
    })
  }

  update(now: number): void {
    if (!signals.ready || cameraAway()) this.backSince = undefined
    else this.backSince ??= now
    this.ready = this.backSince !== undefined && now - this.backSince >= 500
    const message = camera.message || (!signals.ready ? 'Starting camera…' : this.ready
      ? "You're back!\nSPACE to continue"
      : "We can't see you.\nGet back in front of the camera.")
    const hint = this.ready || camera.message || signals.validationCode === 1 ? '' : validationMessage(signals.validationCode)
    if (this.message.text !== message) this.message.setText(message)
    if (this.hint.text !== hint) this.hint.setText(hint)
  }
}
