import { expect, test } from 'vitest'
import { newState, respawn, step, type Input, type Level } from './heist-rules.mts'

test('a real catch drops loot saved at a lantern and lets the thief retake it', () => {
  const painting = { x: 220, y: 80 }
  const lantern = { x: 80, y: 80 }
  const guard = { x: 150, y: 80, facing: 1, zone: { x: 130, y: 0, w: 40, h: 80 } }
  const spawn = { x: 0, y: 80 }
  const level: Level = {
    spawn, exit: spawn, painting, checkpoints: [lantern], guards: [guard], exhibits: [], shadows: []
  }
  const s = newState(level)
  const idle: Input = {
    ...spawn, moving: false, blink: false, headMoved: false, talkStarted: false,
    face: null, eyesClosed: false, faceOk: true
  }

  expect(step(s, level, { ...idle, ...painting }, 0)).toContain('loot')
  expect(step(s, level, { ...idle, ...lantern }, 0)).toContain('checkpoint')
  expect(s.checkpoint).toEqual({ ...lantern, loot: true })

  s.hearts = 1
  s.guards[0].phase = 'watch'
  expect(step(s, level, { ...idle, x: guard.x }, 0)).toContain('heartUsed')
  expect(s.loot).toBe(true)
  expect(s.over).toBeNull()

  s.guards[0].phase = 'watch'
  step(s, level, { ...idle, x: guard.x }, 0)
  expect(s.over).toBe('caught')
  expect(s.loot).toBe(true)
  expect(respawn(s, level)).toEqual({ ...lantern, loot: false })
  expect(s.loot).toBe(false)
  expect(step(s, level, { ...idle, ...lantern }, 0)).not.toContain('checkpoint')
  expect(step(s, level, { ...idle, ...painting }, 0)).toContain('loot')
  expect(s.loot).toBe(true)
})
