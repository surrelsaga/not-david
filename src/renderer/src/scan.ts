import Phaser from 'phaser'
import { W, H } from './scenes'
import { signals } from './signals'
import { validationMessage } from './signals/messages'
import { sourceSize, updateFace } from './face/texture'

const TEXT = { fontFamily: 'monospace', fontSize: '10px', color: '#f2ebde' }
const PREVIEW_W = 192, PREVIEW_H = 144
const GUIDE_W = 96, GUIDE_H = 106

export class Scan extends Phaser.Scene {
  private preview!: Phaser.Textures.CanvasTexture
  private guide!: Phaser.GameObjects.Ellipse
  private status!: Phaser.GameObjects.Text
  private nameEntry!: Phaser.GameObjects.Text
  private prompt!: Phaser.GameObjects.Text
  private name = ''
  private fitSince: number | null = null
  private lastPreview = -Infinity

  constructor() { super('Scan') }

  create(): void {
    if (import.meta.env.DEV && location.hash.includes('autoplay')) {
      this.continue('Bot')
      return
    }
    this.name = ''
    this.fitSince = null
    this.lastPreview = -Infinity
    this.preview = this.textures.createCanvas('scan-preview', PREVIEW_W, PREVIEW_H)!
    const x = 150, y = 116
    this.add.text(W / 2, 20, 'Face scan', { ...TEXT, fontSize: '20px', color: '#e8b84a' }).setOrigin(0.5)
    this.add.rectangle(x, y, PREVIEW_W + 4, PREVIEW_H + 4, 0x3a3260)
    this.add.rectangle(x, y, PREVIEW_W, PREVIEW_H, 0x1a1530)
    this.add.image(x, y, 'scan-preview')
    this.guide = this.add.ellipse(x, y, GUIDE_W, GUIDE_H).setStrokeStyle(1, 0x9ec0e8)

    this.add.text(340, 43, 'This is you:', TEXT).setOrigin(0.5)
    updateFace(this.game, 'skin', this.time.now)
    this.add.image(340, 118, 'face').setScale(4)
    this.status = this.add.text(x, 200, '', { ...TEXT, align: 'center', wordWrap: { width: 248 } }).setOrigin(0.5, 0)
    this.add.text(66, 239, 'Thief name:', TEXT)
    this.add.rectangle(143, 232, 120, 24, 0x1a1530).setOrigin(0).setStrokeStyle(1, 0x3a3260)
    this.nameEntry = this.add.text(150, 239, '_', { ...TEXT, color: '#e8b84a' })
    this.prompt = this.add.text(280, 239, 'Hold your face in the oval', { ...TEXT, color: '#9ec0e8' })

    const keyboard = this.input.keyboard!
    keyboard.on('keydown', this.typeName, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard.off('keydown', this.typeName, this)
      this.textures.remove('scan-preview')
    })
  }

  update(): void {
    const now = this.time.now
    updateFace(this.game, 'skin', now)
    const source = signals.source
    const size = source && sourceSize(source)
    const scale = size?.w && size.h ? Math.min(PREVIEW_W / size.w, PREVIEW_H / size.h) : 0
    const w = size ? size.w * scale : 0, h = size ? size.h * scale : 0
    if (source && scale && now - this.lastPreview >= 1000 / 15) {
      const ctx = this.preview.getContext()
      ctx.clearRect(0, 0, PREVIEW_W, PREVIEW_H)
      ctx.save()
      ctx.translate(PREVIEW_W, 0)
      ctx.scale(-1, 1)
      ctx.drawImage(source, (PREVIEW_W - w) / 2, (PREVIEW_H - h) / 2, w, h)
      ctx.restore()
      this.preview.refresh()
      this.lastPreview = now
    }

    const head = signals.head
    const problem = validationMessage(signals.validationCode, signals.validationHint)
    const ready = signals.ready && scale > 0
    const fit = ready && !problem && !!head && head.size >= 0.18 && head.size <= 0.45
      && ((head.x - 0.5) * w / (GUIDE_W / 2)) ** 2 + ((head.y - 0.5) * h / (GUIDE_H / 2)) ** 2 <= 1
    this.fitSince = fit ? this.fitSince ?? now : null
    this.guide.setStrokeStyle(1, fit ? 0xe8b84a : 0x9ec0e8)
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
