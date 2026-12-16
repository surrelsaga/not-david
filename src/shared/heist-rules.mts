import { coinInReach } from './distractions.mts'

// Game rules, no Phaser. Numbers from BUILD_PLAN §6; tune here.
export type Face = 'happy' | 'neutral' | 'surprise'
export type Kind = 'statue' | 'portrait' | 'mummy' | 'armour'
export type Phase = 'away' | 'warn' | 'watch'
export interface Pt { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }
export interface Exhibit extends Pt { kind: Kind; face?: Face } // y = floor the feet stand on
export const GUARD_CHECKS = ['blink', 'head', 'talk', 'face'] as const
export type GuardCheck = typeof GUARD_CHECKS[number]
export interface GuardDef extends Pt { facing: number; zone: Rect; checks?: GuardCheck[]; warning?: number }
export type PickupKind = 'heart' | 'speed' | 'invisibility' | 'coin'
export interface Pickup extends Pt { kind: PickupKind }
export interface Level {
  spawn: Pt; exit: Pt; painting?: Pt; checkpoints: Pt[]; exhibits: Exhibit[]; guards: GuardDef[]; shadows: Rect[]
  seed?: number; fakes?: Pt[]; pickups?: Pickup[]; entrances?: Pt[]
}

export const PICKUP_TIME = { speed: 6, invisibility: 4 }
export const SPEED_MULTIPLIER = 1.6

export function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let value = Math.imul(seed ^ (seed >>> 15), seed | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(items: T[], rnd: () => number): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    const item = result[i]
    result[i] = result[j]
    result[j] = item
  }
  return result
}

export const TUNE = {
  away: [2.2, 4.2], warn: 1, watch: [2, 3.8], doubleTake: 2, grace: 0.3,
  blink: 14, head: 20, armourHead: 45, eyesOpenPerSec: 40, talk: 38, wrongFacePerSec: 32, lostFacePerSec: 15,
  drainPerSec: 6, dryPerSec: 26, dryRecoverPerSec: 30,
  doubleTakeAt: 50, exprThreshold: 50, reach: 18, plinthHeight: 14, exitReach: 10
}

export const LESSON_AWAY = 3.2
const MATCH_RECOVERY_SECONDS = 2
export const MOVED_IN_LIGHT = "You moved.\nDon't move in the light."

export interface Input extends Pt { // player feet position
  moving: boolean // walking, jumping, falling or climbing
  blink: boolean // a blink happened since last step
  eyesClosed: boolean
  headMoved: boolean // head crossed the threshold since last step
  talkStarted: boolean
  face: Face | null // strongest expression, if above threshold
  canEscape?: boolean
  away?: boolean
  cameraStarting?: boolean
  reconnecting?: boolean // the face service or camera is restarting; not the player's fault, so no lost-face suspicion
  faceOk: boolean // a face is detected, even if the camera reports a warning
}

export type Event = 'blink' | 'head' | 'talk' | 'wrongFace' | 'lostFace' | 'eyesOpen' | 'autoBlink' | 'doubleTake' | 'loot' | 'phew' | 'checkpoint' | 'fake' | 'heartUsed' | PickupKind

const rand = ([a, b]: number[], rnd: () => number): number => a + (b - a) * rnd()
export interface Guard { phase: Phase; phaseLeft: number; watchT: number; doubled: boolean; watchStart?: number }
const newGuard = (rnd: () => number): Guard => ({
  phase: 'away', phaseLeft: rand(TUNE.away, rnd) + rnd() * 2, watchT: 0, doubled: false
})

export const newState = (level: Level, rnd = Math.random) => ({
  guards: level.guards.map(() => newGuard(rnd)),
  seed: level.seed, openedFakes: new Set<Pt>(), usedPickups: new Set<Pickup>(),
  hearts: 0, speed: 0, invisibility: 0, coins: 0,
  loot: false, sus: 0, dry: 0, peak: 0, blinks: 0, catches: 0, time: 0,
  checkpoint: { ...level.spawn, loot: false },
  over: null as null | 'caught' | 'escaped', reason: ''
})
export type State = ReturnType<typeof newState>

// Keep the usual one-second lead for on-time alarms and defer stalled deliveries.
export const matchAlarmReadyAt = (caughtAt: number, receivedAt: number): number =>
  Math.max(caughtAt + 1, receivedAt)

/** All times are seconds since the match start. Each alarm extends the first watch that starts after it is ready. */
export function matchGuard(seed: number, index: number, time: number, alarms: readonly number[], warning = TUNE.warn): Guard {
  const rnd = seededRandom(seed ^ Math.imul(index + 1, 0x9e3779b9))
  let end = 0, alarm = 0
  let away = rand(TUNE.away, rnd) + rnd() * 2
  for (;;) {
    end += away
    if (time < end) return { phase: 'away', phaseLeft: end - time, watchT: 0, doubled: false }
    end += warning
    if (time < end) return { phase: 'warn', phaseLeft: end - time, watchT: 0, doubled: false }
    const start = end
    end += rand(TUNE.watch, rnd)
    while (alarm < alarms.length && alarms[alarm] < start) {
      end += TUNE.doubleTake
      alarm++
    }
    if (time < end) return { phase: 'watch', phaseLeft: end - time, watchT: time - start, watchStart: start, doubled: false }
    away = rand(TUNE.away, rnd)
  }
}

export function syncMatchGuards(s: State, level: Level, time: number, alarms: readonly number[]): void {
  s.guards.forEach((previous, i) => {
    const guard = matchGuard(level.seed!, i, time, alarms, level.guards[i].warning)
    guard.doubled = guard.phase === 'watch' && previous.phase === 'watch' &&
      guard.watchStart === previous.watchStart && previous.doubled
    s.guards[i] = guard
  })
}

export const inRect = (r: Rect, p: Pt): boolean => p.x >= r.x && p.x < r.x + r.w && p.y > r.y && p.y <= r.y + r.h
const near = (a: Pt, b: Pt, dx: number, dy: number): boolean => Math.abs(a.x - b.x) <= dx && Math.abs(a.y - b.y) <= dy

export const paintingInReach = (painting: Pt, feet: Pt): boolean => near(painting, feet, 16, 48)
export const checkpointInReach = (checkpoint: Pt, feet: Pt): boolean => near(checkpoint, feet, 12, 8)
export const exitInReach = (exit: Pt, feet: Pt): boolean => near(exit, feet, TUNE.exitReach, 8)

export const exhibitAt = (level: Level, p: Pt): Exhibit | undefined =>
  level.exhibits.find((e) => near(e, p, TUNE.reach, 4)
    || (e.kind !== 'portrait' && near({ x: e.x, y: e.y - TUNE.plinthHeight }, p, TUNE.reach, 4)))

/** The guard whose light covers `p`, preferring one that's watching, then warning. Shadows (ladder shafts) are never lit. */
export function guardOver(s: State, level: Level, p: Pt, includeShadows = false): { def: GuardDef; g: Guard } | undefined {
  if (!includeShadows && level.shadows.some((r) => inRect(r, p))) return undefined
  const here = level.guards.map((def, i) => ({ def, g: s.guards[i] })).filter(({ def }) => inRect(def.zone, p))
  const rank = { watch: 0, warn: 1, away: 2 }
  return here.sort((a, b) => rank[a.g.phase] - rank[b.g.phase])[0]
}

export function topFace(expr: Record<Face, number>): Face | null {
  const [face, score] = (Object.entries(expr) as [Face, number][]).sort((a, b) => b[1] - a[1])[0]
  return score >= TUNE.exprThreshold ? face : null
}

function tickGuard(g: Guard, dt: number, rnd: () => number, warning = TUNE.warn): void {
  g.phaseLeft -= dt
  if (g.phase === 'watch') g.watchT += dt
  if (g.phaseLeft > 0) return
  if (g.phase === 'away') { g.phase = 'warn'; g.phaseLeft = warning }
  else if (g.phase === 'warn') { g.phase = 'watch'; g.phaseLeft = rand(TUNE.watch, rnd); g.watchT = 0; g.doubled = false }
  else { g.phase = 'away'; g.phaseLeft = rand(TUNE.away, rnd) }
}

/** Advance one tick. Mutates `s`, returns what happened (for HUD labels). */
export function step(s: State, level: Level, inp: Input, dt: number, rnd = Math.random, tutorialFromX?: number): Event[] {
  const ev: Event[] = []
  if (s.over || (inp.away && !level.entrances)) return ev
  if (level.entrances) s.invisibility = Math.max(0, s.invisibility - dt)
  const watcher = s.invisibility > 0 ? undefined : guardOver(s, level, inp)
  const lit = watcher?.g.phase === 'watch' ? watcher : undefined
  s.time += dt
  s.speed = Math.max(0, s.speed - dt)
  if (!level.entrances) s.invisibility = Math.max(0, s.invisibility - dt)
  const wasWatching = s.guards.map((g) => g.phase === 'watch')
  if (!level.entrances) s.guards.forEach((g, i) => tickGuard(g, dt, rnd, level.guards[i].warning))

  if (inp.blink) s.dry = 0
  if (s.sus >= 85 && s.guards.some((g, i) => wasWatching[i] && g.phase === 'away')) ev.push('phew')

  if (level.painting && !s.loot && paintingInReach(level.painting, inp)) { s.loot = true; ev.push('loot') }
  if (inp.canEscape !== false && (!level.painting || s.loot) && exitInReach(level.exit, inp)) { s.over = 'escaped'; return ev }
  if (tutorialFromX !== undefined && s.guards[0]?.phaseLeft === Infinity
    && (!level.checkpoints[0] || inp.x < level.checkpoints[0].x)
    && (inp.moving || inp.x !== tutorialFromX)) {
    s.guards[0].phaseLeft = LESSON_AWAY
  }
  for (const [i, c] of level.checkpoints.entries()) {
    if (tutorialFromX !== undefined) {
      // Tutorial rooms are ordered left to right and their checkpoints sit on the divider columns.
      if (tutorialFromX < c.x && inp.x >= c.x) {
        s.checkpoint = { ...c, loot: s.loot }
        // Room 1 arms on first movement. Each divider arms the next room.
        const guard = s.guards[i + 1]
        if (guard?.phaseLeft === Infinity) guard.phaseLeft = LESSON_AWAY
      }
    } else if (checkpointInReach(c, inp) && (c.x !== s.checkpoint.x || c.y !== s.checkpoint.y || s.loot !== s.checkpoint.loot)) {
      s.checkpoint = { ...c, loot: s.loot }
      if (level.painting) ev.push('checkpoint')
    }
  }

  if (lit) {
    const ex = exhibitAt(level, inp), g = lit.g
    const checks = lit.def.checks ?? GUARD_CHECKS
    if (inp.moving || !ex) {
      const why = ex ? MOVED_IN_LIGHT
        : checks.length === 0 ? 'You were seen.\nHide in the dark.'
        : 'You were seen.\nHide in the dark, or become a statue.'
      caught(s, level, inp, why, ev, rnd)
      return ev
    }
    const bump = (n: number, why: string, e: Event): void => { s.sus = Math.min(100, s.sus + n); s.reason = why; ev.push(e) }
    const litTime = level.entrances ? Math.min(dt, g.watchT) : dt
    const afterGrace = level.entrances ? Math.min(dt, Math.max(0, g.watchT - TUNE.grace)) : dt
    if (!inp.faceOk) {
      const lostTime = Math.min(dt, Math.max(0, g.watchT - TUNE.grace))
      if (lostTime > 0 && !inp.reconnecting && (level.entrances || !inp.cameraStarting)) bump(TUNE.lostFacePerSec * lostTime, 'Your face left the camera.\nStay in frame.', 'lostFace')
    } else {
      const mummy = ex.kind === 'mummy', armour = ex.kind === 'armour'
      const checksBlink = !mummy && !armour && checks.includes('blink')
      if (checksBlink && inp.blink) { s.blinks++; bump(TUNE.blink, 'You blinked.\nBlink only when the light is off.', 'blink') }
      if (inp.headMoved && (armour || checks.includes('head'))) {
        bump(armour ? TUNE.armourHead : TUNE.head,
          armour ? 'Your armour rattled.\nKeep your head still.' : 'You moved your head.\nKeep your head still.', 'head')
      }
      if (checks.includes('talk') && inp.talkStarted) bump(TUNE.talk, 'You talked.\nKeep your mouth closed.', 'talk')
      if (mummy && g.watchT > TUNE.grace && !inp.eyesClosed) {
        bump(TUNE.eyesOpenPerSec * afterGrace, 'You opened your eyes.\nMummies keep their eyes shut.', 'eyesOpen')
      }
      if (!mummy && !armour && checks.includes('face') && g.watchT > TUNE.grace && inp.face !== ex.face) {
        bump(TUNE.wrongFacePerSec * afterGrace, 'Wrong face.\nCopy the face on the sign.', 'wrongFace')
      }
      if (checksBlink) {
        s.dry += TUNE.dryPerSec * litTime
        if (s.dry >= 100) { s.dry = 0; s.blinks++; bump(TUNE.blink, 'Your eyes got tired.\nBlink when you see "!".', 'autoBlink') }
      } else if (!mummy || inp.eyesClosed) {
        s.dry = Math.max(0, s.dry - TUNE.dryRecoverPerSec * dt)
      }
    }
    if (!g.doubled && s.sus >= TUNE.doubleTakeAt) {
      g.doubled = true
      if (!level.entrances) g.phaseLeft += TUNE.doubleTake
      ev.push('doubleTake')
    }
    if (s.sus >= 100) {
      caught(s, level, inp, s.reason, ev, rnd)
      return ev
    }
  } else {
    s.dry = Math.max(0, s.dry - TUNE.dryRecoverPerSec * dt)
    if (!watcher || watcher.g.phase === 'away') s.sus = Math.max(0, s.sus - TUNE.drainPerSec * dt)
  }
  s.peak = Math.max(s.peak, s.sus)

  for (const fake of level.fakes ?? []) {
    if (!s.openedFakes.has(fake) && paintingInReach(fake, inp)) {
      s.openedFakes.add(fake)
      ev.push('fake')
    }
  }
  for (const pickup of level.pickups ?? []) {
    if (s.usedPickups.has(pickup) || !coinInReach(pickup, inp)) continue
    if (pickup.kind === 'heart') {
      if (s.hearts >= 1) continue
      s.hearts++
    } else if (pickup.kind === 'coin') {
      s.coins++
    } else {
      s[pickup.kind] = PICKUP_TIME[pickup.kind]
    }
    s.usedPickups.add(pickup)
    ev.push(pickup.kind)
  }
  return ev
}

function resetGuards(s: State, level: Level, rnd: () => number): void {
  if (!level.entrances) s.guards = level.guards.map(() => newGuard(rnd))
  Object.assign(s, { sus: 0, dry: 0, over: null, reason: '' })
}

function matchRecovery(s: State, level: Level, at: Pt): number {
  if (!level.entrances) return 0
  const guard = guardOver(s, level, at)?.g
  return Math.max(MATCH_RECOVERY_SECONDS, guard?.phase === 'watch' ? guard.phaseLeft : 0)
}

function caught(s: State, level: Level, at: Pt, why: string, ev: Event[], rnd: () => number): void {
  s.catches++
  s.peak = Math.max(s.peak, s.sus)
  s.reason = why
  if (s.hearts > 0) {
    s.hearts--
    resetGuards(s, level, rnd)
    s.reason = why
    if (level.entrances) s.invisibility = matchRecovery(s, level, at)
    ev.push('heartUsed')
  } else {
    s.over = 'caught'
  }
}

/** Back to the last checkpoint after being caught: fresh guards, calm meters. */
export function respawn(s: State, level: Level, rnd = Math.random, tutorial = false): Pt {
  resetGuards(s, level, rnd)
  if (!tutorial) s.checkpoint.loot = false
  s.loot = s.checkpoint.loot
  s.speed = 0
  s.invisibility = matchRecovery(s, level, s.checkpoint)
  if (tutorial) {
    // Refill the current lesson's supplies so an expired boost can be practised again.
    for (const pickup of level.pickups ?? []) {
      if (pickup.x >= s.checkpoint.x) s.usedPickups.delete(pickup)
    }
    s.hearts = 0
  }
  return s.checkpoint
}

/** Read a Level from the Tiled JSON written by tools/build-map.mjs (or edited in Tiled). */
function readMap(map: TiledMap) {
  const objs = map.layers.find((l) => l.name === 'objects')!.objects!
  const prop = (o: TiledObject, k: string) => o.properties?.find((p) => p.name === k)?.value as never
  const pt = (o: TiledObject): Pt => ({ x: o.x, y: o.y })
  const one = (t: string) => pt(objs.find((o) => o.type === t)!)
  const spots = objs.filter((o) => o.type === 'painting').map(pt)
  const level: Level = {
    spawn: one('spawn'), exit: one('exit'), painting: spots[0],
    fakes: objs.filter((o) => o.type === 'fake').map(pt),
    pickups: objs.filter((o) => o.type === 'pickup').map((o) => ({ ...pt(o), kind: prop(o, 'kind') })),
    checkpoints: objs.filter((o) => o.type === 'checkpoint').map(pt),
    shadows: objs.filter((o) => o.type === 'shadow').map((o) => ({ x: o.x, y: o.y, w: o.width!, h: o.height! })),
    exhibits: objs.filter((o) => o.type === 'exhibit').map((o) => ({ ...pt(o), kind: prop(o, 'kind'), face: prop(o, 'face') })),
    guards: objs.filter((o) => o.type === 'guard').map((o) => {
      const checks = o.properties?.find((p) => p.name === 'checks')?.value
      return {
        ...pt(o), facing: prop(o, 'facing'), warning: prop(o, 'warning'), zone: { x: prop(o, 'zx'), y: prop(o, 'zy'), w: prop(o, 'zw'), h: prop(o, 'zh') },
        checks: typeof checks === 'string' ? GUARD_CHECKS.filter((check) => checks.split(',').includes(check)) : undefined
      }
    })
  }
  const entrances = objs.filter((o) => o.type === 'entrance').map(pt)
  const optional = objs.filter((o) => o.type === 'exhibitSlot').map(pt)
  const slots: Pickup[] = objs.filter((o) => o.type === 'pickupSlot').map((o) => ({ ...pt(o), kind: prop(o, 'kind') }))
  const layout = objs.find((o) => o.type === 'spawn')?.properties?.find((p) => p.name === 'layout')?.value
  return { level, spots, entrances, optional, slots, layout }
}

interface TiledObject { type: string; x: number; y: number; width?: number; height?: number; properties?: { name: string; value: unknown }[] }
interface TiledMap { layers: { name: string; objects?: TiledObject[] }[] }

const TILE = 16
// Grand Hall's intended walk runs right to the first ladder, left to the second,
// then right across the top floor and up the staircase. Shelf coins are accessible
// from this walk. The floor underneath the balcony is outside it.
const hallWalks = [
  { left: 24, right: 936, feet: 608, rise: 32, direction: 1 },
  { left: 88, right: 936, feet: 416, rise: 64, direction: -1 },
  { left: 88, right: 552, feet: 208, rise: 0, direction: 1 },
  { left: 552, right: 648, feet: 176, rise: 0, direction: 1 },
  { left: 648, right: 744, feet: 144, rise: 0, direction: 1 },
  { left: 744, right: 936, feet: 112, rise: 0, direction: 1 }
]
// Both approaches meet at column 26. The east entrance pair walks west
// on the middle floor while the west pair descends from the top.
const chamber = { left: 88, right: 984, feet: 608, rise: 48, direction: 1 }
const gallery = { left: 88, right: 424, feet: 416, rise: 32, direction: -1 }
// Floors are numbered from zero at the bottom.
const layouts = {
  'grand-hall': {
    routes: [hallWalks], real: 2, fakes: [2, 1], statueFloors: [0, 1, 2],
    minMummies: 1, minArmour: 1, forbidArmour: false,
    floors: { heart: 1, speed: 0, invisibility: 2 }, minCoins: 10
  },
  'egyptian-wing': {
    routes: [
      [{ left: 40, right: 424, feet: 208, rise: 0, direction: 1 }, gallery, chamber],
      [{ ...gallery, right: 984 }, chamber]
    ],
    real: 0, fakes: [2, 1], statueFloors: [0, 1, 2],
    minMummies: 3, minArmour: 0, forbidArmour: true,
    floors: { heart: 1, speed: 2, invisibility: 0 }, minCoins: 10
  }
}

const exhibitFloor = ({ y }: Pt): number => y > 500 ? 0 : y > 300 ? 1 : 2

function prepareRoute(walks: typeof hallWalks, level: Level, doors: Pt[]) {
  function position(point: Pt): number {
    let distance = 0
    for (const [i, walk] of walks.entries()) {
      if (point.x >= walk.left && point.x <= walk.right && point.y <= walk.feet && point.y >= walk.feet - walk.rise) {
        return distance + (walk.direction === 1 ? point.x - walk.left : walk.right - point.x)
      }
      distance += walk.right - walk.left + Math.abs(walk.feet - (walks[i + 1]?.feet ?? walk.feet))
    }
    return Infinity
  }
  const ladderSpans = level.shadows.flatMap(({ x, y, w, h }) => {
    const stops = walks.flatMap(({ feet }) =>
      feet > y && feet <= y + h ? [position({ x: x + w / 2, y: feet })] : []
    ).filter(Number.isFinite).sort((a, b) => a - b)
    return stops.length === 2 ? [{ start: stops[0], end: stops[1] }] : []
  })
  return { position, ladderSpans, firstDoor: Math.min(...doors.map(position)) }
}

function prepareLayout(data: ReturnType<typeof readMap>, rules: typeof layouts[keyof typeof layouts]) {
  const { level, entrances, slots, spots } = data
  const coins = slots.filter(({ kind }) => kind === 'coin')
  const pickups = (['heart', 'speed', 'invisibility'] as const).map((kind) =>
    slots.filter((slot) => slot.kind === kind)
  )
  const doors = [...entrances, level.spawn, level.exit]
  const routes = rules.routes.map((walks) => prepareRoute(walks, level, doors))
  // Solo follows the first route. All approaches count for match fairness and cover.
  const position = routes[0].position
  const byRoute = (a: Pt, b: Pt): number => position(a) - position(b)
  const candidates = spots.filter((spot) => exhibitFloor(spot) === rules.real
    && Number.isFinite(position(spot)) && level.fakes!.every((fake) => byRoute(fake, spot) < 0))
  return { ...data, rules, routes, position, byRoute, candidates, coins, pickups, doors }
}
type Layout = ReturnType<typeof prepareLayout>
const cache = new WeakMap<TiledMap, Layout>()

function generateLayout(layout: Layout, seed: number): Level {
  const { level, candidates, optional, byRoute } = layout
  const rnd = seededRandom(seed)
  const painting = candidates[Math.floor(rnd() * candidates.length)]
  const exhibits: Exhibit[] = level.exhibits.map((exhibit) => ({ ...exhibit }))
  for (const point of shuffled(optional, rnd).slice(0, Math.ceil(optional.length / 2))) {
    exhibits.push({ ...point, kind: 'statue' })
  }

  const firstMummy = exhibits.filter(({ kind }) => kind === 'mummy').sort(byRoute)[0]
  if (layout.rules.minArmour && firstMummy && painting) {
    const regular = exhibits.filter(({ kind }) => kind === 'statue')
    const eligible = shuffled(regular.filter((exhibit) =>
      byRoute(firstMummy, exhibit) < 0 && byRoute(exhibit, painting) < 0 &&
      regular.some((other) => other !== exhibit && exhibitFloor(other) === exhibitFloor(exhibit))
    ), rnd)
    const firstArmour = eligible[0]
    if (firstArmour) {
      firstArmour.kind = 'armour'
      const secondArmour = eligible.find((exhibit) => exhibitFloor(exhibit) !== exhibitFloor(firstArmour))
      if (secondArmour && rnd() < 0.45) secondArmour.kind = 'armour'
    }
  }

  const faces = shuffled(exhibits.filter(({ kind }) => kind === 'statue' || kind === 'portrait'), rnd)
  for (const [i, exhibit] of faces.entries()) {
    exhibit.face = i === 0 ? 'happy' : i === 1 ? 'surprise' : rnd() < 0.5 ? 'happy' : 'surprise'
  }
  for (const exhibit of exhibits) {
    if (exhibit.kind === 'mummy' || exhibit.kind === 'armour') delete exhibit.face
  }
  if (faces.length > 2 && rnd() < 0.5) faces[2].face = 'neutral'

  const pickups: Pickup[] = []
  const occupied = new Set<GuardDef>()
  for (const options of layout.pickups) {
    for (const slot of shuffled(options, rnd)) {
      const zones = level.guards.filter((guard) => inRect(guard.zone, slot))
      if (zones.some((zone) => occupied.has(zone))) continue
      pickups.push(slot)
      zones.forEach((zone) => occupied.add(zone))
      break
    }
  }
  return { ...level, painting, exhibits, pickups }
}

export const HALL_LAYOUT_RULES = ['paintings', 'entry', 'cover', 'specials', 'faces', 'multiplayer', 'pickups'] as const

type LayoutRule = typeof HALL_LAYOUT_RULES[number]

function hasCover({ ladderSpans, firstDoor, position }: ReturnType<typeof prepareRoute>, exhibits: Exhibit[], end: number): boolean {
  const stops = [...ladderSpans.flatMap(({ start, end }) => [start, end]), ...exhibits.map(position), end]
    .filter((distance) => distance <= end && Number.isFinite(distance)).sort((a, b) => a - b)
  let previous = firstDoor
  for (const stop of stops) {
    // Walking segments include jumps across pits. On the approach from a door
    // and at the objective, the exhibit's reachable edge bounds the open stretch.
    const ladder = ladderSpans.some(({ start, end }) => start === previous && end === stop)
    const reach = previous === firstDoor || stop === end ? TUNE.reach : 0
    if (!ladder && stop - previous - reach > 15 * TILE) return false
    previous = stop
  }

  return true
}

function layoutFailures(layout: Layout, level: Level): LayoutRule[] {
  const { painting, fakes, exhibits, pickups } = level
  const { rules, position: routePosition } = layout
  const end = painting ? routePosition(painting) : Infinity
  const failed: LayoutRule[] = []
  if (!painting || exhibitFloor(painting) !== rules.real || !Number.isFinite(end) || fakes?.length !== 2
    || !fakes.every((fake) => routePosition(fake) < end)
    || !rules.fakes.every((floor) => fakes.some((fake) => exhibitFloor(fake) === floor))) failed.push('paintings')
  if (exhibits.some((exhibit) => exhibit.kind !== 'portrait' && tooClose(exhibit))
    || pickups?.some(tooClose) || layout.coins.some(tooClose)) failed.push('entry')

  function tooClose(point: Pt): boolean {
    return layout.doors.some((door) => (point.x - door.x) ** 2 + (point.y - door.y) ** 2 < (12 * TILE) ** 2)
  }

  if (painting && !layout.routes.every((route) => hasCover(route, exhibits, route.position(painting)))) failed.push('cover')

  let statueFloors = 0, mummies = 0, armours = 0, happy = 0, surprise = 0, neutral = 0
  let firstMummy = Infinity, firstArmour = Infinity, specialOffRoute = false
  for (const exhibit of exhibits) {
    if (exhibit.kind === 'statue') statueFloors |= 1 << exhibitFloor(exhibit)
    if (exhibit.kind === 'mummy' || exhibit.kind === 'armour') {
      const at = routePosition(exhibit)
      if (at >= end) specialOffRoute = true
      if (exhibit.kind === 'mummy') { mummies++; firstMummy = Math.min(firstMummy, at) }
      else { armours++; firstArmour = Math.min(firstArmour, at) }
    }
    if (exhibit.face === 'happy') happy++
    if (exhibit.face === 'surprise') surprise++
    if (exhibit.face === 'neutral') neutral++
  }
  if (rules.statueFloors.some((floor) => !(statueFloors & (1 << floor)))
    || mummies < rules.minMummies || armours < rules.minArmour
    || (rules.forbidArmour && armours > 0) || specialOffRoute || firstArmour <= firstMummy) failed.push('specials')
  if (!happy || !surprise || neutral > 1) failed.push('faces')

  const distances = layout.entrances.map((entry) => {
    const route = layout.routes.find(({ position }) => Number.isFinite(position(entry)))
    return painting && route ? route.position(painting) - route.position(entry) : Infinity
  })
  const shortOnCoins = layout.routes.some(({ position }) =>
    painting && layout.coins.filter((coin) => position(coin) < position(painting)).length < rules.minCoins)
  if (distances.length !== 4 || distances.some((d) => !Number.isFinite(d) || d <= 0)
    || Math.max(...distances) - Math.min(...distances) > Math.min(...distances) * 0.05
    || shortOnCoins) failed.push('multiplayer')
  if (pickups?.length !== 3 || pickups.some((pickup) => routePosition(pickup) >= end
    || pickup.kind === 'coin' || exhibitFloor(pickup) !== rules.floors[pickup.kind])) failed.push('pickups')

  return failed
}

/** Read a Level from the Tiled JSON written by tools/build-map.mjs (or edited in Tiled). */
export function levelFromTiled(
  map: TiledMap, seed?: number, playerIndex?: number,
  onAttempt?: (k: number, failedRules: readonly LayoutRule[]) => void
): Level {
  if (seed === undefined) return readMap(map).level
  let layout = cache.get(map)
  if (!layout) {
    const data = readMap(map)
    if (data.layout !== 'grand-hall' && data.layout !== 'egyptian-wing') return { ...data.level, seed }
    layout = prepareLayout(data, layouts[data.layout])
    cache.set(map, layout)
  }

  for (let k = 0; k <= 31; k++) {
    const level = generateLayout(layout, seed + k * 100003)
    const failures = layoutFailures(layout, level)
    onAttempt?.(k, failures)
    if (failures.length) continue
    if (playerIndex !== undefined) {
      const entry = layout.entrances[playerIndex]
      return { ...level, seed, spawn: entry, exit: entry, entrances: layout.entrances,
        pickups: level.pickups!.filter(({ kind }) => kind === 'heart').concat(layout.coins) }
    }
    return { ...level, seed }
  }
  throw new Error(`${layout.layout} could not generate a valid layout for seed ${seed}`)
}
