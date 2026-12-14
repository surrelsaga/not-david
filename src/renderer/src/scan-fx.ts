import { FONT } from './art/font'
import { hex, PAL } from './art/palette'

export const PREVIEW_W = 192
export const PREVIEW_H = 144
export const GUIDE_W = 96
export const GUIDE_H = 106

export interface ScanFxState {
  ready: boolean
  fit: boolean
  fitProgress: number
  problem: boolean
  matchFlash: number
  now: number
}

interface Point {
  x: number
  y: number
}

function rgb(color: number): [number, number, number] {
  return [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff]
}

function rgba(color: number, alpha: number): string {
  const [r, g, b] = rgb(color)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

const CX = PREVIEW_W / 2
const CY = PREVIEW_H / 2
const RX = GUIDE_W / 2
const RY = GUIDE_H / 2

function buildOvalPerimeter(): Point[] {
  const points: Point[] = []
  const steps = 720
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2
    const x = Math.round(CX + RX * Math.cos(t))
    const y = Math.round(CY + RY * Math.sin(t))
    const prev = points[points.length - 1]
    if (!prev || prev.x !== x || prev.y !== y) points.push({ x, y })
  }
  const first = points[0]
  const last = points[points.length - 1]
  if (first && last && first.x === last.x && first.y === last.y) points.pop()
  return points
}

const OVAL_POINTS = buildOvalPerimeter()

function insideOval(x: number, y: number): boolean {
  const dx = (x + 0.5 - CX) / RX
  const dy = (y + 0.5 - CY) / RY
  return dx * dx + dy * dy <= 1
}

/**
 * Pixel-art security scanner overlay rendered on a 192x144 canvas above the DOM camera preview.
 * All graphics and text snap to PAL and integer pixel coordinates with stepped timing.
 */
export class ScanFx {
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly recLabels: HTMLCanvasElement[]
  private readonly cameraLabel: HTMLCanvasElement
  private readonly scanningLabels: HTMLCanvasElement[]
  private readonly matchLabels: HTMLCanvasElement[]
  private lastFrame = -1

  constructor() {
    this.canvas = document.createElement('canvas')
    this.canvas.width = PREVIEW_W
    this.canvas.height = PREVIEW_H
    this.canvas.style.cssText =
      'position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; image-rendering: pixelated; z-index: 2'
    this.ctx = this.canvas.getContext('2d')!
    this.ctx.imageSmoothingEnabled = false

    this.recLabels = [PAL.marble4, PAL.marble1].map((color) => this.makeLabel('REC', color))
    this.cameraLabel = this.makeLabel('CAM-01', PAL.moon1)
    this.scanningLabels = Array.from({ length: 6 }, (_, step) =>
      this.makeLabel(`SCANNING${'.'.repeat(step % 3 + 1)}`, step % 2 === 0 ? PAL.gold3 : PAL.gold2)
    )
    this.matchLabels = [PAL.gold3, PAL.gold2].map((color) => this.makeLabel('MATCH', color))
  }

  render(state: ScanFxState): void {
    const { now, ready, fit, problem, matchFlash, fitProgress } = state
    const blocks = fit ? Math.min(8, Math.max(1, Math.ceil(fitProgress * 8))) : 0
    const flash = matchFlash > 0 ? (matchFlash > 0.7 ? 3 : 1) + Math.floor(now / 140) % 2 : 0
    const frame = ready
      ? -2 - ((flash * 2 + Number(problem)) * 9 + (flash ? Number(fit) : blocks))
      : this.waitingFrame(now)
    if (frame === this.lastFrame) return
    this.lastFrame = frame
    const ctx = this.ctx
    ctx.clearRect(0, 0, PREVIEW_W, PREVIEW_H)

    if (!state.ready) {
      this.drawWaiting(state.now)
    } else {
      this.drawReady(state, blocks)
    }
  }

  private waitingFrame(now: number): number {
    const flicker = Math.floor(now / 240)
    const sweep = Math.floor(now / 95) % 48
    const guide = Math.floor(now / 300) % 42 // 7 dash positions and 6 label variants
    const rec = Math.floor(now / 450) % 2
    const meter = Math.floor(now / 180) % 8
    return (((flicker * 48 + sweep) * 42 + guide) * 2 + rec) * 8 + meter
  }

  private drawWaiting(now: number): void {
    const ctx = this.ctx

    // Subtle scanline flicker across the camera feed.
    ctx.fillStyle = rgba(PAL.night0, 0.24)
    for (let y = 0; y < PREVIEW_H; y += 3) {
      ctx.fillRect(0, y, PREVIEW_W, 1)
    }
    const flickerStep = Math.floor(now / 240)
    const bandY = ((flickerStep * 37) % (PREVIEW_H - 36)) + 18
    ctx.fillStyle = rgba(PAL.night0, 0.26)
    ctx.fillRect(0, bandY, PREVIEW_W, 6)
    for (let i = 0; i < 3; i++) {
      const bx = ((flickerStep * 53 + i * 67) % (PREVIEW_W - 24)) + 12
      const by = ((flickerStep * 29 + i * 41) % (PREVIEW_H - 42)) + 20
      ctx.fillStyle = i === 0 ? rgba(PAL.moon0, 0.45) : rgba(PAL.night4, 0.5)
      ctx.fillRect(bx, by, i === 1 ? 6 : 4, 1)
    }

    // Stepped pixel scan bar moving in 4px increments every 95ms.
    const barMinY = 20
    const barMaxY = 116
    const stops = Math.floor((barMaxY - barMinY) / 4) // 24
    const period = stops * 2
    const phase = Math.floor(now / 95) % period
    const goingDown = phase < stops
    const idx = goingDown ? phase : period - phase
    const barY = barMinY + idx * 4
    const dir = goingDown ? 1 : -1

    this.drawScanWake(barY, dir)

    // Top and bottom security HUD bars.
    ctx.fillStyle = rgba(PAL.night0, 0.72)
    ctx.fillRect(0, 0, PREVIEW_W, 15)
    ctx.fillStyle = hex(PAL.night3)
    ctx.fillRect(0, 15, PREVIEW_W, 1)

    ctx.fillStyle = rgba(PAL.night0, 0.84)
    ctx.fillRect(0, 124, PREVIEW_W, PREVIEW_H - 124)
    ctx.fillStyle = hex(PAL.night3)
    ctx.fillRect(0, 123, PREVIEW_W, 1)

    // Dashed marching oval guide.
    const dashShift = Math.floor(now / 300) % 7
    this.drawOval(PAL.moon1, { dashed: true, dashShift, cardinalColor: PAL.gold2 })

    // Corner viewfinder brackets.
    this.drawBrackets(PAL.moon1, PAL.gold2, Math.floor(now / 450) % 2 === 0)

    // Top HUD: blinking REC dot + CAM-01 + stepped signal strength (kept clear of corner brackets).
    const recOn = Math.floor(now / 450) % 2 === 0
    ctx.fillStyle = hex(PAL.night0)
    ctx.fillRect(21, 5, 6, 6)
    ctx.fillStyle = hex(recOn ? PAL.red2 : PAL.red0)
    ctx.fillRect(22, 6, 4, 4)
    if (recOn) {
      ctx.fillStyle = hex(PAL.gold3)
      ctx.fillRect(23, 7, 1, 1)
    }
    ctx.drawImage(this.recLabels[recOn ? 0 : 1], 28, 0)

    ctx.drawImage(this.cameraLabel, 160 - this.cameraLabel.width, 0)
    const sigLevel = (Math.floor(now / 300) % 3) + 1
    for (let b = 0; b < 3; b++) {
      const h = (b + 1) * 2
      ctx.fillStyle = hex(b < sigLevel ? PAL.gold2 : PAL.night3)
      ctx.fillRect(162 + b * 4, 11 - h, 2, h)
    }

    // Bottom HUD: blinking SCANNING... text + 8-block pixel progress meter.
    ctx.drawImage(this.scanningLabels[Math.floor(now / 300) % 6], 18, 125)

    const filled = (Math.floor(now / 180) % 8) + 1
    this.drawBlockMeter(114, 128, filled, 8, PAL.gold2, PAL.gold3)
  }

  private drawScanWake(barY: number, dir: number): void {
    const ctx = this.ctx
    const xStart = 12
    const xEnd = 180

    // Trailing two 4px-tall pixel-dither bands behind the scan bar.
    for (let band = 1; band <= 2; band++) {
      const y0 = barY - dir * band * 4
      for (let dy = 0; dy < 4; dy++) {
        const y = y0 + dy
        if (y < 16 || y >= 123) continue
        for (let x = xStart; x < xEnd; x++) {
          const on = band === 1 ? (x + y) % 2 === 0 : x % 2 === 0 && y % 2 === 0
          if (!on) continue
          const inOval = insideOval(x, y)
          const color = band === 1 ? (inOval ? PAL.gold2 : PAL.moon1) : inOval ? PAL.gold1 : PAL.moon0
          ctx.fillStyle = rgba(color, band === 1 ? 0.65 : 0.45)
          ctx.fillRect(x, y, 1, 1)
        }
      }
    }

    // Crisp 2px leading scan bar, brighter where crossing the face oval.
    for (let x = xStart; x < xEnd; x++) {
      const inOval = insideOval(x, barY)
      ctx.fillStyle = hex(inOval ? PAL.gold3 : PAL.gold2)
      ctx.fillRect(x, barY, 1, 1)
      ctx.fillStyle = hex(inOval ? PAL.gold2 : PAL.moon1)
      ctx.fillRect(x, barY + 1, 1, 1)
    }

    // Mechanical rail carriages at both edges of the scan bar.
    ctx.fillStyle = hex(PAL.night0)
    ctx.fillRect(7, barY - 2, 6, 6)
    ctx.fillRect(179, barY - 2, 6, 6)
    ctx.fillStyle = hex(PAL.gold2)
    ctx.fillRect(8, barY - 1, 4, 4)
    ctx.fillRect(180, barY - 1, 4, 4)
    ctx.fillStyle = hex(PAL.gold3)
    ctx.fillRect(9, barY, 2, 2)
    ctx.fillRect(181, barY, 2, 2)
  }

  private drawReady(state: ScanFxState, blocks: number): void {
    const ctx = this.ctx
    const { fit, problem, matchFlash, now } = state

    // Subtle scanline texture only when match flashes, otherwise keep preview clear.
    if (matchFlash > 0.7) {
      ctx.fillStyle = rgba(PAL.gold3, 0.3)
      for (let y = CY - RY; y <= CY + RY; y += 2) {
        for (let x = CX - RX; x <= CX + RX; x += 2) {
          if (insideOval(x, y)) ctx.fillRect(x, y, 1, 1)
        }
      }
    }

    const ovalColor = problem ? PAL.red2 : fit ? PAL.gold2 : PAL.moon1
    const tickColor = fit ? PAL.gold3 : problem ? PAL.red2 : undefined
    this.drawOval(ovalColor, { dashed: false, dashShift: 0, cardinalColor: tickColor })

    const bracketColor = matchFlash > 0 ? PAL.gold3 : ovalColor
    const pipColor = fit || matchFlash > 0 ? PAL.gold3 : problem ? PAL.red2 : PAL.gold2
    this.drawBrackets(bracketColor, pipColor, fit || matchFlash > 0)

    ctx.drawImage(this.cameraLabel, 173 - this.cameraLabel.width, 1)

    // Short "MATCH" flash badge upon SDK ready.
    if (matchFlash > 0) {
      const bx = CX - 32
      const by = 121
      ctx.fillStyle = hex(PAL.night0)
      ctx.fillRect(bx, by, 64, 16)
      ctx.fillStyle = hex(PAL.gold2)
      ctx.fillRect(bx, by, 64, 1)
      ctx.fillRect(bx, by + 15, 64, 1)
      ctx.fillRect(bx, by, 1, 16)
      ctx.fillRect(bx + 63, by, 1, 16)
      ctx.fillStyle = hex(PAL.gold3)
      ctx.fillRect(bx + 2, by + 2, 2, 2)
      ctx.fillRect(bx + 60, by + 2, 2, 2)
      ctx.fillRect(bx + 2, by + 12, 2, 2)
      ctx.fillRect(bx + 60, by + 12, 2, 2)
      const label = this.matchLabels[Math.floor(now / 140) % 2]
      ctx.drawImage(label, Math.round(CX - label.width / 2), by)
      return
    }

    // 1s fit-lock meter below the oval when face fits.
    if (fit) {
      this.drawBlockMeter(CX - 29, 130, blocks, 8, PAL.gold2, PAL.gold3)
    }
  }

  private drawOval(
    color: number,
    opts: { dashed: boolean; dashShift: number; cardinalColor?: number }
  ): void {
    const ctx = this.ctx
    const shadow = hex(PAL.night0)
    const stroke = hex(color)

    for (let i = 0; i < OVAL_POINTS.length; i++) {
      if (opts.dashed && (i + opts.dashShift) % 7 >= 4) continue
      const p = OVAL_POINTS[i]
      ctx.fillStyle = shadow
      ctx.fillRect(p.x, p.y + 1, 1, 1)
      ctx.fillStyle = stroke
      ctx.fillRect(p.x, p.y, 1, 1)
    }

    if (opts.cardinalColor !== undefined) {
      ctx.fillStyle = hex(opts.cardinalColor)
      ctx.fillRect(CX - 1, CY - RY - 2, 3, 4) // N
      ctx.fillRect(CX - 1, CY + RY - 1, 3, 4) // S
      ctx.fillRect(CX - RX - 2, CY - 1, 4, 3) // W
      ctx.fillRect(CX + RX - 1, CY - 1, 4, 3) // E
    }
  }

  private drawBrackets(color: number, pipColor: number, pipOn: boolean): void {
    const ctx = this.ctx
    const inset = 4
    const arm = 14
    const t = 2
    const corners: Array<{ x: number; y: number; sx: 1 | -1; sy: 1 | -1 }> = [
      { x: inset, y: inset, sx: 1, sy: 1 },
      { x: PREVIEW_W - inset - 1, y: inset, sx: -1, sy: 1 },
      { x: inset, y: PREVIEW_H - inset - 1, sx: 1, sy: -1 },
      { x: PREVIEW_W - inset - 1, y: PREVIEW_H - inset - 1, sx: -1, sy: -1 }
    ]

    for (const c of corners) {
      const hx = c.sx > 0 ? c.x : c.x - arm + 1
      const hy = c.sy > 0 ? c.y : c.y - t + 1
      const vx = c.sx > 0 ? c.x : c.x - t + 1
      const vy = c.sy > 0 ? c.y : c.y - arm + 1

      ctx.fillStyle = hex(PAL.night0)
      ctx.fillRect(hx - 1, hy - 1, arm + 2, t + 2)
      ctx.fillRect(vx - 1, vy - 1, t + 2, arm + 2)

      ctx.fillStyle = hex(color)
      ctx.fillRect(hx, hy, arm, t)
      ctx.fillRect(vx, vy, t, arm)

      if (pipOn) {
        const px = c.sx > 0 ? c.x + 3 : c.x - 4
        const py = c.sy > 0 ? c.y + 3 : c.y - 4
        ctx.fillStyle = hex(pipColor)
        ctx.fillRect(px, py, 2, 2)
      }
    }
  }

  private drawBlockMeter(
    x: number,
    y: number,
    filled: number,
    total: number,
    fillColor: number,
    headColor: number
  ): void {
    const ctx = this.ctx
    const w = total * 7 + 2 // 5px block + 2px gap per block + 2px outer padding
    const h = 10

    ctx.fillStyle = hex(PAL.night1)
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = hex(PAL.night4)
    ctx.fillRect(x, y, w, 1)
    ctx.fillRect(x, y + h - 1, w, 1)
    ctx.fillRect(x, y, 1, h)
    ctx.fillRect(x + w - 1, y, 1, h)

    for (let i = 0; i < total; i++) {
      const bx = x + 2 + i * 7
      const by = y + 2
      if (i < filled) {
        ctx.fillStyle = hex(i === filled - 1 ? headColor : fillColor)
      } else {
        ctx.fillStyle = hex(PAL.night2)
      }
      ctx.fillRect(bx, by, 5, 6)
    }
  }

  private makeLabel(text: string, color: number): HTMLCanvasElement {
    const label = document.createElement('canvas')
    const ctx = label.getContext('2d', { willReadFrequently: true })!
    const font = `16px "${FONT}", monospace`
    ctx.font = font
    label.width = Math.ceil(ctx.measureText(text).width) + 4
    label.height = 19
    ctx.font = font
    ctx.fillText(text, 2, 12)
    const image = ctx.getImageData(0, 0, label.width, label.height)
    const mask = image.data.slice()
    for (let y = 0; y < label.height; y++) {
      for (let x = 0; x < label.width; x++) {
        const i = (y * label.width + x) * 4
        const ink = mask[i + 3] >= 110
        const shadow = y > 0 && mask[i + 3 - label.width * 4] >= 110
        const rgb = ink ? color : PAL.night0
        image.data[i] = rgb >> 16
        image.data[i + 1] = (rgb >> 8) & 255
        image.data[i + 2] = rgb & 255
        image.data[i + 3] = ink || shadow ? 255 : 0
      }
    }
    ctx.putImageData(image, 0, 0)
    return label
  }
}
