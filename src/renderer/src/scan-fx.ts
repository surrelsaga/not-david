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
  private readonly scratch: HTMLCanvasElement
  private readonly scratchCtx: CanvasRenderingContext2D

  constructor() {
    this.canvas = document.createElement('canvas')
    this.canvas.width = PREVIEW_W
    this.canvas.height = PREVIEW_H
    this.canvas.style.cssText =
      'position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; image-rendering: pixelated; z-index: 2'
    this.ctx = this.canvas.getContext('2d')!
    this.ctx.imageSmoothingEnabled = false

    this.scratch = document.createElement('canvas')
    this.scratch.width = PREVIEW_W
    this.scratch.height = 18
    this.scratchCtx = this.scratch.getContext('2d', { willReadFrequently: true })!
    this.scratchCtx.imageSmoothingEnabled = false
  }

  render(state: ScanFxState): void {
    const ctx = this.ctx
    ctx.clearRect(0, 0, PREVIEW_W, PREVIEW_H)

    if (!state.ready) {
      this.drawWaiting(state.now)
    } else {
      this.drawReady(state)
    }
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
    this.drawPixelText('REC', 30, 5, hex(recOn ? PAL.marble4 : PAL.marble1), 'left', true)

    this.drawPixelText('CAM-01', 158, 5, hex(PAL.moon1), 'right', true)
    const sigLevel = (Math.floor(now / 300) % 3) + 1
    for (let b = 0; b < 3; b++) {
      const h = (b + 1) * 2
      ctx.fillStyle = hex(b < sigLevel ? PAL.gold2 : PAL.night3)
      ctx.fillRect(162 + b * 4, 11 - h, 2, h)
    }

    // Bottom HUD: blinking SCANNING... text + 8-block pixel progress meter.
    const dotCount = (Math.floor(now / 300) % 3) + 1
    const scanColor = Math.floor(now / 300) % 2 === 0 ? PAL.gold3 : PAL.gold2
    this.drawPixelText(`SCANNING${'.'.repeat(dotCount)}`, 20, 130, hex(scanColor), 'left', true)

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

  private drawReady(state: ScanFxState): void {
    const ctx = this.ctx
    const { fit, fitProgress, problem, matchFlash, now } = state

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

    this.drawPixelText('CAM-01', 171, 6, hex(PAL.moon1), 'right', true)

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
      const labelColor = Math.floor(now / 140) % 2 === 0 ? PAL.gold3 : PAL.gold2
      this.drawPixelText('MATCH', CX, by + 5, hex(labelColor), 'center', true)
      return
    }

    // 1s fit-lock meter below the oval when face fits.
    if (fit) {
      const blocks = Math.min(8, Math.max(1, Math.ceil(fitProgress * 8)))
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

  private drawPixelText(
    text: string,
    x: number,
    y: number,
    colorHex: string,
    align: 'left' | 'center' | 'right',
    shadow: boolean
  ): void {
    const sctx = this.scratchCtx
    sctx.clearRect(0, 0, this.scratch.width, this.scratch.height)
    sctx.font = `16px "${FONT}", monospace`
    sctx.textBaseline = 'alphabetic'
    sctx.textAlign = 'left'
    const measured = Math.ceil(sctx.measureText(text).width)
    const w = Math.min(this.scratch.width, Math.max(1, measured + 4))
    const h = this.scratch.height
    sctx.fillStyle = '#ffffff'
    sctx.fillText(text, 2, 12)

    const img = sctx.getImageData(0, 0, w, h)
    const data = img.data
    const mask = new Uint8Array(w * h)
    for (let i = 0; i < mask.length; i++) {
      mask[i] = data[i * 4 + 3] >= 110 ? 1 : 0
    }

    const drawX =
      align === 'center'
        ? Math.round(x - measured / 2) - 2
        : align === 'right'
          ? Math.round(x - measured) - 2
          : Math.round(x) - 2
    const drawY = Math.round(y) - 5

    if (shadow) {
      const [sr, sg, sb] = rgb(PAL.night0)
      this.blitMask(img, mask, sr, sg, sb)
      this.ctx.drawImage(this.scratch, 0, 0, w, h, drawX, drawY + 1, w, h)
    }

    const parsed = Number.parseInt(colorHex.slice(1), 16)
    this.blitMask(img, mask, (parsed >> 16) & 0xff, (parsed >> 8) & 0xff, parsed & 0xff)
    this.ctx.drawImage(this.scratch, 0, 0, w, h, drawX, drawY, w, h)
  }

  private blitMask(img: ImageData, mask: Uint8Array, r: number, g: number, b: number): void {
    const data = img.data
    for (let i = 0; i < mask.length; i++) {
      const idx = i * 4
      if (mask[i]) {
        data[idx] = r
        data[idx + 1] = g
        data[idx + 2] = b
        data[idx + 3] = 255
      } else {
        data[idx] = 0
        data[idx + 1] = 0
        data[idx + 2] = 0
        data[idx + 3] = 0
      }
    }
    this.scratchCtx.putImageData(img, 0, 0)
  }
}
