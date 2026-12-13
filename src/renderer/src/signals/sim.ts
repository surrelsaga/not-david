// Keyboard stand-in for the SDK (BUILD_PLAN §5). Same `Signals` contract as signals/sdk.ts.
import type { Face } from '../game/rules'
import type { Signals } from './types'

const EXPR: Record<string, Face> = { '1': 'neutral', '2': 'happy', '3': 'surprise' }
let talkUntil = 0
let headUntil = 0

export const sim: Signals = {
  ready: true,
  validationHint: '',
  head: { x: 0.5, y: 0.5, size: 0.3 },
  setBaseline() {},
  validationCode: 0,
  blinkCount: 0,
  get talking() { return performance.now() < talkUntil },
  get headOffset() { return performance.now() < headUntil ? 1 : 0 },
  expression: { happy: 0, neutral: 100, surprise: 0 }
}

// B blink · H head · T talk · 1 neutral 2 smile 3 scream · hold V = "face lost"
addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'v') sim.validationCode = 0 })
addEventListener('blur', () => { sim.validationCode = 0 })
addEventListener('keydown', (e) => {
  if (e.repeat) return
  const k = e.key.toLowerCase()
  if (k === 'b') sim.blinkCount++
  if (k === 'h') headUntil = performance.now() + 400
  if (k === 't') talkUntil = performance.now() + 600
  if (k === 'v') sim.validationCode = 1
  const f = EXPR[k]
  if (f) sim.expression = { happy: 0, neutral: 0, surprise: 0, [f]: 100 }
})
