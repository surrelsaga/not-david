// M2b blockout: multi-floor Grand Hall from the Tiled map, flat shapes in the BUILD_PLAN §8 palette. Art comes in M5.
import Phaser from 'phaser'
import mapJson from './maps/grand-hall.json'
import {
  EXHIBIT_NAME, exhibitAt, FACE_WORD, guardOver, levelFromTiled, newState, respawn, step, topFace,
  type Event, type Face, type State
} from './game/rules'
import { signals, usingCamera } from './signals'
import { validationMessage } from './signals/messages'
import type { Look } from './face/crop'
import { snapshotFace, updateFace } from './face/texture'
import type { Bot, Controls } from './dev/autoplay'

export const W = 480, H = 270
export const SCALE = 3
const MOVE = { speed: 90, jump: 270, climb: 110 }
const PLINTH = 14
const HEAD_W = 16, HEAD_H = 20
const BODY_H = 16
const MONITOR_W = 32, MONITOR_H = 40
const level = levelFromTiled(mapJson)
const C = {
  night0: 0x0e0b1a, night1: 0x1a1530, night2: 0x282247, night3: 0x3a3260, night5: 0x6b5fa0,
  marble2: 0xb5aa9c, marble3: 0xd8cfc0, marble4: 0xf2ebde,
  wood0: 0x2a1a14, wood1: 0x4a2e20, wood2: 0x6e4630,
  gold0: 0x6b4a1a, gold1: 0xb8862e, gold2: 0xe8b84a, gold3: 0xfff0a0,
  red1: 0x8a1c30, red2: 0xc0344a, moon1: 0x9ec0e8, beam: 0xfff4d6, guard0: 0x16233a, guard1: 0x2e4468,
  skin: 0xe0b090
}
const TEXT = { fontFamily: 'monospace', fontSize: '8px', color: '#f2ebde', resolution: SCALE }

function drawHead(g: Phaser.GameObjects.Graphics, x: number, y: number, face: Face, o: { look?: Look; s?: number } = {}): void {
  const s = o.s ?? 1
  g.fillStyle(o.look === 'stone' ? C.marble3 : o.look === 'paint' ? C.wood2 : C.skin)
  g.fillEllipse(x, y, 10 * s, 12 * s)
  g.fillStyle(C.night0)
  for (const dx of [-2, 2]) {
    g.fillRect(x + dx * s - s / 2, y - 1.5 * s, s, (face === 'surprise' ? 2 : 1) * s)
  }
  if (face === 'surprise') g.fillRect(x - s, y + 2 * s, 2 * s, 3 * s)
  else if (face === 'happy') { g.fillRect(x - 2 * s, y + 2 * s, s, s); g.fillRect(x + s, y + 2 * s, s, s); g.fillRect(x - s, y + 3 * s, 2 * s, s) }
  else g.fillRect(x - 1.5 * s, y + 3 * s, 3 * s, s)
}

const LABEL: Partial<Record<Event, string>> = {
  blink: 'blink detected', head: 'head moved', talk: 'talking', wrongFace: 'wrong face', autoBlink: 'your eyes gave in'
}
const MESSAGE: Partial<Record<Event, string>> = {
  doubleTake: '"Hm?" Double-take!', loot: 'Got it! Back down to the exit.', phew: '"...must be the wind."', checkpoint: 'Checkpoint'
}

type Keys = Record<'left' | 'right' | 'up' | 'down' | 'a' | 'd' | 'w' | 's' | 'space' | 'r', Phaser.Input.Keyboard.Key>

export class Heist extends Phaser.Scene {
  s!: State
  labels = new Map<string, number>() // text -> expires at (ms)
  msg = { text: '', until: 0 }
  caughtPanel = false
  feet = { x: 0, y: 0 } // player position for the HUD
  private dyn!: Phaser.GameObjects.Graphics
  private face!: Phaser.GameObjects.Image
  private beanie!: Phaser.GameObjects.Rectangle
  private nameTag!: Phaser.GameObjects.Text
  private bangs: Phaser.GameObjects.Text[] = []
  private player!: Phaser.Physics.Arcade.Image
  private ladders!: Phaser.Tilemaps.TilemapLayer
  private keys!: Keys
  private last = { blinks: 0, head: false, talking: false }
  private climbing = false
  private ending = false
  private bot?: Bot

  constructor() { super('Heist') }

  preload(): void {
    this.load.tilemapTiledJSON('hall', mapJson)
    if (!this.textures.exists('blockout')) {
      const t = this.textures.createCanvas('blockout', 48, 16)!, x = t.getContext()
      const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
      x.fillStyle = hex(C.night3); x.fillRect(0, 0, 16, 16)
      x.fillStyle = hex(C.night5); x.fillRect(0, 0, 16, 2)
      x.fillStyle = hex(C.wood2); x.fillRect(18, 0, 2, 16); x.fillRect(28, 0, 2, 16)
      for (let y = 2; y < 16; y += 5) x.fillRect(18, y, 12, 2)
      x.fillStyle = hex(C.night1); x.fillRect(37, 0, 6, 16)
      t.refresh()
      this.textures.generate('px', { data: ['1'], pixelWidth: 1 })
    }
  }

  create(): void {
    this.s = newState(level)
    this.labels.clear(); this.ending = false; this.caughtPanel = false; this.climbing = false
    this.last = { blinks: signals.blinkCount, head: false, talking: signals.talking }
    this.say('Climb to the painting at the top, then bring it back to the EXIT.', 4000)

    const map = this.make.tilemap({ key: 'hall' })
    const tiles = map.addTilesetImage('blockout', 'blockout')!
    map.createLayer('decor', tiles)
    const ground = map.createLayer('ground', tiles)!.setCollisionByExclusion([-1])
    this.ladders = map.createLayer('ladders', tiles)!
    this.drawProps()
    this.dyn = this.add.graphics()
    updateFace(this.game, 'skin', this.time.now)
    this.face = this.add.image(0, 0, 'face').setDisplaySize(HEAD_W, HEAD_H)
    this.beanie = this.add.rectangle(0, 0, HEAD_W, 3, C.night0).setOrigin(0.5, 1)
    this.nameTag = this.add.text(0, 0, this.registry.get('thief') ?? 'The Shadow', {
      ...TEXT, stroke: '#0e0b1a', strokeThickness: 1
    }).setOrigin(0.5, 1)
    this.bangs = level.guards.map((g) => this.add.text(g.x, g.y - 52, '!', { ...TEXT, fontSize: '16px', color: '#e8b84a' }).setOrigin(0.5))

    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels)
    // Dev only: #spawn=x,y starts the thief anywhere, for testing the level.
    const devHash = location.hash.slice(1).replace(',spawn=', '&spawn=')
    const devSpawn = import.meta.env.DEV && new URLSearchParams(devHash).get('spawn')?.split(',').map(Number)
    const start = devSpawn ? { x: devSpawn[0], y: devSpawn[1] } : level.spawn
    this.player = this.physics.add.image(start.x, start.y - 12, 'px').setDisplaySize(8, 24).setAlpha(0)
    this.player.setCollideWorldBounds(true)
    this.physics.add.collider(this.player, ground)
    this.cameras.main.setZoom(SCALE).setBounds(0, 0, map.widthInPixels, map.heightInPixels).setBackgroundColor(C.night2)
      .startFollow(this.player, true, 0.12, 0.12)
    this.keys = this.input.keyboard!.addKeys('LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE,R') as never
    this.keys = Object.fromEntries(Object.entries(this.keys).map(([k, v]) => [k.toLowerCase(), v])) as Keys
    this.scene.launch('Hud')
    this.feet = { x: this.player.x, y: this.player.y + 12 }
    if (import.meta.env.DEV && location.hash.includes('autoplay')) import('./dev/autoplay').then((m) => { this.bot = new m.Bot() })
  }

  say(text: string, ms = 1800): void { this.msg = { text, until: this.time.now + ms } }

  update(_t: number, deltaMs: number): void {
    const k = this.keys
    if (Phaser.Input.Keyboard.JustDown(k.r)) { this.scene.restart(); return }
    const body = this.player.body as Phaser.Physics.Arcade.Body
    this.feet = { x: body.center.x, y: body.bottom }
    const onLadder = !!this.ladders.getTileAtWorldXY(body.center.x, body.center.y)
    const space = Phaser.Input.Keyboard.JustDown(k.space)
    const ctl: Controls = this.bot
      ? this.bot.tick({ feet: this.feet, grounded: body.blocked.down, s: this.s, level, caughtPanel: this.caughtPanel, now: this.time.now })
      : {
          dir: (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0),
          up: k.up.isDown || k.w.isDown,
          down: k.down.isDown || k.s.isDown,
          jump: space || (!onLadder && (Phaser.Input.Keyboard.JustDown(k.up) || Phaser.Input.Keyboard.JustDown(k.w))),
          respawn: space
        }
    if (this.s.over === 'caught') {
      body.setVelocity(0, 0)
      if (this.caughtPanel && ctl.respawn) {
        const at = respawn(this.s, level)
        body.reset(at.x, at.y - 12)
        this.caughtPanel = false; this.ending = false; this.climbing = false
        this.last.blinks = signals.blinkCount
      }
      this.drawActors(0); return
    }

    if (this.s.paused) { body.setVelocityX(0); if (this.climbing) body.setVelocityY(0) } // a pause freezes you too
    // movement: walk, jump, ladders
    const { dir, up, down, jump } = ctl
    if (onLadder && (up || down)) this.climbing = true
    if (!onLadder) this.climbing = false
    body.setAllowGravity(!this.climbing)
    if (this.s.paused) { /* frozen */ } else if (this.climbing) {
      body.setVelocity(dir * MOVE.speed * 0.6, ((down ? 1 : 0) - (up ? 1 : 0)) * MOVE.climb)
    } else {
      body.setVelocityX(dir * MOVE.speed)
      if (jump && body.blocked.down) body.setVelocityY(-MOVE.jump)
    }
    const moving = dir !== 0 || (this.climbing ? body.velocity.y !== 0 : !body.blocked.down)

    const head = signals.headOffset > 0.5, talking = signals.talking
    const events = step(this.s, level, {
      x: body.center.x, y: body.bottom, moving,
      blink: signals.blinkCount !== this.last.blinks,
      headMoved: head && !this.last.head,
      talkStarted: talking && !this.last.talking,
      face: topFace(signals.expression),
      faceOk: signals.validationCode === 0
    }, Math.min(deltaMs, 50) / 1000)
    this.last = { blinks: signals.blinkCount, head, talking }
    for (const e of events) {
      if (LABEL[e]) this.labels.set(LABEL[e]!, this.time.now + 900)
      if (MESSAGE[e]) this.say(MESSAGE[e]!)
    }
    this.drawActors(dir)

    this.feet = { x: body.center.x, y: body.bottom }
    const over = guardOver(this.s, level, this.feet)
    const zoom = SCALE * (over?.g.phase === 'watch' ? 1.8 : over?.g.phase === 'warn' ? 1.25 : 1)
    const cam = this.cameras.main
    cam.setZoom(cam.zoom + (zoom - cam.zoom) * Math.min(1, deltaMs / 200))

    if (this.s.over && !this.ending) {
      this.ending = true
      if (this.s.over === 'escaped') console.log(`[run] ESCAPED in ${this.s.time.toFixed(1)} s, caught ${this.s.catches}x`)
      if (this.s.over === 'escaped') this.time.delayedCall(300, () => { this.scene.stop('Hud'); this.scene.start('Result', { ...this.s }) })
      else {
        if (this.textures.exists('caughtcam')) this.textures.remove('caughtcam')
        this.textures.addCanvas('caughtcam', snapshotFace())
        this.time.delayedCall(900, () => { this.caughtPanel = true })
      }
    }
  }

  private drawProps(): void {
    const g = this.add.graphics()
    // exit door
    g.fillStyle(C.wood0).fillRect(level.exit.x - 12, level.exit.y - 40, 24, 40)
    g.fillStyle(C.wood1).fillRect(level.exit.x - 10, level.exit.y - 38, 20, 38)
    this.add.text(level.exit.x, level.exit.y - 48, 'EXIT', { ...TEXT, color: '#e8b84a' }).setOrigin(0.5)
    // exhibits; the small face shows which expression each one needs
    for (const e of level.exhibits) {
      if (e.kind === 'statue') {
        g.fillStyle(C.marble2).fillRect(e.x - 12, e.y - PLINTH, 24, PLINTH)
        g.fillStyle(C.marble3).fillRect(e.x - 14, e.y - PLINTH, 28, 3)
        drawHead(g, e.x, e.y - 6, e.face, { look: 'stone', s: 0.6 })
      } else {
        const y = e.y - BODY_H - HEAD_H / 2
        g.fillStyle(C.gold1).fillRect(e.x - 13, y - 15, 26, 30)
        g.fillStyle(C.night1).fillRect(e.x - 10, y - 12, 20, 24)
        g.fillStyle(C.gold0).fillRect(e.x - 6, y - 27, 12, 8)
        drawHead(g, e.x, y - 23, e.face, { look: 'paint', s: 0.5 })
      }
    }
  }

  private drawActors(dir: number): void {
    const g = this.dyn.clear(), s = this.s
    const body = this.player.body as Phaser.Physics.Arcade.Body
    // checkpoints: lit lantern = active
    for (const c of level.checkpoints) {
      const on = c.x === s.checkpoint.x && c.y === s.checkpoint.y
      g.fillStyle(C.wood1).fillRect(c.x - 1, c.y - 20, 2, 20)
      g.fillStyle(on ? C.gold3 : C.night5).fillRect(c.x - 3, c.y - 26, 6, 6)
    }
    if (!s.loot) { // the golden painting
      const p = level.painting
      g.fillStyle(C.gold1).fillRect(p.x - 16, p.y - 26, 32, 26)
      g.fillStyle(C.gold3).fillRect(p.x - 13, p.y - 23, 26, 20)
      g.fillStyle(C.red1).fillCircle(p.x, p.y - 13, 5)
    }
    // guards and their light
    level.guards.forEach((def, i) => {
      const gs = s.guards[i], looking = gs.phase !== 'away', face = looking ? def.facing : -def.facing
      const z = def.zone, far = def.facing < 0 ? z.x : z.x + z.w
      if (gs.phase === 'warn') g.fillStyle(C.beam, 0.04).fillRect(z.x, z.y, z.w, z.h)
      if (gs.phase === 'watch') g.fillStyle(C.beam, 0.16).fillTriangle(def.x + def.facing * 6, def.y - 24, far, z.y + 8, far, z.y + z.h)
      g.fillStyle(C.guard0).fillRect(def.x - 6, def.y - 26, 12, 26)
      g.fillStyle(C.skin).fillCircle(def.x, def.y - 32, 5)
      g.fillStyle(C.guard1).fillRect(def.x - 6, def.y - 38, 12, 3)
      g.fillStyle(C.night0).fillRect(def.x + face * 3, def.y - 33, 1, 1)
      this.bangs[i].setVisible(gs.phase === 'warn')
    })
    // thief
    const x = body.center.x, ex = exhibitAt(level, { x, y: body.bottom })
    const disguised = !!ex && dir === 0 && body.blocked.down
    const feet = Math.round(body.bottom) - (disguised && ex!.kind === 'statue' ? PLINTH : 0)
    const headY = feet - BODY_H - HEAD_H / 2
    const actorX = Math.round(x)
    const look: Look = disguised ? (ex!.kind === 'statue' ? 'stone' : 'paint') : 'skin'
    g.fillStyle(look === 'stone' ? C.marble3 : look === 'paint' ? C.wood2 : C.night0).fillRect(actorX - 4, feet - BODY_H, 8, BODY_H)
    if (s.loot && !disguised) g.fillStyle(C.gold2).fillRect(x + 3, feet - 14, 8, 7)
    updateFace(this.game, look, this.time.now)
    this.face.setPosition(actorX, headY)
    const beanieY = headY - HEAD_H / 2 + 2
    this.beanie.setPosition(actorX, beanieY).setVisible(!disguised)
    this.nameTag.setPosition(actorX, beanieY - this.beanie.height - 4).setVisible(!disguised && !this.caughtPanel)
  }
}

export class Hud extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics
  private title!: Phaser.GameObjects.Text
  private hint!: Phaser.GameObjects.Text
  private msg!: Phaser.GameObjects.Text
  private labels!: Phaser.GameObjects.Text
  private pause!: Phaser.GameObjects.Text
  private monitor!: Phaser.GameObjects.Container
  private rec!: Phaser.GameObjects.Arc
  private caughtBackdrop!: Phaser.GameObjects.Rectangle
  private caughtCam!: Phaser.GameObjects.Image
  private caught!: Phaser.GameObjects.Text

  constructor() { super('Hud') }

  create(): void {
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    this.g = this.add.graphics()
    this.monitor = this.add.container(8, H - MONITOR_H - 28, [
      this.add.rectangle(0, 0, MONITOR_W + 4, MONITOR_H + 4, C.night3).setOrigin(0),
      this.add.rectangle(2, 2, MONITOR_W, MONITOR_H, C.night0).setOrigin(0),
      this.add.image(2, 2, 'face').setOrigin(0).setDisplaySize(MONITOR_W, MONITOR_H)
    ]).setVisible(false)
    this.rec = this.add.circle(7, 7, 2, C.red2)
    this.monitor.add(this.rec)
    this.add.text(W - 8, 14, 'suspicion', TEXT).setOrigin(1, 0)
    this.add.text(8, 12, 'eyes drying', TEXT)
    this.title = this.add.text(W / 2, 6, '', { ...TEXT, fontSize: '16px' }).setOrigin(0.5, 0)
    this.hint = this.add.text(W / 2, 26, '', TEXT).setOrigin(0.5, 0)
    this.msg = this.add.text(W / 2, 40, '', TEXT).setOrigin(0.5, 0)
    this.labels = this.add.text(8, 26, '', { ...TEXT, color: '#c0344a' })
    const panel = { ...TEXT, fontSize: '16px', align: 'center', backgroundColor: '#0e0b1a' }
    this.pause = this.add.text(W / 2, H / 2, '', { ...panel, fontSize: '13px', wordWrap: { width: W - 32 } })
      .setOrigin(0.5).setPadding(8)
    this.caughtBackdrop = this.add.rectangle(W / 2, H / 2, 344, 144, C.night0)
      .setStrokeStyle(2, C.night3).setVisible(false)
    this.caughtCam = this.add.image(128, H / 2, 'face').setDisplaySize(48, 60).setVisible(false)
    this.caught = this.add.text(294, H / 2, '', {
      ...panel, fontSize: '12px', wordWrap: { width: 212 }
    }).setOrigin(0.5).setVisible(false)
    this.add.text(W / 2, H - 2, '←→ move  ↑/Space jump  ↑↓ ladder  R restart' + (usingCamera ? '' : '\nB blink  H head  T talk  1 blank  2 smile  3 scream  hold V lose face'), { ...TEXT, align: 'center', color: '#9ec0e8', backgroundColor: '#0e0b1aaa' })
      .setOrigin(0.5, 1).setPadding(3, 1)
  }

  update(): void {
    const heist = this.scene.get('Heist') as Heist, s = heist.s, now = this.time.now
    if (!s) return
    const g = this.g.clear()
    g.fillStyle(C.night0).fillRect(W - 88, 6, 80, 6)
    g.fillStyle(s.sus > 75 ? C.red2 : s.sus > 40 ? C.gold2 : C.marble4).fillRect(W - 88, 6, 80 * s.sus / 100, 6)
    g.fillStyle(C.night0).fillRect(8, 6, 60, 4)
    g.fillStyle(0xff8a5a).fillRect(8, 6, 60 * s.dry / 100, 4)
    const phase = guardOver(s, level, heist.feet)?.g.phase
    this.monitor.setVisible(phase === 'watch' && !heist.caughtPanel)
    this.rec.setVisible(Math.floor(now / 400) % 2 === 0)
    this.title.setText(phase === 'watch' ? 'FREEZE' : phase === 'warn' ? 'He\'s turning...' : 'Sneak').setColor(phase === 'watch' ? '#e8b84a' : '#f2ebde')
    const ex = exhibitAt(level, heist.feet)
    this.hint.setText(ex && phase && phase !== 'away' ? `${EXHIBIT_NAME[ex.kind][ex.face]}: hold a ${FACE_WORD[ex.face]}, don't blink` : '')
    this.msg.setText(heist.msg.until > now ? heist.msg.text : '')
    for (const [t, until] of heist.labels) if (until < now) heist.labels.delete(t)
    this.labels.setText([...heist.labels.keys()].map((t) => '● ' + t).join('\n'))
    this.pause.setVisible(s.paused)
    if (s.paused) {
      const message = validationMessage(signals.validationCode, signals.validationHint)
      this.pause.setText(['You stepped off your pedestal: get back in frame', message])
    }
    this.caughtBackdrop.setVisible(heist.caughtPanel)
    this.caughtCam.setVisible(heist.caughtPanel)
    this.caught.setVisible(heist.caughtPanel)
    if (heist.caughtPanel) {
      this.caughtCam.setTexture('caughtcam')
      this.caught.setText(`${this.registry.get('thief') ?? 'The Shadow'} CAUGHT\n${s.reason}\n\nSPACE  back to checkpoint\nR  restart the run`)
    } else this.caughtCam.setTexture('face')
  }
}

export class Result extends Phaser.Scene {
  constructor() { super('Result') }

  create(s: State): void {
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    this.add.text(W / 2, 60, 'ESCAPED', { ...TEXT, fontSize: '32px', color: '#e8b84a' }).setOrigin(0.5)
    const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60).toString().padStart(2, '0')
    const lines = [
      `${this.registry.get('thief') ?? 'The Shadow'} escaped with the painting`,
      `${mins}:${secs} · caught ${s.catches}x · blinked ${s.blinks}x under the light · closest call ${Math.round(s.peak)}%`,
      s.blinks === 0 ? 'STONE COLD: zero blinks!' : 'Try for zero blinks: blink before the light hits.'
    ]
    this.add.text(W / 2, 110, lines.join('\n\n'), { ...TEXT, align: 'center', wordWrap: { width: W - 40 } }).setOrigin(0.5, 0)
    this.add.text(W / 2, H - 30, 'Press R to go again', { ...TEXT, color: '#9ec0e8' }).setOrigin(0.5)
    this.input.keyboard!.once('keydown-R', () => this.scene.start('Heist'))
  }
}
