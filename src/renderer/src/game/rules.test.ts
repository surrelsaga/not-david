import { expect, test } from 'vitest'
import { MAP, newState, step, topFace, TUNE, type Input, type State } from './rules'

const idle: Input = { dir: 0, blink: false, headMoved: false, talkStarted: false, face: 'happy', faceOk: true }
const watching = (px = MAP.exhibits[0].x): State => ({ ...newState(), px, phase: 'watch', phaseLeft: 3, watchT: 1 })

test('moving or standing in the open during a watch is caught', () => {
  const a = watching(); step(a, { ...idle, dir: 1 }, 0.016)
  expect(a.over).toBe('caught')
  const b = watching(300); step(b, idle, 0.016)
  expect(b.reason).toMatch(/open/)
})

test('matching face on an exhibit is safe; wrong face builds suspicion', () => {
  const ok = watching(); step(ok, idle, 0.5)
  expect(ok.sus).toBe(0)
  const bad = watching(); step(bad, { ...idle, face: 'surprise' }, 0.5)
  expect(bad.sus).toBeCloseTo(TUNE.wrongFacePerSec * 0.5)
})

test('blink, talk add suspicion; 50% triggers one double-take; 100% is caught', () => {
  const s = watching()
  step(s, { ...idle, talkStarted: true }, 0.01)
  expect(step(s, { ...idle, blink: true }, 0.01)).toContain('doubleTake')
  expect(s.phaseLeft).toBeGreaterThan(4)
  step(s, { ...idle, talkStarted: true }, 0.01) // 90
  expect(s.over).toBeNull()
  step(s, { ...idle, blink: true }, 0.01)
  expect(s.over).toBe('caught')
})

test('losing the face during a watch pauses and costs nothing', () => {
  const s = watching(); step(s, { ...idle, faceOk: false, blink: true, dir: 1 }, 1)
  expect(s.paused).toBe(true)
  expect(s.over).toBeNull()
  expect(s.sus).toBe(0)
})

test('eyes dry under the light and blink on their own', () => {
  const s = { ...watching(), phaseLeft: 10 } // dryness needs ~3.85 s, longer than a normal watch
  let ev: string[] = []
  for (let i = 0; i < 300 && !ev.includes('autoBlink'); i++) ev = step(s, idle, 0.016)
  expect(ev).toContain('autoBlink')
  expect(s.blinks).toBe(1)
})

test('steal the painting then reach the exit to escape', () => {
  const s = { ...newState(), px: MAP.paintingX - 5 }
  step(s, idle, 0.01)
  expect(s.loot).toBe(true)
  s.px = MAP.exitX + 5
  step(s, idle, 0.01)
  expect(s.over).toBe('escaped')
})

test('topFace needs a clear winner', () => {
  expect(topFace({ happy: 80, neutral: 10, surprise: 10 })).toBe('happy')
  expect(topFace({ happy: 30, neutral: 35, surprise: 35 })).toBeNull()
})
