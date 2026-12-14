import Phaser from 'phaser'
import mapJson from './maps/grand-hall.json'
import { drawEnvironment, preloadEnvironment, type MuseumLighting } from './art/env'
import { animKey, artKey, portraitHeight, portraitPlaqueY, preloadActors } from './art/actors'
import { FONT } from './art/font'
import type { Icon } from './art/icons'
import { PAL as C } from './art/palette'
import { CHECKPOINT, GOLDEN_PAINTING, GUARD, PLINTH, PORTRAIT_FRAME } from './art/sprites'
import { exhibitAt, guardOver, levelFromTiled, newState, respawn, step, topFace, type Event, type State } from './game/rules'
import { signals, usingCamera } from './signals'
import { validationMessage } from './signals/messages'
import { snapshotFace, updateFace } from './face/texture'
import type { Bot, Controls } from './dev/autoplay'

export const W = 480, H = 270
export const SCALE = 3
const MOVE = { speed: 90, jump: 270, climb: 110 }
const HEAD_W = 16, HEAD_H = 20, BODY_H = 16
const MONITOR_W = 32, MONITOR_H = 40
const level = levelFromTiled(mapJson)

const textStyle = (size: number): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: FONT, fontSize: `${16 * size / SCALE}px`, color: '#f2ebde', resolution: SCALE,
  stroke: '#0e0b1a', strokeThickness: 1
})
const smallText = textStyle(2)
const eventIcons: Partial<Record<Event, Icon>> = {
  blink: 'closedEye', head: 'head', talk: 'speech', wrongFace: 'wrongFace', autoBlink: 'tear'
}
const eventVolumes = { doubleTake: 0.24, loot: 0.31, checkpoint: 0.25 }
const soundFiles = import.meta.glob('./assets/sfx/*.ogg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const muteKey = 'heist-muted'

function playSound(scene: Phaser.Scene, key: string, volume: number): void {
  if (!scene.sound.locked && !scene.registry.get(muteKey) && scene.cache.audio.exists(key)) {
    scene.sound.play(key, { volume, loop: false })
  }
}

function toggleMute(scene: Phaser.Scene): void {
  const muted = !scene.registry.get(muteKey)
  scene.registry.set(muteKey, muted)
  scene.sound.mute = muted
}

function addThief(scene: Phaser.Scene, x: number, y: number, scale = 1) {
  const body = scene.add.sprite(0, 0, artKey('thief', 'idle')).setOrigin(0.5, 1)
  const face = scene.add.image(0, -BODY_H, 'face').setDisplaySize(HEAD_W, HEAD_H).setOrigin(0.5, 1)
  const beanie = scene.add.image(0, -BODY_H - HEAD_H + 2, artKey('beanie')).setOrigin(0.5, 1)
  const container = scene.add.container(x, y, [body, face, beanie]).setScale(scale)
  return { body, beanie, container }
}

type Keys = Record<'left' | 'right' | 'up' | 'down' | 'a' | 'd' | 'w' | 's' | 'space' | 'r' | 'm', Phaser.Input.Keyboard.Key>
type Popup = { view: Phaser.GameObjects.Container; start: number; offset: number }
type Footsteps = { next: number; variant: number }

export class Heist extends Phaser.Scene {
  s!: State
  caughtPanel = false
  feet = { x: 0, y: 0 }
  moved = false
  private lighting!: MuseumLighting
  private thief!: ReturnType<typeof addThief>
  private nameTag!: Phaser.GameObjects.Text
  private hint!: Phaser.GameObjects.Container
  private hintFace!: Phaser.GameObjects.Image
  private guards: { sprite: Phaser.GameObjects.Sprite; bang: Phaser.GameObjects.Image }[] = []
  private checkpoints: Phaser.GameObjects.Sprite[] = []
  private painting!: Phaser.GameObjects.Image
  private popups = new Map<Icon, Popup>()
  private thiefStep: Footsteps = { next: 0, variant: 0 }
  private guardStep: Footsteps = { next: 0, variant: 0 }
  private player!: Phaser.Physics.Arcade.Image
  private ladders!: Phaser.Tilemaps.TilemapLayer
  private keys!: Keys
  private last = { blinks: 0, head: false, talking: false }
  private climbing = false
  private ending = false
  private direction = 1
  private bot?: Bot

  constructor() { super('Heist') }

  preload(): void {
    this.load.tilemapTiledJSON('hall', mapJson)
    preloadEnvironment(this)
    preloadActors(this)
    for (const [path, url] of Object.entries(soundFiles)) {
      const key = path.split('/').at(-1)!.slice(0, -4)
      if (key !== 'scan' && key !== 'ui' && !this.cache.audio.exists(key)) this.load.audio(key, url)
    }
    if (!this.textures.exists('blockout')) {
      this.textures.createCanvas('blockout', 128, 16)
      this.textures.generate('px', { data: ['1'], pixelWidth: 1 })
    }
  }

  create(): void {
    this.s = newState(level)
    this.popups.clear()
    this.ending = this.caughtPanel = this.climbing = this.moved = false
    this.direction = 1
    this.thiefStep = { next: 0, variant: 0 }
    this.guardStep = { next: 0, variant: 0 }
    this.bot = undefined
    this.last = { blinks: signals.blinkCount, head: false, talking: signals.talking }
    const map = this.make.tilemap({ key: 'hall' })
    const tiles = map.addTilesetImage('blockout', 'blockout')!
    const ground = map.createLayer('ground', tiles)!.setCollisionByExclusion([-1]).setVisible(false)
    this.ladders = map.createLayer('ladders', tiles)!.setVisible(false)
    this.lighting = drawEnvironment(this, mapJson, level)
    this.drawProps()
    updateFace(this.game, 'skin', this.time.now)
    this.thief = addThief(this, 0, 0)
    this.nameTag = this.add.text(0, 0, this.registry.get('thief') ?? 'The Shadow', smallText)
      .setOrigin(0.5, 1).setDepth(12)
    this.hintFace = this.add.image(-6, 0, artKey('plaqueFaces', 'neutral'))
    this.hint = this.add.container(0, 0, [
      this.add.rectangle(0, 0, 28, 14, C.night0).setStrokeStyle(1, C.gold1),
      this.add.triangle(0, 9, 0, 0, 6, 0, 3, 4, C.gold1),
      this.hintFace,
      this.add.image(6, 0, artKey('icon', 'noBlink'))
    ]).setDepth(12).setVisible(false)
    if (!this.registry.get('entrance-tip')) {
      const intro = this.add.text(level.exit.x + 80, level.exit.y - 76,
        'Steal the painting at the top.\nBring it back here.', {
          ...textStyle(2), align: 'center', backgroundColor: '#0e0b1a'
        }).setOrigin(0.5).setPadding(5, 3).setDepth(12)
      this.registry.set('entrance-tip', true)
      this.tweens.add({ targets: intro, alpha: 0, delay: 4600, duration: 500, onComplete: () => intro.destroy() })
    }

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
    this.keys = this.input.keyboard!.addKeys('LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE,R,M') as never
    this.keys = Object.fromEntries(Object.entries(this.keys).map(([k, v]) => [k.toLowerCase(), v])) as Keys
    this.scene.launch('Hud')
    this.feet = { x: this.player.x, y: this.player.y + 12 }
    this.drawActors(0)
    if (import.meta.env.DEV && location.hash.includes('autoplay')) import('./dev/autoplay').then((m) => { this.bot = new m.Bot() })
  }

  update(_t: number, deltaMs: number): void {
    const k = this.keys
    if (Phaser.Input.Keyboard.JustDown(k.m)) toggleMute(this)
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
        this.popups.forEach((popup) => popup.view.destroy())
        this.popups.clear()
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
    const priorPhases = this.s.guards.map((guard) => guard.phase)
    const events = step(this.s, level, {
      x: body.center.x, y: body.bottom, moving,
      blink: signals.blinkCount !== this.last.blinks,
      headMoved: head && !this.last.head,
      talkStarted: talking && !this.last.talking,
      face: topFace(signals.expression),
      faceOk: signals.validationCode === 0
    }, Math.min(deltaMs, 50) / 1000)
    this.last = { blinks: signals.blinkCount, head, talking }
    const sounds = new Map<string, number>()
    for (const event of events) {
      const icon = eventIcons[event]
      if (icon) this.showPopup(icon)
      if (event in eventVolumes) sounds.set(event, eventVolumes[event as keyof typeof eventVolumes])
    }
    this.feet = { x: body.center.x, y: body.bottom }
    const over = guardOver(this.s, level, this.feet)
    if (over && priorPhases[level.guards.indexOf(over.def)] !== over.g.phase) {
      if (over.g.phase === 'warn') sounds.set('hm', 0.35)
      if (over.g.phase === 'watch') sounds.set('freeze', 0.29)
    }
    const walking = !this.climbing && body.blocked.down && dir !== 0 && !body.blocked[dir > 0 ? 'right' : 'left']
    if (!this.s.over && !this.s.paused) {
      this.moved ||= walking || this.climbing && body.velocity.y !== 0 || jump && body.velocity.y < 0
      if (walking) this.queueStep(sounds, 'step', this.thiefStep, 300, 0.17)
      const distance = Math.min(...level.guards.map((guard, i) => this.s.guards[i].phase === 'away'
        ? Math.hypot(guard.x - this.feet.x, 2 * (guard.y - this.feet.y))
        : Infinity))
      if (distance < 320) this.queueStep(sounds, 'guardStep', this.guardStep, 650, 0.24 * (1 - distance / 320))
    }
    this.drawActors(dir)
    const zoom = SCALE * (over?.g.phase === 'watch' ? 1.8 : over?.g.phase === 'warn' ? 1.25 : 1)
    const cam = this.cameras.main
    cam.setZoom(cam.zoom + (zoom - cam.zoom) * Math.min(1, deltaMs / 200))

    if (this.s.over && !this.ending) {
      this.ending = true
      if (this.s.over === 'escaped') console.log(`[run] ESCAPED in ${this.s.time.toFixed(1)} s, caught ${this.s.catches}x`)
      if (this.s.over === 'escaped') this.time.delayedCall(300, () => { this.scene.stop('Hud'); this.scene.start('Result', { ...this.s }) })
      else {
        sounds.set('caught', 0.15)
        if (this.textures.exists('caughtcam')) this.textures.remove('caughtcam')
        this.textures.addCanvas('caughtcam', snapshotFace())
        this.time.delayedCall(900, () => { this.caughtPanel = true })
      }
    }
    for (const [key, volume] of sounds) playSound(this, key, volume)
  }

  private queueStep(sounds: Map<string, number>, key: string, foot: Footsteps, interval: number, volume: number): void {
    if (this.time.now < foot.next) return
    foot.next = this.time.now + interval
    sounds.set(`${key}-${foot.variant + 1}`, volume)
    foot.variant = (foot.variant + 1) % 3
  }

  private showPopup(icon: Icon): void {
    if (this.popups.has(icon)) return
    const offset = [0, -12, 12, -24, 24].find((x) => ![...this.popups.values()].some((popup) => popup.offset === x)) ?? 0
    const view = this.add.container(0, 0, [
      this.add.rectangle(0, 0, 13, 13, C.night0).setStrokeStyle(1, C.night5),
      this.add.image(0, 0, artKey('icon', icon))
    ]).setDepth(13)
    this.popups.set(icon, { view, start: this.time.now, offset })
  }

  private drawProps(): void {
    for (const exhibit of level.exhibits) {
      const statue = exhibit.kind === 'statue'
      const set = statue ? PLINTH : PORTRAIT_FRAME
      const x = exhibit.x - set.size.w / 2
      const y = exhibit.y - (statue ? set.size.h : portraitHeight)
      this.add.image(x, y, artKey(statue ? 'plinth' : 'tallPortrait')).setOrigin(0)
      this.add.image(x + set.plaqueSlot.x, y + (statue ? set.plaqueSlot.y : portraitPlaqueY),
        artKey('plaqueFaces', exhibit.face)).setOrigin(0)
    }
    // Dress the open floor beside selected exhibits, clear of plaques and ledges.
    for (const x of [216, 440, 424, 888]) {
      const exhibit = level.exhibits.find((item) => item.x === x)!
      const left = exhibit.x + 20
      this.add.image(left, exhibit.y - 12, artKey('ropeSegment')).setOrigin(0)
      for (const post of [left, left + 15]) this.add.image(post, exhibit.y, artKey('ropePost')).setOrigin(0.5, 1)
    }
    this.painting = this.add.image(level.painting.x, level.painting.y, artKey('goldenPainting')).setOrigin(0.5, 1)
    this.checkpoints = level.checkpoints.map(({ x, y }) =>
      this.add.sprite(x, y, artKey('checkpoint', 'off0')).setOrigin(0.5, 1))
    this.guards = level.guards.map(({ x, y }) => ({
      sprite: this.add.sprite(x, y, artKey('guard', 'stand')).setOrigin(0.5, 1),
      bang: this.add.image(x, y - GUARD.size.h - 7, artKey('icon', 'bang')).setScale(1.5).setDepth(11)
    }))
  }

  private drawActors(dir: number): void {
    const s = this.s
    const body = this.player.body as Phaser.Physics.Arcade.Body
    let checkpointLight
    this.checkpoints.forEach((sprite, i) => {
      const c = level.checkpoints[i]
      const on = c.x === s.checkpoint.x && c.y === s.checkpoint.y
      sprite.play(animKey('checkpoint', on ? 'on' : 'off'), true)
      if (on) checkpointLight = { x: c.x, y: c.y - CHECKPOINT.size.h + CHECKPOINT.light.y }
    })
    this.painting.setVisible(!s.loot)
    const lanterns = this.guards.map(({ sprite, bang }, i) => {
      const def = level.guards[i], guard = s.guards[i]
      const facing = guard.phase === 'away' ? -def.facing : def.facing
      const anim = guard.phase === 'warn' ? 'turn' : guard.phase === 'watch' ? 'watch' : 'stand'
      sprite.setFlipX(facing < 0).play(animKey('guard', anim), true)
      bang.setVisible(guard.phase === 'warn')
      const lantern = GUARD.lantern[anim]
      const spriteLeft = def.x - GUARD.size.w / 2
      return { x: spriteLeft + (facing < 0 ? GUARD.size.w - 1 - lantern.x : lantern.x), y: def.y - GUARD.size.h + lantern.y }
    })
    const paintingLight = s.loot ? undefined : { x: level.painting.x, y: level.painting.y - GOLDEN_PAINTING.size.h / 2 }
    this.lighting.draw(s.guards, lanterns, paintingLight, checkpointLight)

    const feet = { x: body.center.x, y: body.bottom }
    const phase = guardOver(s, level, feet)?.g.phase
    const ex = exhibitAt(level, feet)
    const disguise = dir === 0 && body.blocked.down ? ex : undefined
    const look = disguise?.kind
    if (dir) this.direction = dir
    const x = disguise?.x ?? Math.round(feet.x)
    const y = disguise ? disguise.y - (look === 'statue' ? PLINTH.size.h : 13) : Math.round(feet.y)
    const anim = look || s.over === 'caught' ? 'idle'
      : s.loot ? 'carry'
      : this.climbing ? 'climb'
      : !body.blocked.down || body.velocity.y < 0 ? 'jump'
      : dir ? 'walk' : 'idle'
    this.thief.body.setFlipX(this.direction < 0).play(animKey(look ?? 'thief', anim), true)
    this.thief.container.setPosition(x, y)
    this.thief.beanie.setVisible(!look).setFlipX(this.direction < 0)
    updateFace(this.game, look === 'statue' ? 'stone' : look === 'portrait' ? 'paint' : 'skin', this.time.now)
    const crown = y - BODY_H - HEAD_H
    this.nameTag.setPosition(x, crown - 5).setVisible(!look && s.over !== 'caught')

    const showHint = ex && phase && phase !== 'away' && !s.over
    this.hint.setVisible(!!showHint)
    if (showHint) {
      this.hint.setPosition(ex.x, ex.y - (ex.kind === 'statue' ? PLINTH.size.h + BODY_H + HEAD_H : portraitHeight) - 12)
      this.hintFace.setTexture(artKey('plaqueFaces', ex.face))
    }
    for (const [icon, { view, start, offset }] of this.popups) {
      const progress = (this.time.now - start) / 850
      if (progress >= 1) {
        view.destroy()
        this.popups.delete(icon)
      } else {
        const baseX = showHint ? this.hint.x + 24 : x
        view.setPosition(baseX + offset, Math.round(crown - 15 - progress * 17)).setAlpha(1 - progress ** 2)
      }
    }
  }
}

export class Hud extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics
  private title!: Phaser.GameObjects.Text
  private eye!: Phaser.GameObjects.Image
  private pause!: Phaser.GameObjects.Text
  private monitor!: Phaser.GameObjects.Container
  private rec!: Phaser.GameObjects.Arc
  private caught!: Phaser.GameObjects.Container
  private caughtCam!: Phaser.GameObjects.Image
  private reason!: Phaser.GameObjects.Text
  private controls!: Phaser.GameObjects.Text

  constructor() { super('Hud') }

  create(): void {
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    this.g = this.add.graphics()
    this.eye = this.add.image(14, 14, artKey('icon', 'eye'))
    this.add.image(W - 14, 14, artKey('icon', 'suspicion'))
    this.title = this.add.text(W / 2, 5, 'FREEZE', { ...textStyle(5), color: '#fff0a0', strokeThickness: 2 })
      .setOrigin(0.5, 0)
    this.monitor = this.add.container(8, H - MONITOR_H - 31, [
      this.add.rectangle(0, 0, MONITOR_W + 4, MONITOR_H + 4, C.night3).setOrigin(0),
      this.add.rectangle(2, 2, MONITOR_W, MONITOR_H, C.night0).setOrigin(0),
      this.add.image(2, 2, 'face').setOrigin(0).setDisplaySize(MONITOR_W, MONITOR_H)
    ]).setVisible(false)
    this.rec = this.add.circle(7, 7, 2, C.red2)
    this.monitor.add(this.rec)
    this.pause = this.add.text(W / 2, H / 2, '', {
      ...textStyle(3), align: 'center', backgroundColor: '#0e0b1a', wordWrap: { width: W - 32 }
    }).setOrigin(0.5).setPadding(8).setVisible(false)
    this.controls = this.add.text(W / 2, H - 3,
      'A/D move   Space jump   W/S ladder   R restart   M mute' +
      (usingCamera ? '' : '\nB blink   H head   T talk   1 blank   2 smile   3 scream   Hold V lose face'), {
        ...smallText, align: 'center', color: '#9ec0e8', backgroundColor: '#0e0b1a'
      }).setOrigin(0.5, 1).setPadding(4, 2)
    this.caughtCam = this.add.image(-112, 7, 'face').setDisplaySize(48, 60)
    this.reason = this.add.text(24, 0, '', {
      ...textStyle(3), align: 'center', wordWrap: { width: 218 }
    }).setOrigin(0.5)
    this.caught = this.add.container(W / 2, H / 2, [
      this.add.rectangle(0, 0, 312, 130, C.night0).setStrokeStyle(2, C.gold1),
      this.add.rectangle(-112, 7, 52, 64, C.night2).setStrokeStyle(1, C.night5),
      this.caughtCam,
      this.add.text(24, -39, 'CAUGHT', { ...textStyle(4), color: '#e8b84a' }).setOrigin(0.5),
      this.reason,
      this.add.text(24, 34, 'SPACE  back to checkpoint\nR  restart the run', {
        ...smallText, align: 'center', color: '#9ec0e8'
      }).setOrigin(0.5)
    ]).setVisible(false)
  }

  update(_time: number, delta: number): void {
    const heist = this.scene.get('Heist') as Heist, s = heist.s, now = this.time.now
    if (!s) return
    const g = this.g.clear()
    g.fillStyle(C.night0).fillRect(22, 11, 57, 6).fillRect(W - 98, 11, 76, 6)
    g.fillStyle(s.dry > 70 ? C.red2 : C.moon1).fillRect(23, 12, Math.round(55 * s.dry / 100), 4)
    g.fillStyle(s.sus > 75 ? C.red2 : s.sus > 40 ? C.gold2 : C.marble4)
      .fillRect(W - 97, 12, Math.round(74 * s.sus / 100), 4)
    this.eye.setTexture(artKey('icon', s.dry > 70 ? 'closedEye' : 'eye'))
    const phase = guardOver(s, level, heist.feet)?.g.phase
    const watching = phase === 'watch' && !heist.caughtPanel
    this.monitor.setVisible(watching)
    this.rec.setVisible(Math.floor(now / 400) % 2 === 0)
    this.title.setVisible(watching)
    if (usingCamera && heist.moved) this.controls.setAlpha(Math.max(0, this.controls.alpha - delta / 550))
    this.pause.setVisible(s.paused && !heist.caughtPanel)
    if (s.paused) {
      const message = validationMessage(signals.validationCode, signals.validationHint)
      this.pause.setText(['Get back in frame', message])
    }
    this.controls.setVisible(!heist.caughtPanel)
    this.caught.setVisible(heist.caughtPanel)
    if (heist.caughtPanel) {
      this.caughtCam.setTexture('caughtcam')
      this.reason.setText(s.reason)
    }
  }
}

export class Result extends Phaser.Scene {
  constructor() { super('Result') }

  create(s: State): void {
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    playSound(this, 'escape', 0.33)
    updateFace(this.game, 'skin', this.time.now)
    this.add.rectangle(W / 2, H / 2, 328, 222, C.night1).setStrokeStyle(2, C.gold1)
    this.add.text(W / 2, 49, 'ESCAPED', { ...textStyle(6), color: '#e8b84a' }).setOrigin(0.5)
    this.add.image(W / 2 + 32, 114, artKey('goldenPainting')).setScale(2.4)
    addThief(this, W / 2 - 35, 149, 2)
    const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60).toString().padStart(2, '0')
    this.add.text(W / 2, 156, [
      this.registry.get('thief') ?? 'The Shadow',
      `${mins}:${secs}   Caught ${s.catches}x   Blinks ${s.blinks}x`,
      `Peak suspicion ${Math.round(s.peak)}%`
    ], { ...textStyle(3), align: 'center' }).setOrigin(0.5, 0)
    this.add.text(W / 2, 228, 'R  play again   M  mute', { ...smallText, color: '#9ec0e8' }).setOrigin(0.5)
    const keyboard = this.input.keyboard!
    const mute = () => toggleMute(this)
    keyboard.on('keydown-M', mute)
    keyboard.once('keydown-R', () => this.scene.start('Heist'))
    this.events.once('shutdown', () => keyboard.off('keydown-M', mute))
  }

  update(): void { updateFace(this.game, 'skin', this.time.now) }
}
