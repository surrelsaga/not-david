import Phaser from 'phaser'
import { FONT } from './art/font'
import { hex, PAL } from './art/palette'
import { sourceSize, updateFace } from './face/texture'
import { GUIDE_H, GUIDE_W, PREVIEW_H, PREVIEW_W, ScanFx } from './scan-fx'
import { H, SCALE, W } from './scenes'
import { signals } from './signals'
import { validationMessage } from './signals/messages'

const scanSfxUrl = new URL('./assets/sfx/scan.ogg', import.meta.url).href
const uiSfxUrl = new URL('./assets/sfx/ui.ogg', import.meta.url).href
const SFX_SCAN = 'scan'
const SFX_UI = 'ui'

const PREVIEW_X = 148
const PREVIEW_Y = 124
const PORTRAIT_X = 368
const PORTRAIT_Y = 124
const MATCH_FLASH_MS = 800
const FIT_HOLD_MS = 1000

const fontSize = (n: number): string => `${(16 / SCALE) * n}px`
const textStyle = (
  n: number,
  extra: Phaser.Types.GameObjects.Text.TextStyle = {}
): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: FONT,
  fontSize: fontSize(n),
  color: hex(PAL.marble4),
  resolution: SCALE,
  ...extra
})

export class Scan extends Phaser.Scene {
  private preview!: HTMLDivElement
  private fx!: ScanFx
  private previewSource: typeof signals.source = null
  private status!: Phaser.GameObjects.Text
  private nameEntry!: Phaser.GameObjects.Text
  private plaqueName!: Phaser.GameObjects.Text
  private prompt!: Phaser.GameObjects.Text
  private name = ''
  private fitSince: number | null = null
  private seenWaiting = false
  private matchTriggered = false
  private matchUntil = 0
  private isWaiting = false
  private scanSound: Phaser.Sound.BaseSound | null = null

  constructor() {
    super('Scan')
  }

  preload(): void {
    if (import.meta.env.DEV && location.hash.includes('autoplay')) return
    if (!this.cache.audio.exists(SFX_SCAN)) this.load.audio(SFX_SCAN, scanSfxUrl)
    if (!this.cache.audio.exists(SFX_UI)) this.load.audio(SFX_UI, uiSfxUrl)
  }

  create(): void {
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    if (import.meta.env.DEV && location.hash.includes('autoplay')) {
      this.continue('Bot')
      return
    }

    this.name = ''
    this.fitSince = null
    this.seenWaiting = false
    this.matchTriggered = false
    this.matchUntil = 0
    this.isWaiting = false
    this.scanSound = null
    this.previewSource = null

    this.drawChrome()

    this.add.text(W / 2, 25, 'Face scan', textStyle(6, { color: hex(PAL.night0) })).setOrigin(0.5)
    this.add.text(W / 2, 24, 'Face scan', textStyle(6, { color: hex(PAL.gold2) })).setOrigin(0.5)

    this.fx = new ScanFx()
    this.preview = document.createElement('div')
    this.preview.style.cssText = `position: relative; width: ${PREVIEW_W}px; height: ${PREVIEW_H}px; overflow: hidden; background: ${hex(PAL.night1)}`
    this.preview.append(this.fx.canvas)
    this.add.dom(PREVIEW_X, PREVIEW_Y, this.preview).pointerEvents = 'none'

    this.add.text(PORTRAIT_X, 58, 'This is you:', textStyle(3, { color: hex(PAL.marble3) })).setOrigin(0.5)
    updateFace(this.game, 'skin', this.time.now)
    this.add.image(PORTRAIT_X, PORTRAIT_Y, 'face').setDisplaySize(48, 60)
    this.plaqueName = this.add.text(PORTRAIT_X, 178, 'The Shadow', textStyle(2, { color: hex(PAL.gold3) })).setOrigin(0.5)

    this.status = this.add
      .text(PREVIEW_X, 203, '', textStyle(3, { align: 'center', wordWrap: { width: 224 } }))
      .setOrigin(0.5, 0)

    this.add.text(24, 240, 'Thief name:', textStyle(3, { color: hex(PAL.marble4) })).setOrigin(0, 0.5)
    this.nameEntry = this.add.text(104, 240, '_', textStyle(3, { color: hex(PAL.gold2) })).setOrigin(0, 0.5)
    this.prompt = this.add
      .text(242, 240, 'Hold your face in the oval', textStyle(3, { color: hex(PAL.moon1) }))
      .setOrigin(0, 0.5)

    const keyboard = this.input.keyboard!
    keyboard.on('keydown', this.typeName, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard.off('keydown', this.typeName, this)
      this.stopScanSound()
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
          display: 'block',
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: 'scaleX(-1)'
        })
        this.preview.prepend(source)
      }
    }

    const size = source && sourceSize(source)
    const scale = size?.w && size.h ? Math.max(PREVIEW_W / size.w, PREVIEW_H / size.h) : 0
    const w = size ? size.w * scale : 0
    const h = size ? size.h * scale : 0

    const head = signals.head
    const problem = validationMessage(signals.validationCode, signals.validationHint)
    const ready = signals.ready && scale > 0
    const fit =
      ready &&
      !problem &&
      !!head &&
      head.size >= 0.18 &&
      head.size <= 0.45 &&
      ((head.x - 0.5) * w / (GUIDE_W / 2)) ** 2 + ((head.y - 0.5) * h / (GUIDE_H / 2)) ** 2 <= 1
    this.fitSince = fit ? (this.fitSince ?? now) : null

    if (!ready) {
      this.seenWaiting = true
      this.matchTriggered = false
      this.matchUntil = 0
    } else if (this.seenWaiting && !this.matchTriggered) {
      this.matchTriggered = true
      this.matchUntil = now + MATCH_FLASH_MS
    }

    this.syncScanSound(!ready)

    const matchFlash = this.matchUntil > now ? (this.matchUntil - now) / MATCH_FLASH_MS : 0
    const fitProgress =
      this.fitSince !== null ? Math.min(1, Math.max(0, (now - this.fitSince) / FIT_HOLD_MS)) : 0

    this.fx.render({
      ready,
      fit,
      fitProgress,
      problem: !!problem,
      matchFlash,
      now
    })

    this.status
      .setText(problem || (!ready ? 'Accessing camera...' : fit ? 'Got you.' : 'Fit your face in the oval'))
      .setColor(hex(problem ? PAL.red2 : !ready ? PAL.moon1 : fit ? PAL.gold2 : PAL.marble4))

    const canGo = this.canContinue()
    const promptColor = canGo
      ? Math.floor(now / 450) % 2 === 0
        ? PAL.gold3
        : PAL.gold2
      : PAL.moon1
    this.prompt.setText(canGo ? 'Enter to continue' : 'Hold your face in the oval').setColor(hex(promptColor))
  }

  private drawChrome(): void {
    const g = this.add.graphics()

    // Dark museum stonework backdrop behind the panel.
    g.fillStyle(PAL.night0).fillRect(0, 0, W, H)
    g.fillStyle(PAL.night1)
    for (let row = 0; row < H; row += 16) {
      const shift = (row / 16) % 2 === 0 ? 0 : 16
      for (let col = -shift; col < W; col += 32) {
        g.fillRect(col + 1, row + 1, 30, 14)
      }
    }

    // Main framed museum panel.
    const px = 12, py = 8, pw = 456, ph = 254
    g.fillStyle(PAL.night0).fillRect(px - 2, py - 2, pw + 4, ph + 4)
    g.fillStyle(PAL.night3).fillRect(px, py, pw, ph)
    g.fillStyle(PAL.night4).fillRect(px, py, pw, 1)
    g.fillRect(px, py, 1, ph)
    g.fillStyle(PAL.night1).fillRect(px + 2, py + 2, pw - 4, ph - 4)
    g.fillStyle(PAL.night0).fillRect(px + 2, py + ph - 3, pw - 4, 1)
    g.fillRect(px + pw - 3, py + 2, 1, ph - 4)

    // Gold corner studs on main panel.
    for (const [cx, cy] of [
      [px, py],
      [px + pw - 6, py],
      [px, py + ph - 6],
      [px + pw - 6, py + ph - 6]
    ]) {
      g.fillStyle(PAL.gold0).fillRect(cx, cy, 6, 6)
      g.fillStyle(PAL.gold1).fillRect(cx + 1, cy + 1, 4, 4)
      g.fillStyle(PAL.gold2).fillRect(cx + 1, cy + 1, 3, 3)
      g.fillStyle(PAL.gold3).fillRect(cx + 1, cy + 1, 1, 1)
    }

    // Header band and divider rule with diamond flourishes.
    g.fillStyle(PAL.night0).fillRect(px + 8, py + 3, pw - 16, 30)
    g.fillStyle(PAL.night3).fillRect(px + 8, 42, pw - 16, 1)
    g.fillStyle(PAL.gold1).fillRect(W / 2 - 72, 42, 144, 1)
    for (const dx of [W / 2 - 84, W / 2 + 80]) {
      g.fillStyle(PAL.gold1).fillRect(dx, 23, 4, 4)
      g.fillStyle(PAL.gold3).fillRect(dx + 1, 24, 2, 2)
    }

    // Security monitor bezel around the camera preview.
    const bx = PREVIEW_X - PREVIEW_W / 2 - 4
    const by = PREVIEW_Y - PREVIEW_H / 2 - 4
    const bw = PREVIEW_W + 8
    const bh = PREVIEW_H + 8
    g.fillStyle(PAL.night0).fillRect(bx - 1, by - 1, bw + 2, bh + 2)
    g.fillStyle(PAL.night3).fillRect(bx, by, bw, bh)
    g.fillStyle(PAL.night4).fillRect(bx, by, bw, 1)
    g.fillRect(bx, by, 1, bh)
    g.fillStyle(PAL.night0).fillRect(bx + 2, by + 2, PREVIEW_W + 4, PREVIEW_H + 4)
    for (const [rx, ry] of [
      [bx + 1, by + 1],
      [bx + bw - 3, by + 1],
      [bx + 1, by + bh - 3],
      [bx + bw - 3, by + bh - 3]
    ]) {
      g.fillStyle(PAL.gold1).fillRect(rx, ry, 2, 2)
    }

    // Vertical divider between scanner monitor and portrait preview.
    g.fillStyle(PAL.night2).fillRect(276, 50, 2, 165)
    g.fillStyle(PAL.night3).fillRect(276, 50, 2, 2)
    g.fillRect(276, 213, 2, 2)

    // Ornate gold museum portrait frame around the 48x60 live face.
    const fx = PORTRAIT_X - 34
    const fy = PORTRAIT_Y - 40
    const fw = 68
    const fh = 80
    g.fillStyle(PAL.night0).fillRect(fx - 1, fy - 1, fw + 2, fh + 2)
    g.fillStyle(PAL.gold1).fillRect(fx, fy, fw, fh)
    g.fillStyle(PAL.gold2).fillRect(fx, fy, fw, 2)
    g.fillRect(fx, fy, 2, fh)
    g.fillStyle(PAL.gold0).fillRect(fx + 2, fy + fh - 2, fw - 2, 2)
    g.fillRect(fx + fw - 2, fy + 2, 2, fh - 2)
    for (const [ox, oy] of [
      [fx, fy],
      [fx + fw - 5, fy],
      [fx, fy + fh - 5],
      [fx + fw - 5, fy + fh - 5]
    ]) {
      g.fillStyle(PAL.gold0).fillRect(ox, oy, 5, 5)
      g.fillStyle(PAL.gold2).fillRect(ox + 1, oy + 1, 3, 3)
      g.fillStyle(PAL.gold3).fillRect(ox + 1, oy + 1, 1, 1)
    }
    // Dark velvet mat + recessed inner lip.
    g.fillStyle(PAL.night0).fillRect(fx + 6, fy + 6, fw - 12, fh - 12)
    g.fillStyle(PAL.night1).fillRect(fx + 7, fy + 7, fw - 14, fh - 14)
    g.fillStyle(PAL.gold0).fillRect(fx + 9, fy + 9, fw - 18, fh - 18)
    g.fillStyle(PAL.night0).fillRect(PORTRAIT_X - 24, PORTRAIT_Y - 30, 48, 60)

    // Brass museum nameplate beneath portrait.
    const nx = PORTRAIT_X - 52
    const ny = 170
    const nw = 104
    const nh = 16
    g.fillStyle(PAL.night0).fillRect(nx - 1, ny - 1, nw + 2, nh + 2)
    g.fillStyle(PAL.gold1).fillRect(nx, ny, nw, nh)
    g.fillStyle(PAL.gold2).fillRect(nx, ny, nw, 1)
    g.fillStyle(PAL.gold0).fillRect(nx + 1, ny + nh - 1, nw - 1, 1)
    g.fillStyle(PAL.wood0).fillRect(nx + 2, ny + 2, nw - 4, nh - 4)
    g.fillStyle(PAL.gold3).fillRect(nx + 3, ny + 3, 1, 1)
    g.fillRect(nx + nw - 4, ny + 3, 1, 1)
    g.fillRect(nx + 3, ny + nh - 4, 1, 1)
    g.fillRect(nx + nw - 4, ny + nh - 4, 1, 1)

    // Bottom divider + recessed name entry box.
    g.fillStyle(PAL.night3).fillRect(px + 8, 221, pw - 16, 1)
    const ix = 98, iy = 229, iw = 132, ih = 22
    g.fillStyle(PAL.night3).fillRect(ix, iy, iw, ih)
    g.fillStyle(PAL.night0).fillRect(ix + 1, iy + 1, iw - 2, ih - 2)
    g.fillStyle(PAL.gold1).fillRect(ix, iy, 2, 2)
    g.fillRect(ix + iw - 2, iy, 2, 2)
    g.fillRect(ix, iy + ih - 2, 2, 2)
    g.fillRect(ix + iw - 2, iy + ih - 2, 2, 2)
  }

  private syncScanSound(waiting: boolean): void {
    if (waiting === this.isWaiting) return
    this.isWaiting = waiting
    if (!waiting) {
      this.stopScanSound()
      return
    }
    if (!this.cache.audio.exists(SFX_SCAN)) return
    this.scanSound ??= this.sound.add(SFX_SCAN, { loop: true, volume: 0.18 })
    if (!this.sound.locked) {
      if (!this.scanSound.isPlaying) this.scanSound.play()
    } else {
      this.sound.once(Phaser.Sound.Events.UNLOCKED, this.onSoundUnlocked, this)
    }
  }

  private onSoundUnlocked(): void {
    if (!this.isWaiting || !this.scene.isActive()) return
    if (this.scanSound && !this.scanSound.isPlaying) this.scanSound.play()
  }

  private stopScanSound(): void {
    this.isWaiting = false
    this.sound.off(Phaser.Sound.Events.UNLOCKED, this.onSoundUnlocked, this)
    if (!this.scanSound) return
    this.scanSound.stop()
    this.scanSound.destroy()
    this.scanSound = null
  }

  private playUiTick(): void {
    if (this.cache.audio.exists(SFX_UI)) this.sound.play(SFX_UI, { volume: 0.25 })
  }

  private canContinue(): boolean {
    return this.fitSince !== null && this.time.now - this.fitSince >= FIT_HOLD_MS
  }

  private typeName(event: KeyboardEvent): void {
    const { key } = event
    if (key === 'Enter' && this.canContinue() && !event.repeat) {
      return this.continue(this.name.trim() || 'The Shadow')
    }
    const prev = this.name
    if (key === 'Backspace') this.name = this.name.slice(0, -1)
    else if (/^[a-zA-Z0-9 ]$/.test(key) && this.name.length < 12 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      this.name += key
    }
    if (this.name !== prev) this.playUiTick()
    this.nameEntry.setText(this.name + (this.name.length < 12 ? '_' : ''))
    this.plaqueName.setText(this.name.trim() || 'The Shadow')
  }

  private continue(name: string): void {
    this.registry.set('thief', name)
    this.scene.start('Fitting')
  }
}
