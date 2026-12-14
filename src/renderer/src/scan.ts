import Phaser from 'phaser'
import { W, SCALE } from './scenes'
import { signals } from './signals'
import { validationMessage } from './signals/messages'
import { sourceSize, updateFace } from './face/texture'

const TEXT = { fontFamily: 'monospace', fontSize: '10px', color: '#f2ebde', resolution: SCALE }
const PREVIEW_W = 192, PREVIEW_H = 144
const GUIDE_W = 96, GUIDE_H = 106

export class Scan extends Phaser.Scene {
  private preview!: HTMLDivElement
  private guide!: HTMLDivElement
  private sweep!: HTMLDivElement
  private previewSource: typeof signals.source = null
  private status!: Phaser.GameObjects.Text
  private nameEntry!: Phaser.GameObjects.Text
  private prompt!: Phaser.GameObjects.Text
  private name = ''
  private fitSince: number | null = null

  constructor() { super('Scan') }

  create(): void {
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    if (import.meta.env.DEV && location.hash.includes('autoplay')) {
      this.continue('Bot')
      return
    }
    this.name = ''
    this.fitSince = null
    const x = 150, y = 116
    this.add.text(W / 2, 20, 'Face scan', { ...TEXT, fontSize: '20px', color: '#e8b84a' }).setOrigin(0.5)
    this.add.rectangle(x, y, PREVIEW_W + 4, PREVIEW_H + 4, 0x3a3260)
    this.preview = document.createElement('div')
    this.preview.style.cssText = `width: ${PREVIEW_W}px; height: ${PREVIEW_H}px; overflow: hidden; background: #1a1530`
    this.guide = document.createElement('div')
    this.guide.style.cssText = `position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
      width: ${GUIDE_W}px; height: ${GUIDE_H}px; box-sizing: border-box; border: 1px solid #9ec0e8;
      border-radius: 50%; overflow: hidden`
    // While the SDK warms up (3-4 s), a scan line sweeps the oval so the wait reads as "scanning".
    this.sweep = document.createElement('div')
    this.sweep.style.cssText = `position: absolute; left: 0; right: 0; height: 2px; background: #e8b84a;
      box-shadow: 0 0 6px 2px #e8b84a88; animation: scan-sweep 1.4s ease-in-out infinite alternate`
    const keyframes = document.createElement('style')
    keyframes.textContent = '@keyframes scan-sweep { from { top: 4% } to { top: 94% } }'
    this.guide.append(keyframes, this.sweep)
    this.preview.append(this.guide)
    this.add.dom(x, y, this.preview).pointerEvents = 'none'

    this.add.text(340, 43, 'This is you:', TEXT).setOrigin(0.5)
    updateFace(this.game, 'skin', this.time.now)
    this.add.image(340, 118, 'face').setDisplaySize(48, 60)
    this.status = this.add.text(x, 200, '', { ...TEXT, align: 'center', wordWrap: { width: 248 } }).setOrigin(0.5, 0)
    this.add.text(66, 239, 'Thief name:', TEXT)
    this.add.rectangle(143, 232, 120, 24, 0x1a1530).setOrigin(0).setStrokeStyle(1, 0x3a3260)
    this.nameEntry = this.add.text(150, 239, '_', { ...TEXT, color: '#e8b84a' })
    this.prompt = this.add.text(280, 239, 'Hold your face in the oval', { ...TEXT, color: '#9ec0e8' })

    const keyboard = this.input.keyboard!
    keyboard.on('keydown', this.typeName, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard.off('keydown', this.typeName, this)
      const source = this.previewSource
      source?.remove()
      if (source instanceof HTMLVideoElement) {
        // Chromium pauses a removed video. Resume it after detaching so the face texture still gets frames.
        window.setTimeout(() => {
          if (source.srcObject) void source.play().catch(() => undefined)
        }, 0)
      }
      this.previewSource = null
    })
  }

  update(): void {
    const now = this.time.now
    updateFace(this.game, 'skin', now)
    const source = signals.source
    if (source !== this.previewSource) {
      this.previewSource?.remove()
      this.previewSource = source
      if (source) {
        Object.assign(source.style, {
          display: 'block', width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)'
        })
        this.preview.prepend(source)
      }
    }
    const size = source && sourceSize(source)
    const scale = size?.w && size.h ? Math.max(PREVIEW_W / size.w, PREVIEW_H / size.h) : 0
    const w = size ? size.w * scale : 0, h = size ? size.h * scale : 0

    const head = signals.head
    const problem = validationMessage(signals.validationCode, signals.validationHint)
    const ready = signals.ready && scale > 0
    const fit = ready && !problem && !!head && head.size >= 0.18 && head.size <= 0.45
      && ((head.x - 0.5) * w / (GUIDE_W / 2)) ** 2 + ((head.y - 0.5) * h / (GUIDE_H / 2)) ** 2 <= 1
    this.fitSince = fit ? this.fitSince ?? now : null
    this.sweep.style.display = ready ? 'none' : 'block'
    this.guide.style.borderColor = fit ? '#e8b84a' : '#9ec0e8'
    this.status.setText(problem || (!ready ? 'Starting camera…' : fit ? 'Got you.' : 'Fit your face in the oval'))
    this.prompt.setText(this.canContinue() ? 'Enter to continue' : 'Hold your face in the oval')
  }

  private canContinue(): boolean {
    return this.fitSince !== null && this.time.now - this.fitSince >= 1000
  }

  private typeName(event: KeyboardEvent): void {
    const { key } = event
    if (key === 'Enter' && this.canContinue() && !event.repeat) return this.continue(this.name.trim() || 'The Shadow')
    if (key === 'Backspace') this.name = this.name.slice(0, -1)
    else if (/^[a-zA-Z0-9 ]$/.test(key) && this.name.length < 12 && !event.ctrlKey && !event.metaKey && !event.altKey) this.name += key
    this.nameEntry.setText(this.name + (this.name.length < 12 ? '_' : ''))
  }

  private continue(name: string): void {
    this.registry.set('thief', name)
    this.scene.start('Fitting')
  }
}
