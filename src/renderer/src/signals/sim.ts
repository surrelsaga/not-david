// Keyboard stand-in for the SDK (BUILD_PLAN §5). The game reads only `Signals`;
// M3 adds signals/sdk.ts with the same shape.
import type { Face } from '../game/rules'

export interface Signals {
  validationCode: number // 0 = face OK
  blinkCount: number // increments once per blink
  talking: boolean
  headOffset: number // 0..1, distance from the calibrated head position
  expression: Record<Face, number> // 0..100
}

const EXPR: Record<string, Face> = { '1': 'neutral', '2': 'happy', '3': 'surprise' }
let talkUntil = 0
let headUntil = 0

export const sim: Signals = {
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
