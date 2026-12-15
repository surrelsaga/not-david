// Keyboard stand-in for the SDK (BUILD_PLAN §5). Same `Signals` contract as signals/sdk.ts.
import type { Face } from '../game/rules'
import type { Signals } from './types'

const EXPR: Record<string, Face> = { '1': 'neutral', '2': 'happy', '3': 'surprise' }
const preview = document.createElement('canvas')
preview.width = 320
preview.height = 240
const ctx = preview.getContext('2d')!
let drawnAt = -Infinity
let blinkUntil = 0
let talkUntil = 0
let headUntil = 0

export const sim: Signals = {
  ready: true,
  validationHint: '',
  head: { x: 0.5, y: 0.5, size: 0.3 },
  get source() {
    const now = performance.now()
    if (now - drawnAt >= 1000 / 15) {
      drawnAt = now
      drawFace()
    }
    return preview
  },
  setBaseline() {},
  validationCode: 0,
  blinkCount: 0,
  eyesClosed: false,
  get talking() { return performance.now() < talkUntil },
  get headOffset() { return performance.now() < headUntil ? 1 : 0 },
  expression: { happy: 0, neutral: 100, surprise: 0 }
}

// B blink · H head · T talk · 1 neutral 2 smile 3 scream · hold E = eyes closed · hold V = face lost
addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase()
  if (key === 'v') sim.validationCode = 0
  if (key === 'e') sim.eyesClosed = false
})
addEventListener('blur', () => { sim.validationCode = 0; sim.eyesClosed = false })
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return
  if (e.repeat) return
  const k = e.key.toLowerCase()
  if (k === 'b') {
    sim.blinkCount++
    blinkUntil = performance.now() + 150
  }
  if (k === 'h') headUntil = performance.now() + 400
  if (k === 't') talkUntil = performance.now() + 600
  if (k === 'e') sim.eyesClosed = true
  if (k === 'v') sim.validationCode = 1
  const f = EXPR[k]
  if (f) sim.expression = { happy: 0, neutral: 0, surprise: 0, [f]: 100 }
})

function drawFace(): void {
  const head = sim.head!
  const x = head.x * preview.width + 16 * sim.headOffset, y = head.y * preview.height
  const oval = (x: number, y: number, rx: number, ry: number, colour: string): void => {
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#282247'
  ctx.fillRect(0, 0, preview.width, preview.height)
  oval(x, y + 104, 76, 48, '#16233a')
  oval(x, y + 56, 21, 28, '#b57e5a')
  oval(x, y - 4, 50, 65, '#2a1a14')
  oval(x, y + 8, 48, 57, '#b57e5a')
  oval(x - 5, y + 5, 41, 52, '#d9a57e')
  oval(x - 16, y - 39, 32, 19, '#2a1a14')
  oval(x + 24, y - 38, 23, 12, '#4a2e20')
  for (const dx of [-20, 20]) {
    oval(x + dx, y - 13, 9, 2, '#5c3624')
    if (sim.eyesClosed || performance.now() < blinkUntil) oval(x + dx, y - 4, 7, 1.5, '#2a1a14')
    else {
      oval(x + dx, y - 4, 9, 6, '#f2ebde')
      oval(x + dx - 1, y - 4, 4, 6, '#0e0b1a')
    }
  }
  oval(x + 2, y + 14, 5, 4, '#b57e5a')
  if (sim.talking || sim.expression.surprise) oval(x, y + 34, 9, 12, '#4a0f1e')
  else if (sim.expression.happy) {
    oval(x, y + 31, 15, 8, '#4a0f1e')
    oval(x, y + 28, 12, 3, '#f2ebde')
  } else oval(x, y + 32, 10, 3, '#5c3624')
}
