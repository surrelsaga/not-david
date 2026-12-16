// Dev only: a bot that plays the Grand Hall through the real physics and rules, so the agent can
// playtest. Start with HASH=autoplay npm run dev; results print as [bot] lines in the terminal.
// ponytail: the route is hand-written for maps/grand-hall.txt; edit it when the map changes.
import { exhibitAt, guardOver, type Level, type Pt, type State } from '../game/rules'
import { egyptRoute } from './autoplay-egypt'
import { sim } from '../signals/sim'

export interface Controls { dir: number; up: boolean; down: boolean; jump: boolean; respawn: boolean }
export interface View { feet: Pt; grounded: boolean; s: State; level: Level; caughtPanel: boolean; now: number }

export type Step =
  | { go: number; jumps?: number[] } // walk to x; jump when passing each x (sign = direction)
  | { climb: -1 | 1; until: number } // up (-1) or down (1) until the feet reach y
  | { wait: true; for?: Pt; also?: Pt; minAway?: number } // wait for the guard over `for` (default: here) to turn away; `also` must be away too

const F1 = 608, F2 = 416, F3 = 208
// Jump x with a sign: +x jumps while moving right past x, -x while moving left past x.
const LOWER_OUT: Step[] = [
  { go: 280 }, { wait: true },
  { go: 408, jumps: [306] }, { wait: true },
  { go: 520 }, { wait: true },
  { go: 632, jumps: [560] }, { wait: true },
  { go: 744 }, { wait: true },
  { go: 872 }, { wait: true },
]
const MIDDLE_OUT: Step[] = [
  { go: 936 }, { climb: -1, until: F2 - 12 }, { wait: true, for: { x: 888, y: F2 } }, { go: 888 }, { wait: true },
  { go: 728, jumps: [-794] }, { wait: true },
  { go: 632, jumps: [-686] }, { wait: true }
]
const TOP_APPROACH: Step[] = [
  { go: 520 }, { wait: true, for: { x: 424, y: F2 } },
  { go: 424 }, { wait: true },
  { go: 184, jumps: [-400, -350] }, { wait: true },
  { go: 88 }, { climb: -1, until: F3 - 12 }, { wait: true, for: { x: 152, y: F3 } }, { go: 152 }, { wait: true },
  // floor 3, outbound
  { go: 264, jumps: [182] }, { wait: true },
  { go: 440, jumps: [276, 360] }, { wait: true },
]
const STEPS_OUT: Step[] = [
  { go: 504 }, { wait: true, for: { x: 680, y: 144 } },
  { go: 584, jumps: [548] }, { wait: true },
  { go: 680, jumps: [612] }, { wait: true },
]
const STEPS_BACK: Step[] = [
  { go: 504, jumps: [-668] }, { wait: true, for: { x: 264, y: F3 } },
]
const TOP_BACK: Step[] = [
  { go: 264, jumps: [-424, -344] }, { wait: true },
  { go: 152, jumps: [-252] }, { wait: true },
  { go: 88 }, { climb: 1, until: F2 }, { wait: true, for: { x: 184, y: F2 } }, { go: 184 }, { wait: true },
  // floor 2, back
  { go: 424, jumps: [206, 262, 326] }, { wait: true },
  { go: 520 }, { wait: true, for: { x: 632, y: 368 } },
  { go: 632, jumps: [578] }, { wait: true }
]
const MIDDLE_BACK: Step[] = [
  { go: 888, jumps: [726] }, { wait: true },
  { go: 936 }, { climb: 1, until: F1 }, { wait: true, for: { x: 872, y: F1 } }, { go: 872 }, { wait: true },
]
const LOWER_BACK: Step[] = [
  { go: 744 }, { wait: true },
  { go: 632, jumps: [-698] }, { wait: true },
  { go: 520 }, { wait: true },
  { go: 408 }, { wait: true },
  { go: 280, jumps: [-366] }, { wait: true },
  { go: 40 }
]

export class Bot {
  private readonly route: Step[]

  constructor(level: Level, tutorial = false, egypt = false) {
    if (egypt) {
      this.route = egyptRoute(level)
      return
    }
    if (tutorial) {
      const first = level.guards[0]
      const alcove = { x: first.zone.x + first.zone.w + 8, y: first.y }
      this.route = [{ go: alcove.x, jumps: [226] }, { wait: true, for: level.spawn }]
      for (const exhibit of level.exhibits) this.route.push({ go: exhibit.x }, { wait: true })
      this.route.push({ go: level.exit.x })
      return
    }

    const painting = level.painting!
    this.route = [...LOWER_OUT, ...MIDDLE_OUT, ...TOP_APPROACH]
    if (painting.y === F3) {
      this.route.push({ go: painting.x }, { go: 440 }, { wait: true })
    } else {
      this.route.push(...STEPS_OUT)
      if (painting.y === 144) this.route.push({ go: painting.x }, { go: 680 }, { wait: true })
      else this.route.push({ go: 824, jumps: [708] }, { wait: true },
        { go: painting.x }, { go: 824 }, { wait: true }, { go: 680, jumps: [-756] }, { wait: true })
      this.route.push(...STEPS_BACK)
    }
    this.route.push(...TOP_BACK, ...MIDDLE_BACK, ...LOWER_BACK)
    console.log(`[bot] seed ${level.seed}, real painting at ${painting.x},${painting.y}`)
  }

  private i = 0
  private lastCp = 0
  private cpKey = ''
  private fired = new Set<number>()
  private prevX = 0
  private sawActive = false
  private waitStart = -1 // scene ms when the current wait began
  private wasCaught = false
  private log = (msg: string, v: View) => console.log(`[bot] t=${v.s.time.toFixed(1)}s step ${this.i}: ${msg}`)

  tick(v: View): Controls {
    const c: Controls = { dir: 0, up: false, down: false, jump: false, respawn: false }
    const { feet, s } = v
    const ex = exhibitAt(v.level, feet)
    sim.eyesClosed = ex?.kind === 'mummy' && guardOver(s, v.level, feet)?.g.phase !== 'away'
    const cpKey = `${s.checkpoint.x},${s.checkpoint.y},${s.checkpoint.loot}`
    if (cpKey !== this.cpKey) { if (this.cpKey) this.log(`checkpoint ${cpKey}`, v); this.cpKey = cpKey; this.lastCp = this.i }
    if (s.over === 'caught') {
      if (!this.wasCaught) this.log(`CAUGHT at x=${Math.round(feet.x)} y=${Math.round(feet.y)}: ${s.reason}`, v)
      this.wasCaught = true
      if (v.caughtPanel) { c.respawn = true; this.restartAt(this.lastCp) }
      return c
    }
    this.wasCaught = false
    if (s.over === 'escaped') return c
    const step = this.route[this.i]
    if (!step) return c

    if ('go' in step) {
      const dx = step.go - feet.x
      if (Math.abs(dx) <= 2 && v.grounded) { this.next(); return c }
      c.dir = Math.sign(dx)
      for (const j of step.jumps ?? []) {
        const x = Math.abs(j), dir = Math.sign(j)
        if (dir !== c.dir || this.fired.has(j)) continue
        const crossed = dir > 0 ? this.prevX < x + 6 && feet.x >= x : this.prevX > x - 6 && feet.x <= x
        if (crossed && v.grounded) { c.jump = true; this.fired.add(j) }
      }
      sim.expression = { happy: 0, neutral: 100, surprise: 0 }
    } else if ('climb' in step) {
      const done = step.climb < 0 ? feet.y <= step.until : feet.y >= step.until && v.grounded
      if (done) this.next()
      else { c.up = step.climb < 0; c.down = step.climb > 0 }
    } else {
      if (ex?.face) sim.expression = { happy: 0, neutral: 0, surprise: 0, [ex.face]: 100 }
      const g = guardOver(s, v.level, step.for ?? feet)?.g
      if (g && g.phase !== 'away') this.sawActive = true
      const alsoClear = !step.also || guardOver(s, v.level, step.also)?.g.phase !== 'watch' && guardOver(s, v.level, step.also)?.g.phase !== 'warn'
      if ((!g || (this.sawActive && g.phase === 'away' && g.phaseLeft >= (step.minAway ?? 0))) && alsoClear) this.next()
      if (this.waitStart < 0) this.waitStart = v.now
      else if (v.now - this.waitStart > 30000) { this.log('waited 30 s, giving up on this wait', v); this.next() }
    }
    this.prevX = feet.x
    return c
  }

  private next(): void { this.i++; this.fired.clear(); this.sawActive = false; this.waitStart = -1 }
  private restartAt(i: number): void { this.i = i; this.fired.clear(); this.sawActive = false; this.waitStart = -1 }
  get done(): boolean { return this.i >= this.route.length }
}
