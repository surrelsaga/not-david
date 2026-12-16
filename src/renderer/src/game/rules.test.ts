import { expect, test } from 'vitest'
import { facePresent } from '../signals/messages'
import { activeDistraction, DISTRACTIONS } from '../../../shared/distractions.mjs'
import tutorialMap from '../maps/tutorial.json'
import map from '../maps/grand-hall.json'
import { exhibitAt, inRect, LESSON_AWAY, guardOver, levelFromTiled, matchAlarmReadyAt, matchGuard, newState, respawn, step, syncMatchGuards, topFace, TUNE, type Input, type State } from './rules'

const level = levelFromTiled(map)
const ex = level.exhibits.find((e) => e.y === level.spawn.y && e.face)! // first face exhibit on floor 1
const g1 = level.guards.findIndex((g) => g.zone.y + g.zone.h === ex.y) // the floor-1 guard
const idle: Input = { x: ex.x, y: ex.y, moving: false, blink: false, headMoved: false, talkStarted: false, face: ex.face ?? null, eyesClosed: false, faceOk: true }

test('a distraction leaves suspicion and catches to the face and movement rules', () => {
  const match = levelFromTiled(map, 1234, 0)
  const now = 6
  const baseline = newState(match)
  syncMatchGuards(baseline, match, now, [])
  const stand = match.exhibits.find((exhibit) =>
    exhibit.kind === 'statue' && guardOver(baseline, match, exhibit)?.g.phase === 'watch')!
  expect(stand).toBeDefined()
  for (const kind of DISTRACTIONS) {
    for (const moving of [false, true]) {
      const clean = newState(match)
      const distracted = newState(match)
      for (const state of [clean, distracted]) {
        syncMatchGuards(state, match, now, [])
        state.sus = 90
      }
      const input = { ...idle, ...stand, face: stand.face!, moving }
      expect(activeDistraction({ kind, from: 'The Fox', expiresAt: 4000 }, 1)?.kind).toBe(kind)
      expect(step(distracted, match, input, 0.05)).toEqual(step(clean, match, input, 0.05))
      expect([distracted.sus, distracted.over, distracted.catches]).toEqual([90, moving ? 'caught' : null, Number(moving)])
    }
  }
})

test('match guards agree through catches, respawns and local double takes', () => {
  const aLevel = levelFromTiled(map, 1234, 0), bLevel = levelFromTiled(map, 1234, 1)
  const a = newState(aLevel, () => 0), b = newState(bLevel, () => 0.9)
  const phases = (s: State) => s.guards.map(({ phase, phaseLeft, watchT }) => ({ phase, phaseLeft, watchT }))
  for (let t = 0; t < 45; t += 0.1) {
    syncMatchGuards(a, aLevel, t, [])
    syncMatchGuards(b, bLevel, t, [])
    if (a.over) respawn(a, aLevel)
    step(a, aLevel, { ...idle, ...aLevel.spawn, moving: true, faceOk: false }, 0.1)
    const stand = bLevel.exhibits.find((e) => e.kind === 'statue' && e.face && guardOver(b, bLevel, e)?.g.phase === 'watch')
    if (stand) {
      b.sus = TUNE.doubleTakeAt
      step(b, bLevel, { ...idle, ...stand, face: stand.face!, faceOk: false }, 0.1)
    }
    expect(phases(a)).toEqual(phases(b))
  }
  expect(a.catches).toBeGreaterThan(0)
  expect(b.catches).toBe(0)
})

test('a match heart and lantern respawn each protect the thief for at least two seconds', () => {
  const match = levelFromTiled(map, 1234, 0)
  const state = newState(match)
  const input = { ...idle, ...match.spawn, moving: true }
  const guard = guardOver(state, match, input)!.g
  guard.phase = 'watch'
  guard.phaseLeft = 0.5

  state.hearts = 1
  expect(step(state, match, input, 0.1)).toContain('heartUsed')
  expect(state.catches).toBe(1)
  expect(state.invisibility).toBe(2)
  expect(step(state, match, input, 1.9)).toEqual([])
  expect(state.catches).toBe(1)
  step(state, match, input, 0.2)
  expect(state.over).toBe('caught')

  const checkpoint = respawn(state, match)
  expect(checkpoint.x).toBe(match.spawn.x)
  expect(guard.phase).toBe('watch')
  expect(state.invisibility).toBe(2)
  step(state, match, input, 1.9)
  expect(state.over).toBeNull()
  expect(state.catches).toBe(2)
  step(state, match, input, 0.2)
  expect(state.catches).toBe(3)
})

test('a match heart and lantern respawn protect the thief until the current long watch ends', () => {
  const match = levelFromTiled(map, 1234, 0)
  const input = { ...idle, ...match.spawn, moving: true }
  const start = 0
  const alarms = [start]
  for (const hearts of [0, 1]) {
    const state = newState(match)
    const guardIndex = match.guards.indexOf(guardOver(state, match, input)!.def)
    let now = start
    while (matchGuard(match.seed!, guardIndex, now, alarms, match.guards[guardIndex].warning).phase !== 'watch') now += 0.1
    syncMatchGuards(state, match, now, alarms)
    const remaining = state.guards[guardIndex].phaseLeft
    expect(remaining).toBeGreaterThan(2.1)

    state.hearts = hearts
    step(state, match, input, 0)
    if (!hearts) respawn(state, match)
    expect(state.invisibility).toBeCloseTo(remaining)

    syncMatchGuards(state, match, now + 2.1, alarms)
    expect(state.guards[guardIndex].phase).toBe('watch')
    step(state, match, input, 2.1)
    expect(state.catches).toBe(1)

    const end = now + remaining + 0.01
    syncMatchGuards(state, match, end, alarms)
    expect(state.guards[guardIndex].phase).toBe('away')
    step(state, match, input, end - now - 2.1)
    expect(state.invisibility).toBe(0)
    expect(state.catches).toBe(1)
  }
})

test('server alarm timestamps extend the next watch for every guard equally', () => {
  const seed = 1234, alarms = [1, 1.5].map((at) => matchAlarmReadyAt(at, at))
  const aLevel = levelFromTiled(map, seed, 0), bLevel = levelFromTiled(map, seed, 3)
  const a = newState(aLevel), b = newState(bLevel)
  for (let i = 0; i < aLevel.guards.length; i++) {
    let t = 1.5
    while (matchGuard(seed, i, t, []).phase !== 'watch') t += 0.01
    const base = matchGuard(seed, i, t, [])
    expect(matchGuard(seed, i, t, alarms).phaseLeft - base.phaseLeft).toBeCloseTo(TUNE.doubleTake * 2)
    expect(matchGuard(seed, i, t, [t + 0.1])).toEqual(base)
    expect(matchGuard(seed, i, t, [matchAlarmReadyAt(t - 0.8, t - 0.8)])).toEqual(base)
    const after = t + base.phaseLeft + 0.1
    syncMatchGuards(a, aLevel, after, alarms)
    syncMatchGuards(b, bLevel, after, [...alarms])
    expect(a.guards).toEqual(b.guards)
    expect(a.guards[i].phase).toBe('watch')
    expect(matchGuard(seed, i, after, []).phase).toBe('away')
  }
})

test('an alarm arriving more than three seconds late extends the next unstarted watch', () => {
  const seed = 1234, index = 0
  let time = 0
  while (matchGuard(seed, index, time, []).phase !== 'watch') time += 0.01
  const first = matchGuard(seed, index, time, [])
  const receivedAt = time + first.phaseLeft + 0.1
  const caughtAt = first.watchStart! - 1.1
  expect(receivedAt - caughtAt).toBeGreaterThan(3)
  expect(matchGuard(seed, index, receivedAt, [])).toMatchObject({ phase: 'away' })
  const alarms = [matchAlarmReadyAt(caughtAt, receivedAt)]
  expect(matchGuard(seed, index, receivedAt, alarms)).toEqual(matchGuard(seed, index, receivedAt, []))
  expect(matchGuard(seed, index, time, alarms)).toEqual(first)

  time = receivedAt
  while (matchGuard(seed, index, time, []).phase !== 'watch') time += 0.01
  const next = matchGuard(seed, index, time, [])
  expect(matchGuard(seed, index, time, alarms)).toEqual({ ...next, phaseLeft: next.phaseLeft + TUNE.doubleTake })
})

test('four thieves have distinct exits, shared layouts and personal pickups', () => {
  const levels = Array.from({ length: 4 }, (_, i) => levelFromTiled(map, 1234, i))
  const entrances = levels.map(({ spawn }) => spawn.x)
  expect(new Set(entrances).size).toBe(4)
  expect(Math.max(...entrances) - Math.min(...entrances)).toBeLessThanOrEqual(64)
  for (const level of levels) {
    expect(level.exit).toEqual(level.spawn)
    expect(exhibitAt(level, level.spawn)).toBeUndefined()
    expect(level.painting).toEqual(levels[0].painting)
    expect(level.pickups).toEqual(levels[0].pickups)
    expect(level.pickups!.filter(({ kind }) => kind === 'coin')).toHaveLength(15)
    expect(level.pickups!.filter(({ kind }) => kind !== 'coin').map(({ kind }) => kind)).toEqual(['heart'])
  }
  const [aLevel, bLevel] = levels, a = newState(aLevel), b = newState(bLevel)
  const coin = aLevel.pickups!.find(({ kind }) => kind === 'coin')!
  expect(step(a, aLevel, { ...idle, ...coin }, 0.1)).toContain('coin')
  step(a, aLevel, { ...idle, ...coin }, 0.1)
  respawn(a, aLevel)
  expect(a.coins).toBe(1)
  expect(b.coins).toBe(0)
  expect(b.usedPickups.size).toBe(0)
  step(b, bLevel, { ...idle, ...coin }, 0.1)
  expect(b.coins).toBe(1)
  a.loot = true
  step(a, aLevel, { ...idle, ...bLevel.exit }, 0.1)
  expect(a.over).toBeNull()
  step(a, aLevel, { ...idle, ...aLevel.exit }, 0.1)
  expect(a.over).toBe('escaped')
})

/** State where the floor-1 guard is mid-watch and every other guard is far from turning. */
function watching(watchLeft = 3): State {
  const s = newState(level, () => 0.5)
  s.guards.forEach((g) => { g.phase = 'away'; g.phaseLeft = 99 })
  Object.assign(s.guards[g1], { phase: 'watch', phaseLeft: watchLeft, watchT: 1 })
  return s
}

test('a mummy with closed eyes survives a full watch, even if the SDK reports a blink', () => {
  const mummy = level.exhibits.find((e) => e.kind === 'mummy' && e.y === ex.y)!
  const s = watching(3.8)
  s.guards[g1].watchT = 0
  s.dry = 80
  for (let i = 0; i < 240; i++) {
    step(s, level, { ...idle, ...mummy, face: null, eyesClosed: true, blink: i === 90 }, 1 / 60)
  }
  expect(s.guards[g1].phase).toBe('away')
  expect(s).toMatchObject({ dry: 0, over: null, sus: 0, blinks: 0 })
})

test('a mummy with open eyes starts gaining suspicion after grace and gets caught', () => {
  const mummy = level.exhibits.find((e) => e.kind === 'mummy' && e.y === ex.y)!
  const s = watching(3.8)
  s.guards[g1].watchT = 0
  const open = { ...idle, ...mummy, face: null }
  step(s, level, open, TUNE.grace)
  expect(s.sus).toBe(0)
  for (let i = 0; i < 180; i++) step(s, level, open, 1 / 60)
  expect(s.over).toBe('caught')
  expect(s.reason).toBe('You opened your eyes.\nMummies keep their eyes shut.')
})

test('armour ignores blinks and faces, but repeated head movement gets caught', () => {
  const level = levelFromTiled(map, 1234)
  const armour = level.exhibits.find((e) => e.kind === 'armour')!
  const s = newState(level)
  const guard = guardOver(s, level, armour)!.g
  Object.assign(guard, { phase: 'watch', phaseLeft: 4, watchT: 1 })
  s.dry = 90
  const input = { ...idle, ...armour, face: 'surprise' as const }
  step(s, level, { ...input, blink: true }, 1)
  expect(s).toMatchObject({ over: null, sus: 0, blinks: 0 })
  step(s, level, { ...input, headMoved: true }, 0.01)
  expect(s.sus).toBe(TUNE.armourHead)
  step(s, level, { ...input, headMoved: true }, 0.01)
  step(s, level, { ...input, headMoved: true }, 0.01)
  expect(s.reason).toBe('Your armour rattled.\nKeep your head still.')
  expect(s.over).toBe('caught')
})

test('the map parses: spawn, exit, painting, checkpoints, exhibits, guards with zones', () => {
  expect(level.exhibits.length).toBeGreaterThan(10)
  expect(level.guards.length).toBe(5)
  expect(level.checkpoints.length).toBe(2)
  expect(level.exhibits.filter((e) => e.face === 'neutral').length).toBeLessThanOrEqual(1)
  for (const g of level.guards) expect(g.zone.w).toBeGreaterThan(100)
})

test('moving or standing in the open inside a watching guard\'s light is caught', () => {
  const a = watching(); step(a, level, { ...idle, moving: true }, 0.016)
  expect(a.over).toBe('caught')
  const b = watching(); step(b, level, { ...idle, x: ex.x + 40 }, 0.016)
  expect(b.over).toBe('caught')
})

test('outside any watching zone you can move freely', () => {
  const s = watching()
  const otherFloor = level.exhibits.find((e) => e.y !== ex.y)!
  step(s, level, { ...idle, x: otherFloor.x, y: otherFloor.y, moving: true }, 0.016)
  expect(s.over).toBeNull()
})

test('matching face is safe; wrong face builds suspicion', () => {
  const ok = watching(); step(ok, level, idle, 0.5)
  expect(ok.sus).toBe(0)
  const bad = watching(); step(bad, level, { ...idle, face: ex.face === 'happy' ? 'surprise' : 'happy' }, 0.5)
  expect(bad.sus).toBeCloseTo(TUNE.wrongFacePerSec * 0.5)
})

test('blink, talk add suspicion; 50% double-takes that guard once; 100% is caught', () => {
  const s = watching()
  step(s, level, { ...idle, talkStarted: true }, 0.01)
  expect(step(s, level, { ...idle, blink: true }, 0.01)).toContain('doubleTake')
  expect(s.guards[g1].phaseLeft).toBeGreaterThan(4)
  step(s, level, { ...idle, talkStarted: true }, 0.01) // 90
  expect(s.over).toBeNull()
  step(s, level, { ...idle, blink: true }, 0.01)
  expect(s.over).toBe('caught')
  expect(s.catches).toBe(1)
})

test('camera warm-up skips face checks in solo but still raises suspicion in a match', () => {
  const input = { ...idle, faceOk: false, cameraStarting: true }
  const solo = watching()
  expect(step(solo, level, input, 0.2)).toEqual([])
  expect(solo.sus).toBe(0)
  expect(step(solo, level, { ...input, cameraStarting: false }, 0.2)).toContain('lostFace')

  const match = levelFromTiled(map, 1234, 0)
  const state = newState(match)
  syncMatchGuards(state, match, 6, [])
  const stand = match.exhibits.find((exhibit) =>
    exhibit.kind === 'statue' && guardOver(state, match, exhibit)?.g.phase === 'watch')!
  guardOver(state, match, stand)!.g.watchT = 1
  expect(step(state, match, { ...input, ...stand }, 0.2)).toContain('lostFace')
  expect(state.sus).toBeCloseTo(3)
})

test('a reconnect adds no suspicion in a match, a lost face does', () => {
  const match = levelFromTiled(map, 1234, 0)
  const run = (reconnecting: boolean) => {
    const state = newState(match)
    syncMatchGuards(state, match, 6, [])
    const stand = match.exhibits.find((exhibit) =>
      exhibit.kind === 'statue' && guardOver(state, match, exhibit)?.g.phase === 'watch')!
    guardOver(state, match, stand)!.g.watchT = 1
    step(state, match, { ...idle, ...stand, faceOk: false, reconnecting }, 0.2)
    return state.sus
  }
  expect(run(true)).toBe(0)
  expect(run(false)).toBeCloseTo(3)
})

test('solo charges for a lost face after grace until Away pauses the scene', () => {
  const s = watching()
  s.guards[g1].watchT = 0
  const input = { ...idle, faceOk: false }
  expect(step(s, level, input, TUNE.grace)).toEqual([])
  expect(step(s, level, input, 0.2)).toContain('lostFace')
  expect(s.sus).toBeCloseTo(3)
  expect(s.reason).toBe('Your face left the camera.\nStay in frame.')
  const time = s.time
  expect(step(s, level, { ...input, away: true }, 1)).toEqual([])
  expect(s.time).toBe(time)
  expect(s.sus).toBeCloseTo(3)
})

test('stale metrics skip pose and expression checks while Away is opening', () => {
  const faceOk = facePresent({ ready: true, validationCode: 16, lastFaceAt: performance.now() - 700 })
  const events = step(watching(), level, { ...idle, faceOk, headMoved: true, face: null }, 0.1)
  expect(events).toEqual(['lostFace'])
})

test('a camera warning still allows face checks', () => {
  const s = watching()
  expect(step(s, level, { ...idle, faceOk: facePresent({ ready: true, validationCode: 5, lastFaceAt: performance.now() }), blink: true }, 0.01)).toContain('blink')
  expect(s.sus).toBe(TUNE.blink)
})

test('eyes dry under the light and blink on their own', () => {
  const s = watching(10) // dryness needs ~3.85 s, longer than a normal watch
  let ev: string[] = []
  for (let i = 0; i < 300 && !ev.includes('autoBlink'); i++) ev = step(s, level, idle, 0.016)
  expect(ev).toContain('autoBlink')
})

test('a thief respawns at the lantern and must retake the loot to escape', () => {
  const s = watching()
  s.guards[g1].phase = 'away'
  const [cpA, cpB] = level.checkpoints
  expect(step(s, level, { ...idle, ...cpA }, 0.01)).toContain('checkpoint')
  const painting = level.painting!
  step(s, level, { ...idle, x: painting.x, y: painting.y + 32 }, 0.01)
  expect(s.loot).toBe(true)
  step(s, level, { ...idle, ...cpB }, 0.01)
  s.over = 'caught'
  expect(respawn(s, level)).toMatchObject(cpB)
  expect(s.loot).toBe(false)
  expect(s.over).toBeNull()
  s.guards.forEach((g) => { g.phase = 'away'; g.phaseLeft = 99 })
  step(s, level, { ...idle, ...level.exit }, 0.01)
  expect(s.over).toBeNull()
  expect(step(s, level, { ...idle, x: painting.x, y: painting.y + 32 }, 0.01)).toContain('loot')
  step(s, level, { ...idle, ...level.exit }, 0.01)
  expect(s.over).toBe('escaped')
})

test('ladder shafts are in shadow: climbing in a watched zone is safe', () => {
  const s = watching()
  const ladder = level.shadows.find((r) => r.y + r.h === ex.y)! // the ladder up from floor 1
  step(s, level, { ...idle, x: ladder.x + 8, y: ladder.y + ladder.h - 40, moving: true }, 0.016)
  expect(s.over).toBeNull()
})

test('guardOver prefers the watching guard', () => {
  expect(guardOver(watching(), level, idle)?.g.phase).toBe('watch')
})

test('topFace needs a clear winner', () => {
  expect(topFace({ happy: 80, neutral: 10, surprise: 10 })).toBe('happy')
  expect(topFace({ happy: 30, neutral: 35, surprise: 35 })).toBeNull()
})

const tutorial = levelFromTiled(tutorialMap)

test('blink-only guard ignores talk, head movement, and wrong faces', () => {
  const s = newState(tutorial)
  Object.assign(s.guards[1], { phase: 'watch', phaseLeft: 3, watchT: 1 })
  const input = { ...idle, ...tutorial.exhibits[0], face: 'surprise' as const, talkStarted: true, headMoved: true }
  expect(step(s, tutorial, input, 0.5)).toEqual([])
  expect(s.sus).toBe(0)
  expect(s.dry).toBeGreaterThan(0)
  expect(step(s, tutorial, { ...input, blink: true }, 0.016)).toEqual(['blink'])
  step(s, tutorial, { ...input, moving: true }, 0.016)
  expect(s.over).toBe('caught')
})

test('talk-only guard ignores blinks and does not dry the eyes', () => {
  const s = newState(tutorial)
  Object.assign(s.guards[2], { phase: 'watch', phaseLeft: 6, watchT: 1 })
  const input = { ...idle, ...tutorial.exhibits[1], blink: true, face: 'neutral' as const }
  expect(step(s, tutorial, input, 4)).toEqual([])
  expect(s.dry).toBe(0)
  expect(s.blinks).toBe(0)
  expect(step(s, tutorial, { ...input, talkStarted: true }, 0.016)).toEqual(['talk'])
})

test('the tutorial exit requires the real painting after the fake', () => {
  const s = newState(tutorial)
  expect(step(s, tutorial, { ...idle, ...tutorial.fakes![0] }, 0.016)).toContain('fake')
  step(s, tutorial, { ...idle, ...tutorial.exit }, 0.016)
  expect(s.over).toBeNull()
  expect(step(s, tutorial, { ...idle, ...tutorial.painting! }, 0.016)).toContain('loot')
  step(s, tutorial, { ...idle, ...tutorial.exit }, 0.016)
  expect(s.over).toBe('escaped')
})

test('tutorial retry restores the pick-ups from the last lantern', () => {
  const s = newState(tutorial)
  s.checkpoint = { ...tutorial.checkpoints.at(-1)!, loot: false }
  for (const pickup of tutorial.pickups!) step(s, tutorial, { ...idle, ...pickup }, 0.016)
  expect(s.usedPickups.size).toBe(3)
  respawn(s, tutorial, undefined, true)
  expect(s.usedPickups.size).toBe(0)
  expect(s).toMatchObject({ hearts: 0, speed: 0, invisibility: 0 })
})

test('the Grand Hall exit still requires the painting and guards apply all checks by default', () => {
  const s = watching()
  expect(level.guards[g1].checks).toBeUndefined()
  const noLoot = newState(level)
  step(noLoot, level, { ...idle, ...level.exit }, 0.016)
  expect(noLoot.over).toBeNull()
  expect(step(s, level, {
    ...idle, face: null, blink: true, headMoved: true, talkStarted: true
  }, 0.016)).toEqual(['blink', 'head', 'talk', 'wrongFace', 'doubleTake'])
})

test('jumping across each tutorial divider saves its checkpoint and starts the next guard', () => {
  const lesson = levelFromTiled(tutorialMap)
  const s = newState(lesson)
  s.guards.forEach((guard) => { guard.phaseLeft = Infinity })

  lesson.checkpoints.forEach((cp, i) => {
    const airborne = { ...idle, x: cp.x, y: cp.y - 48, moving: true }
    step(s, lesson, { ...airborne, x: cp.x - 1 }, 0.016, undefined, cp.x - 2)
    expect(s.guards[i + 1].phaseLeft).toBe(Infinity)

    step(s, lesson, airborne, 0.016, undefined, cp.x - 1)
    expect(s.checkpoint).toMatchObject(cp)
    expect(s.guards[i + 1].phaseLeft).toBe(LESSON_AWAY)
    if (s.guards[i + 2]) expect(s.guards[i + 2].phaseLeft).toBe(Infinity)

    step(s, lesson, { ...airborne, x: cp.x + 1 }, LESSON_AWAY, undefined, cp.x)
    expect(s.guards[i + 1].phase).toBe('warn')
  })
})

test('tutorial room 1 guard waits for first movement, then runs normal cycles', () => {
  const s = newState(tutorial)
  s.guards.forEach((guard) => { guard.phaseLeft = Infinity })

  for (let i = 0; i < 10; i++) {
    step(s, tutorial, { ...idle, ...tutorial.spawn }, 0.5, () => 0.5, tutorial.spawn.x)
  }
  expect(s.guards[0].phase).toBe('away')
  expect(s.guards[0].phaseLeft).toBe(Infinity)
  expect(s.over).toBeNull()

  // Moving beyond room 1 does not retroactively arm guard 0.
  const sRoom2 = newState(tutorial)
  sRoom2.guards.forEach((guard) => { guard.phaseLeft = Infinity })
  step(sRoom2, tutorial, { ...idle, x: tutorial.checkpoints[0].x + 20, y: tutorial.spawn.y, moving: true },
    0.016, () => 0.5, tutorial.checkpoints[0].x + 18)
  expect(sRoom2.guards[0].phaseLeft).toBe(Infinity)

  step(s, tutorial, { ...idle, x: tutorial.spawn.x + 2, y: tutorial.spawn.y, moving: true },
    0.016, () => 0.5, tutorial.spawn.x)
  expect(s.guards[0].phaseLeft).toBe(LESSON_AWAY)
  expect(s.guards[1].phaseLeft).toBe(Infinity)

  const alcove = { x: tutorial.guards[0].zone.x + tutorial.guards[0].zone.w + 8, y: tutorial.spawn.y }
  step(s, tutorial, { ...idle, ...alcove }, LESSON_AWAY, () => 0.5, alcove.x)
  expect(s.guards[0].phase).toBe('warn')
  step(s, tutorial, { ...idle, ...alcove }, TUNE.warn, () => 0.5, alcove.x)
  expect(s.guards[0].phase).toBe('watch')
  step(s, tutorial, { ...idle, ...alcove }, s.guards[0].phaseLeft, () => 0.5, alcove.x)
  expect(s.guards[0].phase).toBe('away')
  expect(s.guards[0].phaseLeft).toBeCloseTo((TUNE.away[0] + TUNE.away[1]) / 2)
})

test('the first tutorial guard checks movement and leaves a walkable shadow before the divider', () => {
  const s = newState(tutorial)
  const guard = tutorial.guards[0]
  expect(guard.checks).toEqual([])
  Object.assign(s.guards[0], { phase: 'watch', phaseLeft: 3 })
  const alcove = { x: guard.zone.x + guard.zone.w + 8, y: guard.y }
  expect(alcove.x).toBeLessThan(tutorial.checkpoints[0].x)
  step(s, tutorial, { ...idle, ...alcove, moving: true }, 0.016)
  expect(s.over).toBeNull()
  step(s, tutorial, { ...idle, ...tutorial.spawn, moving: true }, 0.016)
  expect(s.over).toBe('caught')
})

test.each<{ cause: string; input?: Partial<Input>; dry?: number; message: string }>([
  { cause: 'moved', input: { moving: true }, message: "You moved.\nDon't move in the light." },
  { cause: 'off exhibit', input: { x: ex.x + 40 }, message: 'You were seen.\nHide in the dark, or become a statue.' },
  { cause: 'blink', input: { blink: true }, message: 'You blinked.\nBlink only when the light is off.' },
  { cause: 'dry eyes', dry: 100, message: 'Your eyes got tired.\nBlink when you see "!".' },
  { cause: 'head movement', input: { headMoved: true }, message: 'You moved your head.\nKeep your head still.' },
  { cause: 'talk', input: { talkStarted: true }, message: 'You talked.\nKeep your mouth closed.' }
])('caught message for $cause', ({ input, dry, message }) => {
  const s = watching()
  s.sus = 99
  s.dry = dry ?? 0
  step(s, level, { ...idle, ...input }, 0.05)
  expect(s.over).toBe('caught')
  expect(s.reason).toBe(message)
})

test.each(['happy', 'neutral', 'surprise'] as const)(
  'wrong-face caught message for %s',
  (face) => {
    const s = watching()
    s.sus = 99
    const fixture = { ...level, exhibits: [{ ...ex, face }] }
    step(s, fixture, { ...idle, face: null }, 0.05)
    expect(s.over).toBe('caught')
    expect(s.reason).toBe('Wrong face.\nCopy the face on the sign.')
  }
)

test('tutorial room 1 caught message tells the player to hide in the dark', () => {
  for (const moving of [false, true]) {
    const s = newState(tutorial)
    Object.assign(s.guards[0], { phase: 'watch', phaseLeft: 3 })
    step(s, tutorial, { ...idle, ...tutorial.spawn, moving }, 0.016)
    expect(s.over).toBe('caught')
    expect(s.reason).toBe('You were seen.\nHide in the dark.')
  }
})

test('exhibitAt covers standing in front of or on top of a statue plinth, and front of a portrait', () => {
  const statue = tutorial.exhibits[0]
  expect(statue.kind).toBe('statue')
  for (const [dx, dy] of [
    [0, 0], [-14, 0], [14, 0], [-TUNE.reach, 0], [TUNE.reach, 0],
    [0, -TUNE.plinthHeight], [-TUNE.reach, -TUNE.plinthHeight], [TUNE.reach, -TUNE.plinthHeight],
    [0, -TUNE.plinthHeight - 4], [0, 4]
  ]) {
    expect(exhibitAt(tutorial, { x: statue.x + dx, y: statue.y + dy })).toBe(statue)
  }
  for (const [dx, dy] of [
    [-TUNE.reach - 1, 0], [TUNE.reach + 1, 0], [0, -TUNE.plinthHeight - 5], [0, -7], [0, 5]
  ]) {
    expect(exhibitAt(tutorial, { x: statue.x + dx, y: statue.y + dy })).toBeUndefined()
  }

  const portrait = tutorial.exhibits[1]
  expect(portrait.kind).toBe('portrait')
  for (const dx of [0, -TUNE.reach, TUNE.reach]) {
    expect(exhibitAt(tutorial, { x: portrait.x + dx, y: portrait.y })).toBe(portrait)
  }
  for (const [dx, dy] of [[-TUNE.reach - 1, 0], [TUNE.reach + 1, 0], [0, -TUNE.plinthHeight]]) {
    expect(exhibitAt(tutorial, { x: portrait.x + dx, y: portrait.y + dy })).toBeUndefined()
  }
})

test.each([['Tutorial', tutorial], ['Grand Hall', level]] as const)(
  '%s exhibits support a full watch in their guard’s light',
  (_map, fixture) => {
    for (const exhibit of fixture.exhibits) {
      const pos = { x: exhibit.x, y: exhibit.y - (exhibit.kind !== 'portrait' ? TUNE.plinthHeight : 0) }
      const s = newState(fixture, () => 1)
      const cover = guardOver(s, fixture, pos)!
      const label = `${exhibit.kind} at ${pos.x},${pos.y}`
      expect(cover, label).toBeDefined()
      expect(exhibitAt(fixture, pos), label).toBe(exhibit)
      Object.assign(cover.g, { phase: 'warn', phaseLeft: 0 })
      const pose = { ...idle, ...pos, face: exhibit.face ?? null, eyesClosed: exhibit.kind === 'mummy' }
      step(s, fixture, pose, 0.01, () => 1)
      expect(cover.g.phase, label).toBe('watch')
      for (let n = 0; n < 400 && cover.g.phase === 'watch'; n++) step(s, fixture, pose, 0.01, () => 1)
      expect(s.over, label).toBeNull()
      expect(s.peak, label).toBe(0)
      expect(cover.g.phase, label).toBe('away')
    }
  }
)

test('standing still on top of or at the edge of tutorial room 2 statue survives a full watch', () => {
  const statue = tutorial.exhibits[0]
  for (const pos of [
    { x: statue.x, y: statue.y - TUNE.plinthHeight },
    { x: statue.x - 14, y: statue.y }
  ]) {
    const s = newState(tutorial)
    Object.assign(s.guards[1], { phase: 'watch', phaseLeft: 3.2, watchT: 0 })
    for (let t = 0; t < 3.2; t += 0.016) {
      step(s, tutorial, { ...idle, ...pos, face: 'surprise' }, 0.016)
    }
    expect(s.over).toBeNull()
  }
})

test('the same hall seed reproduces exhibits, painting and pick-ups', () => {
  expect(levelFromTiled(map, 1234)).toEqual(levelFromTiled(map, 1234))
})

test('200 Hall seeds guarantee both special exhibits and limit each kind to one per floor', () => {
  for (let seed = 1000; seed < 1200; seed++) {
    const hall = levelFromTiled(map, seed)
    for (const kind of ['mummy', 'armour']) {
      const exhibits = hall.exhibits.filter((exhibit) => exhibit.kind === kind)
      const floors = exhibits.map((exhibit) => {
        const zone = hall.guards.find((guard) => inRect(guard.zone, exhibit))?.zone
        return zone ? zone.y + zone.h : exhibit.y
      })
      expect(exhibits.length, `seed ${seed}: ${kind}`).toBeGreaterThan(0)
      expect(new Set(floors).size, `seed ${seed}: ${kind}`).toBe(floors.length)
    }
  }
})

test('seeded Hall pick-ups stay away from the entrance and never share a light', () => {
  for (let seed = 1000; seed < 1200; seed++) {
    const hall = levelFromTiled(map, seed)
    expect(hall.pickups!.map((pickup) => pickup.kind)).toEqual(['heart', 'speed', 'invisibility'])
    for (const pickup of hall.pickups!) {
      for (const door of [hall.spawn, hall.exit]) {
        expect(Math.hypot(pickup.x - door.x, pickup.y - door.y)).toBeGreaterThanOrEqual(12 * 16)
      }
      if (pickup.y === hall.spawn.y) expect(pickup.x - hall.spawn.x).toBeGreaterThanOrEqual(12 * 16)
    }
    for (const guard of hall.guards) {
      expect(hall.pickups!.filter((pickup) => inRect(guard.zone, pickup)).length).toBeLessThanOrEqual(1)
    }
  }
})

test('different hall seeds change which optional stands appear', () => {
  const positions = (seed: number) => levelFromTiled(map, seed).exhibits.map(({ x, y }) => [x, y])
  expect(positions(1234)).not.toEqual(positions(5678))
  expect(positions(1234)).toHaveLength(level.exhibits.length + 2)
})

test.each([1234, 1200, 9012])('seed %i has one real painting and two disposable fakes', (seed) => {
  const hall = levelFromTiled(map, seed)
  const s = newState(hall, () => 0.5)
  expect(hall.fakes).toHaveLength(2)
  expect(hall.fakes).not.toContainEqual(hall.painting)

  for (const fake of hall.fakes!) {
    expect(step(s, hall, { ...idle, ...fake }, 0.01)).toContain('fake')
    expect(s.loot).toBe(false)
    expect(step(s, hall, { ...idle, ...fake }, 0.01)).not.toContain('fake')
  }
  expect(step(s, hall, { ...idle, ...hall.painting! }, 0.01)).toContain('loot')
  expect(s.loot).toBe(true)
})

test('one heart saves the thief in place and keeps the painting and lantern', () => {
  const s = watching()
  const checkpoint = s.checkpoint
  const position = { ...idle, x: ex.x + 40, moving: true }
  s.hearts = 1
  s.loot = true
  s.sus = 80
  s.dry = 90
  expect(step(s, level, position, 0.01, () => 0.5)).toContain('heartUsed')
  expect(s).toMatchObject({ hearts: 0, catches: 1, loot: true, sus: 0, dry: 0, over: null })
  expect(s.checkpoint).toBe(checkpoint)
  expect(s.guards.every((guard) => guard.phase === 'away')).toBe(true)
  expect(step(s, level, position, 0.01)).toEqual([])
  expect(s.over).toBeNull()
})

test('invisibility skips movement, face validation and other checks under a watching guard', () => {
  const s = watching(10)
  s.invisibility = 4
  const position = { ...idle, x: ex.x + 40, moving: true, blink: true, faceOk: false }
  expect(step(s, level, position, 4)).toEqual([])
  expect(s).toMatchObject({ invisibility: 0, over: null, blinks: 0, sus: 0, dry: 0 })
  step(s, level, { ...position, faceOk: true }, 0.01)
  expect(s.over).toBe('caught')
})

test('a used pick-up stays gone after a lantern reset and returns in a fresh run', () => {
  const hall = levelFromTiled(map, 1234)
  const speed = hall.pickups!.find((pickup) => pickup.kind === 'speed')!
  const position = { ...idle, ...speed }
  const s = newState(hall, () => 0.5)
  expect(step(s, hall, position, 0.01)).toContain('speed')
  expect(s.speed).toBe(6)
  respawn(s, hall)
  expect(s.speed).toBe(0)
  expect(step(s, hall, position, 0.01)).not.toContain('speed')
  expect(step(newState(hall), hall, position, 0.01)).toContain('speed')
})

test.each([false, true])('a match charges for a lost face and catches exposed thieves with away=%s', (away) => {
  const match = levelFromTiled(map, 1234, 0)
  const state = newState(match)
  syncMatchGuards(state, match, 6, [])
  const stand = match.exhibits.find((exhibit) =>
    exhibit.kind === 'statue' && guardOver(state, match, exhibit)?.g.phase === 'watch')!
  const guard = guardOver(state, match, stand)!.g
  guard.watchT = 1
  const input = { ...idle, ...stand, away, faceOk: false }
  expect(step(state, match, input, 0.1)).toContain('lostFace')
  expect(state.sus).toBeCloseTo(1.5)
  step(state, match, { ...input, moving: true }, 0.1)
  expect(state.over).toBe('caught')
})
