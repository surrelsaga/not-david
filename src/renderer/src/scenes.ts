// M2 blockout: Grand Hall with flat shapes in the BUILD_PLAN §8 palette. Art comes in M5.
import Phaser from 'phaser'
import { exhibitAt, FACE_WORD, MAP, newState, step, topFace, type Event, type Face, type State } from './game/rules'
import { sim as signals } from './signals/sim'

export const W = 480, H = 270
const FLOOR = 228, PLINTH = 14
const C = {
  night0: 0x0e0b1a, night1: 0x1a1530, night2: 0x282247, night3: 0x3a3260, night4: 0x504680,
  marble0: 0x5e5650, marble1: 0x8a8078, marble2: 0xb5aa9c, marble3: 0xd8cfc0, marble4: 0xf2ebde,
  wood0: 0x2a1a14, wood1: 0x4a2e20, wood2: 0x6e4630,
  gold0: 0x6b4a1a, gold1: 0xb8862e, gold2: 0xe8b84a, gold3: 0xfff0a0,
  red1: 0x8a1c30, moon0: 0x5a7ab0, moon1: 0x9ec0e8, beam: 0xfff4d6, guard0: 0x16233a, guard1: 0x2e4468,
  skin: 0xe0b090
}
const TEXT = { fontFamily: 'monospace', fontSize: '8px', color: '#f2ebde' }

type Look = 'skin' | 'stone' | 'paint'
function drawHead(g: Phaser.GameObjects.Graphics, x: number, y: number, face: Face, o: { blink?: boolean; talk?: boolean; look?: Look; s?: number } = {}): void {
  const s = o.s ?? 1
  g.fillStyle(o.look === 'stone' ? C.marble3 : o.look === 'paint' ? C.wood2 : C.skin)
  g.fillEllipse(x, y, 10 * s, 12 * s)
  g.fillStyle(C.night0)
  for (const dx of [-2, 2]) {
    if (o.blink) g.fillRect(x + dx * s - s, y - s, 2 * s, Math.max(1, s / 2))
    else g.fillRect(x + dx * s - s / 2, y - 1.5 * s, s, (face === 'surprise' ? 2 : 1) * s)
  }
  if (o.talk || face === 'surprise') g.fillRect(x - s, y + 2 * s, 2 * s, 3 * s)
  else if (face === 'happy') { g.fillRect(x - 2 * s, y + 2 * s, s, s); g.fillRect(x + s, y + 2 * s, s, s); g.fillRect(x - s, y + 3 * s, 2 * s, s) }
  else g.fillRect(x - 1.5 * s, y + 3 * s, 3 * s, s)
}

const LABEL: Partial<Record<Event, string>> = {
  blink: 'blink detected', head: 'head moved', talk: 'talking', wrongFace: 'wrong face', autoBlink: 'your eyes gave in'
}
const MESSAGE: Partial<Record<Event, string>> = {
  doubleTake: '"Hm?" Double-take!', loot: 'Got it! Back to the exit.', phew: '"...must be the wind."'
}

export class Heist extends Phaser.Scene {
  s!: State
  labels = new Map<string, number>() // text -> expires at (ms)
  msg = { text: '', until: 0 }
  private dyn!: Phaser.GameObjects.Graphics
  private bang!: Phaser.GameObjects.Text
  private target!: Phaser.GameObjects.Zone
  private keys!: Record<'left' | 'right' | 'a' | 'd' | 'r', Phaser.Input.Keyboard.Key>
  private last = { blinks: 0, head: false, talking: false }
  private ending = false
  private eyesShutUntil = 0

  constructor() { super('Heist') }

  create(): void {
    this.s = newState()
    this.labels.clear(); this.ending = false
    this.last = { blinks: signals.blinkCount, head: false, talking: signals.talking }
    this.say('Sneak right →  Freeze on an exhibit when he turns.', 4000)
    this.drawHall()
    this.dyn = this.add.graphics()
    this.bang = this.add.text(MAP.guardX, FLOOR - 52, '!', { ...TEXT, fontSize: '16px', color: '#e8b84a' }).setOrigin(0.5)
    this.target = this.add.zone(this.s.px, FLOOR - 30, 1, 1)
    this.cameras.main.setBounds(0, 0, MAP.width, H).startFollow(this.target, true, 0.12, 0.12)
    this.keys = this.input.keyboard!.addKeys({ left: 'LEFT', right: 'RIGHT', a: 'A', d: 'D', r: 'R' }) as typeof this.keys
    this.scene.launch('Hud')
  }

  say(text: string, ms = 1800): void { this.msg = { text, until: this.time.now + ms } }

  update(_t: number, deltaMs: number): void {
    if (Phaser.Input.Keyboard.JustDown(this.keys.r)) { this.scene.restart(); return }
    const k = this.keys
    const dir = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0)
    const head = signals.headOffset > 0.5, talking = signals.talking
    const events = step(this.s, {
      dir,
      blink: signals.blinkCount !== this.last.blinks,
      headMoved: head && !this.last.head,
      talkStarted: talking && !this.last.talking,
      face: topFace(signals.expression),
      faceOk: signals.validationCode === 0
    }, Math.min(deltaMs, 50) / 1000)
    if (signals.blinkCount !== this.last.blinks || events.includes('autoBlink')) this.eyesShutUntil = this.time.now + 180
    this.last = { blinks: signals.blinkCount, head, talking }
    for (const e of events) {
      if (LABEL[e]) this.labels.set(LABEL[e]!, this.time.now + 900)
      if (MESSAGE[e]) this.say(MESSAGE[e]!)
    }
    this.drawActors(dir)
    const cam = this.cameras.main
    const zoom = this.s.phase === 'watch' ? 1.8 : this.s.phase === 'warn' ? 1.25 : 1
    cam.setZoom(cam.zoom + (zoom - cam.zoom) * Math.min(1, deltaMs / 200))
    if (this.s.over && !this.ending) {
      this.ending = true
      this.time.delayedCall(this.s.over === 'caught' ? 900 : 300, () => {
        this.scene.stop('Hud'); this.scene.start('Result', { ...this.s })
      })
    }
  }

  private drawHall(): void {
    const g = this.add.graphics()
    g.fillStyle(C.night2).fillRect(0, 0, MAP.width, FLOOR)
    for (let x = 100; x < MAP.width; x += 200) { // tall moonlit windows between exhibits
      g.fillStyle(C.night1).fillRect(x + 8, 36, 44, 120)
      g.fillStyle(C.moon0, 0.5).fillRect(x + 12, 40, 36, 112)
      g.fillStyle(C.night3).fillRect(x - 14, 20, 12, FLOOR - 20).fillRect(x + 62, 20, 12, FLOOR - 20)
    }
    g.fillStyle(C.night3).fillRect(0, 12, MAP.width, 8)
    g.fillStyle(C.marble0).fillRect(0, FLOOR, MAP.width, H - FLOOR)
    g.fillStyle(C.marble1); for (let x = 0; x < MAP.width; x += 32) g.fillRect(x, FLOOR, 1, H - FLOOR)
    g.fillStyle(C.marble2).fillRect(0, FLOOR, MAP.width, 2)
    // exit door
    g.fillStyle(C.wood0).fillRect(MAP.exitX - 12, FLOOR - 40, 24, 40)
    g.fillStyle(C.wood1).fillRect(MAP.exitX - 10, FLOOR - 38, 20, 38)
    this.add.text(MAP.exitX, FLOOR - 48, 'EXIT', { ...TEXT, color: '#e8b84a' }).setOrigin(0.5)
    // exhibits; the small face shows which expression each one needs
    for (const e of MAP.exhibits) {
      if (e.kind === 'statue') {
        g.fillStyle(C.marble2).fillRect(e.x - 12, FLOOR - PLINTH, 24, PLINTH)
        g.fillStyle(C.marble3).fillRect(e.x - 14, FLOOR - PLINTH, 28, 3)
        drawHead(g, e.x, FLOOR - 6, e.face, { look: 'stone', s: 0.6 })
      } else {
        const y = FLOOR - 23
        g.fillStyle(C.gold1).fillRect(e.x - 13, y - 15, 26, 30)
        g.fillStyle(C.night1).fillRect(e.x - 10, y - 12, 20, 24)
        g.fillStyle(C.gold0).fillRect(e.x - 6, FLOOR - 50, 12, 8)
        drawHead(g, e.x, FLOOR - 46, e.face, { look: 'paint', s: 0.5 })
      }
    }
  }

  private drawActors(dir: number): void {
    const g = this.dyn.clear(), s = this.s
    const ex = exhibitAt(s.px), disguised = !!ex && dir === 0
    if (!s.loot) { // the golden painting
      g.fillStyle(C.gold1).fillRect(MAP.paintingX - 16, 100, 32, 26)
      g.fillStyle(C.gold3).fillRect(MAP.paintingX - 13, 103, 26, 20)
      g.fillStyle(C.red1).fillCircle(MAP.paintingX, 113, 5)
    }
    // guard: looks left while warning/watching
    const looking = s.phase !== 'away'
    g.fillStyle(C.guard0).fillRect(MAP.guardX - 6, FLOOR - 26, 12, 26)
    g.fillStyle(C.skin).fillCircle(MAP.guardX, FLOOR - 32, 5)
    g.fillStyle(C.guard1).fillRect(MAP.guardX - 6, FLOOR - 38, 12, 3)
    g.fillStyle(C.night0).fillRect(MAP.guardX + (looking ? -3 : 2), FLOOR - 33, 1, 1)
    this.bang.setVisible(s.phase === 'warn')
    if (s.phase === 'watch') {
      g.fillStyle(C.beam, 0.16).fillTriangle(MAP.guardX - 6, FLOOR - 24, 0, FLOOR - 110, 0, FLOOR + 20)
    }
    // thief
    const lift = disguised && ex!.kind === 'statue' ? PLINTH : 0
    const feet = FLOOR - lift, headY = feet - 22
    const look: Look = disguised ? (ex!.kind === 'statue' ? 'stone' : 'paint') : 'skin'
    g.fillStyle(look === 'stone' ? C.marble3 : look === 'paint' ? C.wood2 : C.night0).fillRect(s.px - 4, feet - 16, 8, 16)
    if (s.loot && !disguised) g.fillStyle(C.gold2).fillRect(s.px + 3, feet - 14, 8, 7)
    drawHead(g, s.px, headY, topFace(signals.expression) ?? 'neutral', {
      blink: this.time.now < this.eyesShutUntil,
      talk: signals.talking, look
    })
    if (!disguised) g.fillStyle(C.night0).fillRect(s.px - 6, headY - 7, 12, 3) // beanie
    this.target.setPosition(s.px, headY)
  }
}

export class Hud extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics
  private title!: Phaser.GameObjects.Text
  private hint!: Phaser.GameObjects.Text
  private msg!: Phaser.GameObjects.Text
  private labels!: Phaser.GameObjects.Text
  private pause!: Phaser.GameObjects.Text

  constructor() { super('Hud') }

  create(): void {
    this.g = this.add.graphics()
    this.add.text(W - 8, 14, 'suspicion', TEXT).setOrigin(1, 0)
    this.add.text(8, 12, 'eyes drying', TEXT)
    this.title = this.add.text(W / 2, 6, '', { ...TEXT, fontSize: '16px' }).setOrigin(0.5, 0)
    this.hint = this.add.text(W / 2, 26, '', TEXT).setOrigin(0.5, 0)
    this.msg = this.add.text(W / 2, 40, '', TEXT).setOrigin(0.5, 0)
    this.labels = this.add.text(8, 26, '', { ...TEXT, color: '#c0344a' })
    this.pause = this.add.text(W / 2, H / 2, 'You stepped off your pedestal:\nget back in frame', { ...TEXT, fontSize: '16px', align: 'center', backgroundColor: '#0e0b1a' })
      .setOrigin(0.5).setPadding(8)
    this.add.text(W / 2, H - 10, '←→ sneak  B blink  H head  T talk  1 blank 2 smile 3 scream  V lose face  R retry', { ...TEXT, color: '#1a1530' }).setOrigin(0.5)
  }

  update(): void {
    const heist = this.scene.get('Heist') as Heist, s = heist.s, now = this.time.now
    if (!s) return
    const g = this.g.clear()
    g.fillStyle(C.night0).fillRect(W - 88, 6, 80, 6)
    g.fillStyle(s.sus > 75 ? 0xc0344a : s.sus > 40 ? C.gold2 : C.marble4).fillRect(W - 88, 6, 80 * s.sus / 100, 6)
    g.fillStyle(C.night0).fillRect(8, 6, 60, 4)
    g.fillStyle(0xff8a5a).fillRect(8, 6, 60 * s.dry / 100, 4)
    this.title.setText(s.phase === 'watch' ? 'FREEZE' : s.phase === 'warn' ? 'He\'s turning...' : 'Sneak')
      .setColor(s.phase === 'watch' ? '#e8b84a' : '#f2ebde')
    const ex = exhibitAt(s.px)
    this.hint.setText(ex && s.phase !== 'away' ? `${ex.name}: hold a ${FACE_WORD[ex.face]}, don't blink` : '')
    this.msg.setText(heist.msg.until > now ? heist.msg.text : '')
    for (const [t, until] of heist.labels) if (until < now) heist.labels.delete(t)
    this.labels.setText([...heist.labels.keys()].map((t) => '● ' + t).join('\n'))
    this.pause.setVisible(s.paused)
  }
}

export class Result extends Phaser.Scene {
  constructor() { super('Result') }

  create(s: State): void {
    const caught = s.over === 'caught'
    this.add.text(W / 2, 60, caught ? 'CAUGHT' : 'ESCAPED', { ...TEXT, fontSize: '32px', color: caught ? '#c0344a' : '#e8b84a' }).setOrigin(0.5)
    const lines = caught
      ? [s.reason]
      : [`${s.time.toFixed(1)} s · blinked ${s.blinks}x under the light · closest call ${Math.round(s.peak)}%`,
          s.blinks === 0 ? 'STONE COLD: zero blinks!' : 'Try for zero blinks: blink before the light hits.']
    this.add.text(W / 2, 110, lines.join('\n\n'), { ...TEXT, align: 'center', wordWrap: { width: W - 40 } }).setOrigin(0.5, 0)
    this.add.text(W / 2, H - 30, 'Press R to go again', { ...TEXT, color: '#9ec0e8' }).setOrigin(0.5)
    this.input.keyboard!.once('keydown-R', () => this.scene.start('Heist'))
  }
}
