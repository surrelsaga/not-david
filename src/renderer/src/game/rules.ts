// Game rules, no Phaser. Numbers from BUILD_PLAN §6; tune here.
export type Face = 'happy' | 'neutral' | 'surprise'
export type Kind = 'statue' | 'portrait'
export type Phase = 'away' | 'warn' | 'watch'
export interface Exhibit { x: number; kind: Kind; face: Face; name: string }

export const TUNE = {
  speed: 80, // px/s
  away: [2.2, 4.2], warn: 1, watch: [2, 3.8], doubleTake: 2, grace: 0.3,
  blink: 14, head: 20, talk: 38, wrongFacePerSec: 32,
  drainPerSec: 6, dryPerSec: 26, dryRecoverPerSec: 30,
  doubleTakeAt: 50, exprThreshold: 50, reach: 10
}

// Grand Hall, BUILD_PLAN §7. At most one neutral exhibit per map.
export const MAP = {
  width: 1400, exitX: 32, paintingX: 1200, guardX: 1330,
  exhibits: [
    { x: 220, kind: 'statue', face: 'happy', name: 'Laughing Cherub' },
    { x: 420, kind: 'portrait', face: 'neutral', name: 'The Duke' },
    { x: 620, kind: 'statue', face: 'surprise', name: 'The Scream' },
    { x: 820, kind: 'portrait', face: 'happy', name: 'Smiling Lady' },
    { x: 1020, kind: 'statue', face: 'surprise', name: 'Howling Bust' }
  ] as Exhibit[]
}

export const FACE_WORD: Record<Face, string> = { happy: 'smile', neutral: 'blank face', surprise: 'scream' }

export interface Input {
  dir: number // -1, 0, 1
  blink: boolean // a blink happened since last step
  headMoved: boolean // head crossed the threshold since last step
  talkStarted: boolean
  face: Face | null // strongest expression, if above threshold
  faceOk: boolean // validationCode === 0
}

export type Event = 'blink' | 'head' | 'talk' | 'wrongFace' | 'autoBlink' | 'doubleTake' | 'loot' | 'phew'

export const newState = () => ({
  px: 70, loot: false,
  phase: 'away' as Phase, phaseLeft: 2.5, watchT: 0, doubled: false,
  sus: 0, dry: 0, peak: 0, blinks: 0, time: 0, paused: false,
  over: null as null | 'caught' | 'escaped', reason: ''
})
export type State = ReturnType<typeof newState>

const rand = ([a, b]: number[], rnd: () => number): number => a + (b - a) * rnd()

export const exhibitAt = (px: number): Exhibit | undefined =>
  MAP.exhibits.find((e) => Math.abs(e.x - px) <= TUNE.reach)

export function topFace(expr: Record<Face, number>): Face | null {
  const [face, score] = (Object.entries(expr) as [Face, number][]).sort((a, b) => b[1] - a[1])[0]
  return score >= TUNE.exprThreshold ? face : null
}

/** Advance one tick. Mutates `s`, returns what happened (for HUD labels). */
export function step(s: State, inp: Input, dt: number, rnd = Math.random): Event[] {
  const ev: Event[] = []
  if (s.over) return ev
  // Fairness: losing the face during a watch pauses everything and never counts against you.
  s.paused = s.phase === 'watch' && !inp.faceOk
  if (s.paused) return ev

  s.time += dt
  if (inp.blink) s.dry = 0
  s.px = Math.min(MAP.width - 80, Math.max(20, s.px + inp.dir * TUNE.speed * dt))
  if (!s.loot && s.px >= MAP.paintingX - TUNE.reach) { s.loot = true; ev.push('loot') }
  if (s.loot && s.px <= MAP.exitX + TUNE.reach) { s.over = 'escaped'; return ev }

  s.phaseLeft -= dt
  if (s.phase === 'away' && s.phaseLeft <= 0) { s.phase = 'warn'; s.phaseLeft = TUNE.warn }
  else if (s.phase === 'warn' && s.phaseLeft <= 0) {
    s.phase = 'watch'; s.phaseLeft = rand(TUNE.watch, rnd); s.watchT = 0; s.doubled = false
  } else if (s.phase === 'watch' && s.phaseLeft <= 0) {
    s.phase = 'away'; s.phaseLeft = rand(TUNE.away, rnd)
    if (s.sus >= 85) ev.push('phew')
  }

  if (s.phase === 'watch') {
    s.watchT += dt
    const ex = exhibitAt(s.px)
    if (inp.dir !== 0 || !ex) return caught(s, ex ? 'You moved in the light' : 'Caught in the open, off any exhibit'), ev
    const bump = (n: number, why: string, e: Event): void => { s.sus = Math.min(100, s.sus + n); s.reason = why; ev.push(e) }
    if (inp.blink) { s.blinks++; bump(TUNE.blink, 'You blinked', 'blink') }
    if (inp.headMoved) bump(TUNE.head, 'You moved your head', 'head')
    if (inp.talkStarted) bump(TUNE.talk, 'You talked', 'talk')
    if (s.watchT > TUNE.grace && inp.face !== ex.face) {
      bump(TUNE.wrongFacePerSec * dt, `Wrong face: ${ex.name} needs a ${FACE_WORD[ex.face]}`, 'wrongFace')
    }
    s.dry += TUNE.dryPerSec * dt
    if (s.dry >= 100) { s.dry = 0; s.blinks++; bump(TUNE.blink, 'Your eyes gave in and blinked', 'autoBlink') }
    if (!s.doubled && s.sus >= TUNE.doubleTakeAt) { s.doubled = true; s.phaseLeft += TUNE.doubleTake; ev.push('doubleTake') }
    if (s.sus >= 100) caught(s, s.reason)
  } else {
    s.dry = Math.max(0, s.dry - TUNE.dryRecoverPerSec * dt)
    if (s.phase === 'away') s.sus = Math.max(0, s.sus - TUNE.drainPerSec * dt)
  }
  s.peak = Math.max(s.peak, s.sus)
  return ev
}

function caught(s: State, why: string): void { s.over = 'caught'; s.reason = why }
