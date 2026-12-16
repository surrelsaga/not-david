import Phaser from 'phaser'
import egypt from './maps/egyptian-wing.json'
import hall from './maps/grand-hall.json'
import tutorial from './maps/tutorial.json'
import tutorialMp from './maps/tutorial-mp.json'
import { drawEnvironment, preloadEnvironment, resolveTheme } from './art/env'
import { animKey, artKey, portraitHeight, portraitPlaqueY, preloadActors, themeArt, type Theme } from './art/actors'
import { FONT } from './art/font'
import { blinkIconAt, type Icon } from './art/icons'
import { hex, PAL as C } from './art/palette'
import { drawMuseumPanel } from './art/panel'
import { GOLDEN_PAINTING, GUARD, PLINTH, PORTRAIT_FRAME, SPECIAL_EXHIBITS } from './art/sprites'
import { GUARD_CHECKS, LESSON_AWAY, MOVED_IN_LIGHT, SPEED_MULTIPLIER, TUNE, exhibitAt, guardOver, inRect, levelFromTiled, matchGuard, newState, respawn, step, syncMatchGuards, topFace, type Event, type Exhibit, type GuardCheck, type Level, type Pt, type State } from './game/rules'
import { camera, cameraAway, signals, startSignals, stopSignals, usingCamera } from './signals'
import { facePresent } from './signals/messages'
import { clearCaughtFaces, clearRemoteFaces, latestFaceTexture, localHeadTexture, receiveFace, snapshotFace, updateFace, wallKey, wallTexture, type CaughtFace } from './face/texture'
import type { Bot, Controls } from './dev/autoplay'
import { menuRows, onMenuKey } from './menu'
import { shareFaceKey, type Match } from './multiplayer'
import { lootName, MIN_MATCH_SECONDS, type MatchMap, type ThiefState } from '../../shared/protocol.mjs'
import { playSound, toggleMute } from './audio'
import { coach, spotlightAlpha, type CoachSide, type CoachTarget } from './coach'
import { endFaceSession } from './face/session'
import { openMultiplayer, setTutorialDone, tutorialDone } from './tutorial-progress'
import { distractionShop, LEADER_STAR, LEADER_STYLE, SHOP_BOARD, SHOP_ROWS, type ShopTarget } from './distraction-shop'
import { distractionView } from './distraction-view'
import { activeDistraction, DISTRACTION_MS, priceFor, type Distraction, type IncomingDistraction } from '../../shared/distractions.mjs'

export const W = 480, H = 270
export const SCALE = 3
const MOVE = { speed: 90, jump: 270, climb: 110 }
const HEAD_W = 16, HEAD_H = 20, BODY_H = 16
// Blend the palette's gold and moonlight hues in HSV to get the match green.
const gold = Phaser.Display.Color.IntegerToColor(C.gold2)
const moon = Phaser.Display.Color.IntegerToColor(C.moon0)
const matchGreen = Phaser.Display.Color.HSVToRGB((gold.h + moon.h) / 2, moon.s, gold.v).color
const MONITOR_W = 32, MONITOR_H = 40
const maps = { hall, egypt, tutorial, tutorialMp }
type MapKey = keyof typeof maps
const lessonIcons: Record<GuardCheck, Icon> = { blink: 'eye', head: 'head', talk: 'speech', face: 'face' }
// The rehearsal rooms use a fixed cadence after each entrance lantern.
const tutorialRandom = () => 2 / 3

const textStyle = (size: number): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: FONT, fontSize: `${16 * size / SCALE}px`, color: '#f2ebde', resolution: SCALE,
  stroke: '#0e0b1a', strokeThickness: 1
})
const smallText = textStyle(2)
const eventIcons: Partial<Record<Event, Icon>> = {
  blink: 'closedEye', head: 'head', talk: 'speech', wrongFace: 'wrongFace', lostFace: 'wrongFace', autoBlink: 'tear', eyesOpen: 'eye'
}
const eventVolumes = { doubleTake: 0.24, loot: 0.31, checkpoint: 0.25 }
const soundFiles = import.meta.glob('./assets/sfx/*.ogg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
function addThief(scene: Phaser.Scene, x: number, y: number, scale = 1, head = 'face', theme: Theme = 'hall') {
  const body = scene.add.sprite(0, 0, artKey('thief', 'idle')).setOrigin(0.5, 1)
  const face = scene.add.image(0, -BODY_H, head).setDisplaySize(HEAD_W, HEAD_H).setOrigin(0.5, 1)
  const beanie = scene.add.image(0, -BODY_H - HEAD_H + 2, artKey('beanie')).setOrigin(0.5, 1)
  const painting = scene.add.image(0, -10, themeArt(theme, 'carriedLoot')).setVisible(false)
  const container = scene.add.container(x, y, [body, painting, face, beanie]).setScale(scale)
  return { body, face, painting, beanie, container }
}

type Keys = Record<'left' | 'right' | 'up' | 'down' | 'a' | 'd' | 'w' | 's' | 'space' | 'm' | 'tab', Phaser.Input.Keyboard.Key>
type Popup = { view: Phaser.GameObjects.Container; start: number; offset: number }
type Footsteps = { next: number; variant: number }
const fakeCopy = (theme: Theme) => `It's a fake!\nThe real ${lootName(theme)} is somewhere else.`
const HEART_TARGET = { x: 8, y: 25, width: 30, height: 13 }
const SETTINGS_TARGET = { x: W - 23, y: 5, width: 18, height: 18 }
const PRACTICE_THIEF = 'Night Cat (practice)'
const LOG_LINE_HEIGHT = 14
const roomLogBounds = (players: number) => ({
  x: 292, y: SHOP_BOARD.y + players * 14 + 3, width: 180, height: 3 * LOG_LINE_HEIGHT
})
const EFFECT_TARGET = { x: 46, y: 25, width: 29, height: 13 }
const coachCopy = (theme: Theme) => ({
  egypt: 'Egyptian Wing.\nFind the real Golden Mask.',
  mpRace: `Race the other thieves.\nFirst to bring the real ${lootName(theme)} to YOUR exit wins.`,
  mpCoins: 'The board lists every thief and their coins.\nSpend your coins on distractions.',
  mpShop: 'Press Q or click the board to open the shop.\nPick a distraction you can afford.',
  mpLeader: 'The leader costs 1 coin less to distract.',
  mpLog: 'The room log shows what everyone does.',
  mpTarget: 'Pick a thief to send it to.',
  mpPose: 'Move to this statue and stand still.\nYour friend will send you a spider.',
  mpFair: "Distractions can't get you caught.\nOnly your face can.",
  mpNoPause: 'The match keeps going in Settings.\nPress Esc to open or close the menu.',
  mpFace: "If the camera loses you, you freeze in place.\nIn the light, suspicion still rises.",
  mpItems: 'In multiplayer, no speed or invisibility.\nJust coins and a rare heart.',
  intro: 'Welcome, thief!\nA quick tour before you start.',
  controls: usingCamera ? 'Your controls.\nThey fade after your first move.' : 'Your controls.\nThey stay here while you play.',
  eyes: 'Your eyes dry out in the light.\nFull bar = you blink.',
  suspicion: "Guard suspicion.\nFull bar = you're caught.",
  settings: 'Open settings here or press Esc.\nThe game pauses while you choose.',
  away: 'Step away from the camera and the game pauses.\nCome back and press SPACE.',
  guard: "What this guard checks.\nDon't do it while the light is on you.",
  face: 'Copy the face on the sign.\nGreen = good.',
  stand: "You're in position.\nStand still and become art.",
  mummy: 'Mummy: close your eyes at the warning sound.\nOpen them when you hear the low chime.',
  armour: "Armour: blink and make any face you like.\nJust keep your head still.",
  fake: fakeCopy(theme),
  heart: "Extra heart: if you get caught,\nyou keep going from here.",
  heartsHeld: "This shows the heart you have.\nYou can hold one at a time.",
  speed: "Speed boost: run faster.\nIt lasts 6 seconds.",
  invisibility: "Guards can't see you for 4 seconds.\nRun through the light."
})
type CoachId = keyof ReturnType<typeof coachCopy>
type CoachMark = { id: CoachId; step?: string; anchor?: CoachAnchor }
type CoachAnchor =
  | { target: 'controls'; side: 'above' }
  | { target: CoachTarget; side: CoachSide; world?: true }

export class Heist extends Phaser.Scene {
  s!: State
  level!: Level
  private mapKey!: MapKey
  theme!: Theme
  returnToMultiplayer = false
  match?: Match
  get isMpTutorial(): boolean { return this.mapKey === 'tutorialMp' }
  get shopCoins(): number { return this.match?.coins ?? this.s.coins }
  get distractionNow(): number { return this.match?.now ?? performance.now() }
  get distraction(): IncomingDistraction | undefined {
    return activeDistraction(this.match?.incoming ?? this.lessonIncoming, this.distractionNow)
  }

  private lesson: 'coins' | 'shop' | 'sending' | 'pose' | 'receive' | 'done' = 'coins'
  get waitingLesson(): 'shop' | 'pose' | undefined {
    if (!this.isMpTutorial || this.activeCoach || this.away || this.s.over ||
        this.scene.isActive('Settings') || this.scene.isActive('Away') ||
        this.notice && this.notice.until > this.time.now) return
    if (this.lesson === 'shop' || this.lesson === 'pose') return this.lesson
  }
  private get practiceStatueBounds(): CoachTarget {
    const stand = this.level.exhibits[0]
    return { x: stand.x - 14, y: stand.y - 50, width: 28, height: 50 }
  }
  private lessonIncoming?: IncomingDistraction
  private practiceLog: { text: string; at: number }[] = []
  get roomLog() { return this.match?.roomLog ?? this.practiceLog }
  get roomLogNow(): number { return this.match ? performance.now() : this.s.time * 1000 }
  get leaderId(): string | null { return this.match ? this.match.leaderId : this.isMpTutorial ? 'friend' : null }
  get guardBubble(): Phaser.Geom.Rectangle | undefined {
    if (!this.hint.visible) return
    const bounds = (this.isTutorial ? this.tutorialHintBacking : this.hallHintBacking).getBounds()
    bounds.height += 5
    return bounds
  }
  distractionCrown: Pt = { x: 0, y: 0 }
  get facing(): number { return this.direction }
  private peers = new Map<string, { thief: ReturnType<typeof addThief>; tag: Phaser.GameObjects.Text; caught: boolean }>()
  private reportedLeft = new Set<string>()
  private lastMatchTime = 0
  private lastGuardLog = -1
  private needsBaseline = false
  private cameraInterruptions = 0
  private devSpawn?: Pt
  get isTutorial(): boolean { return this.mapKey === 'tutorial' }
  private passed = new Set<number>()
  private fullWatch = -1
  caughtPanel = false
  hasCaughtFace = false
  feet = { x: 0, y: 0 }
  moved = false
  private thief!: ReturnType<typeof addThief>
  private exhibitCue!: Phaser.GameObjects.Graphics
  private nameTag!: Phaser.GameObjects.Text
  private hint!: Phaser.GameObjects.Container
  private tutorialHintIcons: Phaser.GameObjects.Image[] = []
  private tutorialHintBacking!: Phaser.GameObjects.Rectangle
  private hallHintIcons: Phaser.GameObjects.Image[] = []
  private hallHintBacking!: Phaser.GameObjects.Rectangle
  private faceMeters = new Map<Exhibit, { view: Phaser.GameObjects.Container; fill: Phaser.GameObjects.Rectangle }>()
  private shownFaceMeter?: Exhibit
  private blinkLessons: Phaser.GameObjects.Image[] = []
  private guards: { sprite: Phaser.GameObjects.Sprite; bang: Phaser.GameObjects.Image }[] = []
  private checkpoints: Phaser.GameObjects.Sprite[] = []
  private painting?: Phaser.GameObjects.Image
  private fakeFrames: Phaser.GameObjects.Image[] = []
  private pickupIcons: Phaser.GameObjects.Sprite[] = []
  notice?: { text: string; until: number }
  private popups = new Map<Icon, Popup>()
  private thiefStep: Footsteps = { next: 0, variant: 0 }
  private guardStep: Footsteps = { next: 0, variant: 0 }
  private footstepGuard = -1
  private player!: Phaser.Physics.Arcade.Image
  private ladders!: Phaser.Tilemaps.TilemapLayer
  private keys!: Keys
  private awaySince?: number
  away = false
  private last = { blinks: 0, head: false, talking: false }
  private climbing = false
  private ending = false
  private direction = 1
  private bot?: Bot
  private wall: CaughtFace[] = []
  private coachQueue: CoachMark[] = []
  get activeCoach(): CoachMark | undefined { return this.coachQueue[0] }

  constructor() { super('Heist') }

  init(data?: { map?: MapKey; seed?: number; match?: Match; returnToMultiplayer?: boolean }): void {
    this.returnToMultiplayer = !!data?.returnToMultiplayer
    this.match = data?.match
    this.needsBaseline = usingCamera && (this.returnToMultiplayer || !!this.match || !signals.ready)
    this.cameraInterruptions = camera.interruptions
    // Keep the dev-only Hall coordinate shortcuts used for art and physics checks.
    const hash = location.hash.slice(1).replace(',spawn=', '&spawn=')
    const coords = new URLSearchParams(hash).get('spawn')?.split(',').map(Number)
    this.devSpawn = !this.match && coords && Number.isFinite(coords[0]) && Number.isFinite(coords[1])
      ? { x: coords[0], y: coords[1] } : undefined
    const autoplay = import.meta.env.DEV && location.hash.includes('autoplay')
    const directTutorial = /(?:^|[,&#])tutorial(?:$|[,&])/.test(location.hash)
    this.mapKey = data?.map ?? (directTutorial ? 'tutorial' : autoplay || this.devSpawn || tutorialDone(this) ? 'hall' : 'tutorial')
    if (import.meta.env.DEV && !data?.map && !directTutorial && /(?:^|[,&#])map=egypt(?=$|[,&])/.test(location.hash)) this.mapKey = 'egypt'
    const plan = maps[this.mapKey]
    this.theme = resolveTheme('properties' in plan ? plan : {})
    const fixed = (this.mapKey === 'egypt' ? /(?:^|[,&#])seed=(\d{1,5})(?=$|[,&])/ : /(?:^|[,&#])seed=(\d{4,5})(?=$|[,&])/).exec(location.hash)
    let seed: number | undefined
    if (this.mapKey === 'hall' || this.mapKey === 'egypt') {
      seed = data?.seed ?? (fixed ? Number(fixed[1]) : 1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 99000)
      if (data?.seed === undefined && !fixed && seed === this.registry.get('hall-seed')) seed = seed === 99999 ? 1000 : seed + 1
      this.registry.set('hall-seed', seed)
    }
    const room = this.match?.room
    const previewEntrance = import.meta.env.DEV && this.devSpawn && this.mapKey === 'hall'
      ? /(?:^|[,&#])entrance=([0-3])(?=$|[,&])/.exec(location.hash)?.[1] : undefined
    const playerIndex = room?.players.findIndex(({ id }) => id === room.playerId)
      ?? (previewEntrance === undefined ? undefined : Number(previewEntrance))
    this.level = levelFromTiled(maps[this.mapKey], seed, playerIndex)
  }

  preload(): void {
    if (!this.cache.tilemap.exists(this.mapKey)) this.load.tilemapTiledJSON(this.mapKey, maps[this.mapKey])
    preloadEnvironment(this)
    preloadActors(this)
    for (const [path, url] of Object.entries(soundFiles)) {
      const key = path.split('/').at(-1)!.slice(0, -4)
      if (key !== 'scan' && !this.cache.audio.exists(key)) this.load.audio(key, url)
    }
    if (!this.textures.exists('blockout')) {
      this.textures.createCanvas('blockout', 160, 16)
      this.textures.generate('px', { data: ['1'], pixelWidth: 1 })
    }
  }

  create(): void {
    const { level } = this
    this.s = newState(level)
    this.away = false
    this.awaySince = undefined
    if (this.isMpTutorial) startSignals()
    this.lesson = 'coins'
    this.lessonIncoming = undefined
    this.practiceLog = []
    if (this.isMpTutorial) {
      this.s.guards[0].phaseLeft = Infinity
      const stand = level.exhibits[1]
      const y = stand.y - PLINTH.size.h
      const bot = addThief(this, stand.x, y, 1, artKey('stoneHead'))
      bot.container.setDepth(10)
      bot.body.play(animKey('statue', 'idle'))
      bot.beanie.setVisible(false)
      this.add.text(stand.x, y - BODY_H - HEAD_H - 5, PRACTICE_THIEF, smallText).setOrigin(0.5, 1).setDepth(12)
    }
    this.peers.clear()
    this.reportedLeft.clear()
    this.lastGuardLog = -1
    if (this.match) {
      const match = this.match
      const detachFace = (id: string) => {
        const face = this.peers.get(id)?.thief.face
        if (face?.scene) face.setTexture(artKey('stoneHead')).setDisplaySize(HEAD_W, HEAD_H)
      }
      match.onFace = (id, tile) => receiveFace(this.game, id, tile, detachFace)
      this.events.once('shutdown', () => {
        match.onFace = undefined
        clearRemoteFaces(this.game)
      })
      this.lastMatchTime = this.match.seconds
      syncMatchGuards(this.s, level, this.lastMatchTime, this.match.alarms)
    }
    this.notice = undefined
    clearCaughtFaces(this.game)
    this.wall = []
    this.registry.set(wallKey, this.wall)
    this.coachQueue = []
    this.passed.clear()
    if (this.isTutorial && this.devSpawn) {
      const lantern = this.level.checkpoints.filter((cp) => cp.x <= this.devSpawn!.x).at(-1)
      if (lantern) this.s.checkpoint = { ...lantern, loot: false }
    }
    this.resetLessonGuards()
    this.popups.clear()
    this.ending = this.caughtPanel = this.climbing = this.moved = false
    this.hasCaughtFace = false
    this.direction = 1
    this.thiefStep = { next: 0, variant: 0 }
    this.guardStep = { next: 0, variant: 0 }
    this.footstepGuard = -1
    this.events.once('shutdown', () => {
      this.input.keyboard?.clearCaptures()
      if (this.away) this.scene.stop('Away')
      this.sound.stopAll()
      if (this.activeCoach) this.anims.resumeAll()
    })
    this.bot = undefined
    this.last = { blinks: signals.blinkCount, head: false, talking: signals.talking }
    const map = this.make.tilemap({ key: this.mapKey })
    const tiles = map.addTilesetImage('blockout', 'blockout')!
    const ground = map.createLayer('ground', tiles)!.setCollisionByExclusion([-1]).setVisible(false)
    this.ladders = map.createLayer('ladders', tiles)!.setVisible(false)
    const lighting = drawEnvironment(this, maps[this.mapKey], level, W, H)
    const camera = this.cameras.main
    const drawLight = () => lighting.draw(camera, this.s, level)
    camera.on(Phaser.Cameras.Scene2D.Events.PRE_RENDER, drawLight)
    this.events.once('shutdown', () => camera.off(Phaser.Cameras.Scene2D.Events.PRE_RENDER, drawLight))
    this.faceMeters.clear()
    this.shownFaceMeter = undefined
    this.blinkLessons = []
    this.exhibitCue = this.add.graphics().setDepth(10.5)
    if (this.isMpTutorial) {
      const { x, y, width, height } = this.practiceStatueBounds
      const outline = this.add.rectangle(x, y, width, height).setOrigin(0).setDepth(11)
        .setStrokeStyle(1, C.gold3).setVisible(false)
      const renderOutline = () => outline.setVisible(this.waitingLesson === 'pose')
        .setAlpha(spotlightAlpha(this.time.now))
      const camera = this.cameras.main
      camera.on('prerender', renderOutline)
      this.events.once('shutdown', () => camera.off('prerender', renderOutline))
    }
    this.drawProps()
    updateFace(this.game, 'skin', this.time.now)
    this.thief = addThief(this, 0, 0, 1, this.headTexture(), this.theme)
    this.nameTag = this.add.text(0, 0, this.registry.get('thief') ?? 'The Shadow', smallText)
      .setOrigin(0.5, 1).setDepth(12)
    this.hallHintBacking = this.add.rectangle(0, 0, 28, 14, C.night0).setStrokeStyle(1, C.gold1)
    this.hint = this.add.container(0, 0, [
      this.hallHintBacking,
      this.add.triangle(0, 9, 0, 0, 6, 0, 3, 4, C.gold1)
    ]).setDepth(12).setVisible(false)
    if (this.isTutorial) {
      this.tutorialHintBacking = this.hallHintBacking
      this.tutorialHintIcons = GUARD_CHECKS.map(() => this.add.image(0, 0, artKey('icon', 'eye')).setVisible(false))
      this.hint.add(this.tutorialHintIcons)
    } else {
      this.hallHintIcons = GUARD_CHECKS.map(() => this.add.image(0, 0, artKey('icon', 'eye')).setVisible(false))
      this.hint.add(this.hallHintIcons)
    }
    if (this.mapKey === 'egypt' && !this.match) this.offerCoach('egypt')
    if (this.match || (this.mapKey === 'hall' && !this.registry.get('entrance-tip'))) {
      // Aim inward and keep multiplayer tips below the scoreboard.
      const offsetX = level.exit.x > map.widthInPixels / 2 ? -80 : 80
      const intro = this.add.text(level.exit.x + offsetX, level.exit.y - (this.match ? 48 : 76),
        `Find the real ${lootName(this.theme)}.\nBring it back here.`, {
          ...textStyle(2), align: 'center', backgroundColor: '#0e0b1a'
        }).setOrigin(0.5).setPadding(5, 3).setDepth(12)
      intro.setPosition(
        Phaser.Math.Clamp(intro.x, intro.width / 2, map.widthInPixels - intro.width / 2),
        Phaser.Math.Clamp(intro.y, intro.height / 2, map.heightInPixels - intro.height / 2)
      )
      if (!this.match) this.registry.set('entrance-tip', true)
      this.tweens.add({ targets: intro, alpha: 0, delay: 4600, duration: 500, onComplete: () => intro.destroy() })
    }

    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels)
    const start = this.devSpawn ?? level.spawn
    this.player = this.physics.add.image(start.x, start.y - 12, 'px').setDisplaySize(8, 24).setAlpha(0)
    this.player.setCollideWorldBounds(true)
    this.physics.add.collider(this.player, ground)
    const plinths = this.physics.add.staticGroup()
    for (const exhibit of level.exhibits) {
      if (exhibit.kind === 'portrait') continue
      const top = plinths.create(exhibit.x, exhibit.y - PLINTH.size.h / 2, 'px') as Phaser.Physics.Arcade.Image
      top.setDisplaySize(PLINTH.size.w, PLINTH.size.h).setAlpha(0).refreshBody()
      const body = top.body as Phaser.Physics.Arcade.StaticBody
      body.checkCollision.down = false
      body.checkCollision.left = false
      body.checkCollision.right = false
    }
    this.physics.add.collider(this.player, plinths, undefined, (playerObj, topObj) => {
      const p = (playerObj as Phaser.Physics.Arcade.Image).body as Phaser.Physics.Arcade.Body
      const t = (topObj as Phaser.Physics.Arcade.Image).body as Phaser.Physics.Arcade.StaticBody
      // Only land when the feet cross the top from above. Floor traffic can pass through.
      return !this.climbing && p.velocity.y >= 0 && p.prev.y + p.height <= t.y + 0.01
    })
    this.cameras.main.setZoom(SCALE).setBounds(0, 0, map.widthInPixels, map.heightInPixels).setBackgroundColor(C.night2)
      .startFollow(this.player, true, 0.12, 0.12)
    this.keys = this.input.keyboard!.addKeys('LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE,M,TAB') as never
    this.keys = Object.fromEntries(Object.entries(this.keys).map(([k, v]) => [k.toLowerCase(), v])) as Keys
    onMenuKey(this, (key) => { if (key === 'escape') this.openSettings() })
    this.scene.launch('Hud')
    this.feet = { x: this.player.x, y: this.player.y + 12 }
    this.drawActors(0)
    if (this.isMpTutorial) {
      const { x, y } = level.exit
      this.offerCoach('mpRace', { target: { x: x - 12, y: y - 80, width: 24, height: 80 },
        side: 'above', world: true })
    }
    this.offerCoach('intro')
    this.offerCoach('controls', { target: 'controls', side: 'above' }, '1/3')
    this.offerCoach('eyes', { target: { x: 8, y: 8, width: 71, height: 12 }, side: 'below' }, '2/3')
    this.offerCoach('suspicion', { target: { x: W - 119, y: 8, width: 90, height: 12 }, side: 'below' }, '3/3')
    this.offerCoach('settings', { target: SETTINGS_TARGET, side: 'below' })
    this.offerCoach('away')
    if (!this.match && import.meta.env.DEV && location.hash.includes('autoplay')) import('./dev/autoplay').then((m) => { this.bot = new m.Bot(level, this.isTutorial, this.mapKey === 'egypt') })
  }

  update(now: number, deltaMs: number): void {
    if (this.cameraInterruptions !== camera.interruptions) {
      this.cameraInterruptions = camera.interruptions
      this.needsBaseline = true
      this.last = { blinks: signals.blinkCount, head: false, talking: signals.talking }
    }
    if (this.needsBaseline && signals.ready && signals.head && !signals.validationCode) {
      signals.setBaseline(signals.head)
      this.needsBaseline = false
    }
    const { level } = this
    const match = this.match
    if (match?.lost || match?.lobby) { this.exitMatch(); return }
    if (match && this.s.over === 'escaped') {
      if (match.standings.some(({ id, escapedAt }) => id === match.room.playerId && escapedAt !== undefined)) {
        this.scene.stop('Settings')
        this.scene.stop('Hud')
        this.scene.start('Result', { match })
        return
      }
      if (!match.escapeRejected) return
      this.showNotice(match.escapeRejected)
      match.escapeRejected = undefined
      this.s.over = null
      this.ending = false
    }
    const priorPhases = this.s.guards.map((guard) => guard.phase)
    const time = match?.seconds ?? 0
    const rulesDelta = match ? time - this.lastMatchTime : Math.min(deltaMs, 50) / 1000
    if (match) {
      this.lastMatchTime = time
      syncMatchGuards(this.s, level, time, match.alarms)
      this.drawPeers(deltaMs)
      if (import.meta.env.DEV && location.hash.includes('guardlog')) {
        const second = Math.floor(time)
        if (second !== this.lastGuardLog) {
          this.lastGuardLog = second
          const phases = level.guards.map((g, i) => matchGuard(level.seed!, i, second, match.alarms, g.warning).phase)
          console.log(`[match] ${this.registry.get('thief')} t=${second}s guards=${phases.join(',')}`)
        }
      }
    }
    const k = this.keys
    const settings = this.scene.isActive('Settings')
    if (!this.away) {
      if (settings || this.s.over || this.caughtPanel || this.activeCoach || !cameraAway()) {
        this.awaySince = undefined
      } else {
        this.awaySince ??= now
        if (now - this.awaySince >= 1000) {
          this.openAway()
          if (!match && !this.isMpTutorial) return
        }
      }
    }
    if (!this.away && this.isMpTutorial && Phaser.Input.Keyboard.JustDown(k.tab)) { this.finishMpTutorial(); return }
    if (!this.away && this.isTutorial && Phaser.Input.Keyboard.JustDown(k.tab)) { this.startHall(); return }
    if (!this.away && !settings && Phaser.Input.Keyboard.JustDown(k.m)) toggleMute(this)
    const space = !this.away && !settings && Phaser.Input.Keyboard.JustDown(k.space)
    if (this.activeCoach && !this.away) {
      this.drawLocalHead()
      if (space) {
        this.coachQueue.shift()
        if (!this.activeCoach) {
          this.physics.world.resume()
          this.anims.resumeAll()
          this.last = { blinks: signals.blinkCount, head: signals.headOffset > 0.5, talking: signals.talking }
        }
      }
      return
    }
    const body = this.player.body as Phaser.Physics.Arcade.Body
    const previousX = this.feet.x
    this.feet = { x: body.center.x, y: body.bottom }
    const onLadder = !!this.ladders.getTileAtWorldXY(body.center.x, body.center.y)
    const ctl: Controls = settings || this.away
      ? { dir: 0, up: false, down: false, jump: false, respawn: false }
      : this.bot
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
        this.returnToCheckpoint()
      }
      this.drawActors(0); return
    }

    // movement: walk, jump, ladders
    const { dir, up, down, jump } = ctl
    if (onLadder && (up || down)) this.climbing = true
    if (!onLadder) this.climbing = false
    body.setAllowGravity(!this.away && !this.climbing)
    if (this.away) {
      body.setVelocity(0, 0)
    } else if (this.climbing) {
      body.setVelocity(dir * MOVE.speed * 0.6, ((down ? 1 : 0) - (up ? 1 : 0)) * MOVE.climb)
    } else {
      const boost = !this.bot && this.s.speed > 0 ? SPEED_MULTIPLIER : 1
      body.setVelocityX(dir * MOVE.speed * boost)
      if (jump && body.blocked.down) body.setVelocityY(-MOVE.jump)
    }
    const moving = dir !== 0 || (this.climbing ? body.velocity.y !== 0 : body.velocity.y !== 0 || (!body.blocked.down && body.deltaY() !== 0))

    const head = signals.headOffset > 0.5, talking = signals.talking
    const priorCatches = this.s.catches
    const current = guardOver(this.s, level, this.feet)
    const watching = current?.g.phase === 'watch' ? level.guards.indexOf(current.def) : -1
    const posing = !moving && !!exhibitAt(level, this.feet)
    if (watching < 0 || !posing) this.fullWatch = -1
    else if (current?.g.watchT === 0) this.fullWatch = watching
    const events = step(this.s, level, {
      x: body.center.x, y: body.bottom, moving,
      blink: signals.blinkCount !== this.last.blinks,
      eyesClosed: signals.eyesClosed,
      headMoved: head && !this.last.head,
      talkStarted: talking && !this.last.talking,
      face: topFace(signals.expression),
      canEscape: !this.isMpTutorial && (!match || time >= MIN_MATCH_SECONDS),
      away: this.away && !this.isMpTutorial,
      cameraStarting: !this.isMpTutorial && !signals.ready && !camera.message,
      reconnecting: !!camera.message,
      faceOk: facePresent(signals)
    }, rulesDelta, this.isTutorial ? tutorialRandom : undefined, this.isTutorial ? previousX : undefined)
    const gotCaught = this.s.catches !== priorCatches
    this.last = { blinks: signals.blinkCount, head, talking }
    const sounds = new Map<string, number>()
    if (this.isTutorial && !this.s.over) {
      const firstZone = level.guards[0].zone
      const inAlcove = this.feet.x >= firstZone.x + firstZone.w && this.feet.x < level.checkpoints[0].x
      const firstPhase = this.s.guards[0].phase
      const finishedWatch = this.fullWatch >= 0 && this.s.guards[this.fullWatch].phase === 'away'
      const beam = level.guards.at(-1)!.zone
      const beamEnd = beam.x + beam.w
      const crossedInvisible = previousX < beamEnd && this.feet.x >= beamEnd && this.s.invisibility > 0
      const passed = crossedInvisible ? level.guards.length - 1
        : inAlcove && firstPhase !== 'away' ? 0 : finishedWatch ? this.fullWatch : -1
      if (passed >= 0 && !this.passed.has(passed)) {
        this.passed.add(passed)
        sounds.set('checkpoint', eventVolumes.checkpoint)
      }
    }
    for (const event of events) {
      const icon = eventIcons[event]
      if (icon) this.showPopup(icon)
      if (match && event === 'doubleTake') this.showPopup('suspicion')
      if (event in eventVolumes) sounds.set(event, eventVolumes[event as keyof typeof eventVolumes])
      if (event === 'fake') {
        const fake = [...this.s.openedFakes].at(-1)!
        sounds.set('ui', 0.35)
        if (match || this.registry.get('coach-seen-fake')) this.showNotice(fakeCopy(this.theme))
        this.offerCoach('fake', { world: true, side: 'above', target: {
          x: fake.x - GOLDEN_PAINTING.size.w / 2, y: fake.y - GOLDEN_PAINTING.size.h,
          width: GOLDEN_PAINTING.size.w, height: GOLDEN_PAINTING.size.h
        } })
      }
      if (event === 'coin') sounds.set('checkpoint', 0.25)
      if (event === 'heart' || event === 'speed' || event === 'invisibility') {
        sounds.set('checkpoint', 0.32)
        const target = event === 'heart' ? HEART_TARGET
          : { ...EFFECT_TARGET, x: EFFECT_TARGET.x + (event === 'speed' ? 0 : 32) }
        this.offerCoach(event, { side: 'below', target })
        if (event === 'heart') this.offerCoach('heartsHeld', { side: 'below', target: HEART_TARGET })
      }
      if (event === 'heartUsed') {
        sounds.set('caught', 0.15)
        this.recordCaughtFace()
        this.resetLessonGuards()
        this.showNotice('Your heart saved you.\nKeep going!')
      }
    }
    const over = this.s.invisibility > 0 ? undefined : guardOver(this.s, level, this.feet)
    const position = { x: body.center.x, y: body.bottom }
    if (!level.shadows.some((shadow) => inRect(shadow, position))) {
      level.guards.forEach((guard, i) => {
        const phase = this.s.guards[i].phase
        if (phase === priorPhases[i] || !inRect(guard.zone, position)) return
        if (phase === 'warn') sounds.set('hm', 0.35)
        if (phase === 'watch') sounds.set('freeze', 0.29)
        if (phase === 'away') sounds.set('allClear', 0.28)
      })
    }
    const walking = !this.climbing && body.blocked.down && dir !== 0 && !body.blocked[dir > 0 ? 'right' : 'left']
    if (!this.s.over) {
      this.moved ||= walking || this.climbing && body.velocity.y !== 0 || jump && body.velocity.y < 0
      if (walking) this.queueStep(sounds, 'step', this.thiefStep, 300, 0.17)
    }
    const roomGuard = over ?? guardOver(this.s, level, this.feet, true)
    let nearest = 320, source = -1
    if (!this.s.over) {
      for (let i = 0; i < level.guards.length; i++) {
        const guard = level.guards[i]
        if ((roomGuard && guard !== roomGuard.def) || this.s.guards[i].phase !== 'away') continue
        const distance = Math.hypot(guard.x - this.feet.x, 2 * (guard.y - this.feet.y))
        if (distance < nearest) { nearest = distance; source = i }
      }
    }
    if (source !== this.footstepGuard) {
      for (let i = 1; i <= 3; i++) this.sound.stopByKey(`guardStep-${i}`)
      this.footstepGuard = source
    }
    if (source >= 0) this.queueStep(sounds, 'guardStep', this.guardStep, 650, 0.24 * (1 - nearest / 320))
    if (!this.away) this.updateMpLesson(posing, events)
    const relayImmediately = gotCaught || events.some((event) =>
      event === 'coin' || event === 'loot' || event === 'checkpoint' || event === 'heart')
    this.drawActors(dir, moving, relayImmediately)
    if (gotCaught) match?.send({ type: 'caught' })
    const zoom = SCALE * (over?.g.phase === 'watch' ? (this.isTutorial ? 1.34 : 1.8) : over?.g.phase === 'warn' ? 1.25 : 1)
    const cam = this.cameras.main
    cam.setZoom(cam.zoom + (zoom - cam.zoom) * Math.min(1, deltaMs / 200))

    if (this.s.over && !this.ending) {
      this.ending = true
      if (this.isTutorial && this.s.over === 'escaped') {
        console.log(`[tutorial] FINISHED in ${this.s.time.toFixed(1)} s, caught ${this.s.catches}x, lessons ${this.passed.size}/${level.guards.length}`)
        this.startHall()
      } else if (this.s.over === 'escaped') {
        body.setVelocity(0, 0)
        if (match) match.send({ type: 'escaped' })
        else {
          console.log(`[run] ESCAPED in ${this.s.time.toFixed(1)} s, caught ${this.s.catches}x`)
          this.time.delayedCall(300, () => {
            this.scene.stop('Settings')
            this.scene.stop('Hud')
            this.scene.start('Result', { ...this.s, map: this.mapKey })
          })
        }
      } else {
        sounds.set('caught', 0.15)
        this.recordCaughtFace()
        this.time.delayedCall(900, () => { this.caughtPanel = true })
      }
    }
    for (const [key, volume] of sounds) playSound(this, key, volume)
  }

  private showNotice(text: string): void {
    this.notice = { text, until: this.time.now + 2300 }
  }

  headTexture(): string {
    return localHeadTexture()
  }

  private drawLocalHead(look?: 'statue' | 'portrait'): void {
    updateFace(this.game, look === 'statue' ? 'stone' : look === 'portrait' ? 'paint' : 'skin', this.time.now)
    const head = this.headTexture()
    if (this.thief.face.texture.key !== head) this.thief.face.setTexture(head).setDisplaySize(HEAD_W, HEAD_H)
  }

  private recordCaughtFace(): void {
    this.hasCaughtFace = this.headTexture() === 'face'
    if (!this.hasCaughtFace) return
    const snapshot = snapshotFace()
    const texture = this.textures.exists('caughtcam')
      ? this.textures.get('caughtcam') as Phaser.Textures.CanvasTexture
      : this.textures.createCanvas('caughtcam', snapshot.width, snapshot.height)!
    const ctx = texture.getContext()
    ctx.clearRect(0, 0, texture.width, texture.height)
    ctx.drawImage(snapshot, 0, 0)
    texture.refresh()
    if (this.wall.length < 12) this.wall.push({ canvas: snapshot, caption: this.s.reason.split('\n')[0] })
  }

  private pauseWithHud(): void {
    this.cameras.main.stopFollow()
    this.scene.pause()
    this.scene.pause('Hud')
  }

  private openAway(): void {
    this.away = true
    if (!this.match && !this.isMpTutorial) this.pauseWithHud()
    this.scene.launch('Away')
  }

  resumeAfterAway(): void {
    this.away = false
    this.awaySince = undefined
    if (!this.match && !this.isMpTutorial) {
      this.resumeAfterSettings()
      this.scene.resume('Hud')
      this.scene.resume()
    } else {
      this.input.keyboard!.resetKeys()
      if (this.activeCoach) {
        this.physics.world.pause()
        this.anims.pauseAll()
      }
    }
  }

  openSettings(): void {
    if (!this.scene.isActive() || this.away || this.scene.isActive('Settings')) return
    this.awaySince = undefined
    if (!this.match) this.pauseWithHud()
    this.scene.launch('Settings', { from: 'Heist' })
  }

  exitMatch(leave = false): void {
    const match = this.match!
    if (leave) match.leave()
    endFaceSession(this.game)
    this.scene.stop('Settings')
    this.scene.stop('Hud')
    this.scene.start('Multiplayer', {
      match: !leave && !match.lost ? match : undefined,
      status: !leave && match.lost ? 'Connection lost.' : ''
    })
  }

  resumeAfterSettings(): void {
    this.input.keyboard!.resetKeys()
    this.last = { blinks: signals.blinkCount, head: signals.headOffset > 0.5, talking: signals.talking }
    const camera = this.cameras.main
    const { scrollX, scrollY } = camera
    camera.startFollow(this.player, true, 0.12, 0.12).setScroll(scrollX, scrollY)
  }

  private startHall(): void {
    setTutorialDone(this, true)
    this.scene.stop('Hud')
    if (this.returnToMultiplayer) {
      endFaceSession(this.game)
      openMultiplayer(this)
    } else this.scene.restart({ map: 'hall' })
  }

  shopTargets(): ShopTarget[] {
    const match = this.match
    if (!match) return [{ id: 'friend', name: PRACTICE_THIEF, leader: true, busy: false }]
    return match.room.players.filter(({ id }) => id !== match.room.playerId && !match.left.has(id) &&
      !match.standings.some((row) => row.id === id && row.escapedAt !== undefined)).map(({ id, name }) => ({
      id, name, leader: id === match.leaderId,
      busy: (match.distractedUntil.get(id) ?? 0) > match.now
    }))
  }

  shopBlocked(): boolean {
    return this.away || !!this.s.over || !!this.activeCoach || this.scene.isActive('Settings') ||
      (this.isMpTutorial && this.lesson !== 'shop')
  }

  shopPicked(): void {
    if (this.isMpTutorial) this.offerCoach('mpTarget', { target: { ...SHOP_ROWS, height: 16 }, side: 'above' })
  }

  shopSend(kind: Distraction, target: ShopTarget): void {
    if (this.match) {
      this.match.send({ type: 'distract', targetId: target.id, kind })
      return
    }
    this.s.coins -= priceFor(kind, target.leader)
    this.practiceLog.push({ text: `You sent a ${kind} to ${PRACTICE_THIEF}`, at: this.roomLogNow })
    this.offerCoach('mpLog', { target: { ...roomLogBounds(2), height: LOG_LINE_HEIGHT }, side: 'below' })
    this.showNotice(`Sent ${kind} to Night Cat!`)
    this.lesson = 'sending'
    this.s.guards[0].phase = 'away'
    const practice = this.level.exhibits[1]
    const y = practice.y - PLINTH.size.h - BODY_H - HEAD_H - 17
    const icon = this.add.image(practice.x, y, artKey('distractionIcon', kind)).setDepth(13)
    this.tweens.add({ targets: icon, y: y - 14, alpha: 0, delay: 350, duration: 750,
      onComplete: () => {
        icon.destroy()
        this.lesson = 'pose'
        this.offerCoach('mpPose', { target: this.practiceStatueBounds,
          side: 'above', world: true })
      }
    })
  }

  private updateMpLesson(posing: boolean, events: Event[]): void {
    if (!this.isMpTutorial || this.s.over) return
    const guard = this.s.guards[0]
    if (this.lesson === 'coins' && events.includes('coin')) {
      this.offerCoach('mpCoins', { target: SHOP_BOARD, side: 'below' })
      if (this.s.coins >= priceFor('pigeon', true)) {
        this.lesson = 'shop'
        guard.phase = 'watch'
        this.offerCoach('mpLeader', { target: { ...SHOP_BOARD, y: SHOP_BOARD.y + 14, height: 14 }, side: 'below' })
        this.offerCoach('mpShop', { target: SHOP_BOARD, side: 'below' })
      }
    } else if (this.lesson === 'pose' && posing && exhibitAt(this.level, this.feet) === this.level.exhibits[0]) {
      guard.phase = 'watch'
      guard.phaseLeft = 2.4
      this.lesson = 'receive'
      this.lessonIncoming = { kind: 'spider', from: 'Night Cat', expiresAt: this.distractionNow + DISTRACTION_MS }
      this.practiceLog.push({ text: 'Night Cat sent a spider to You', at: this.roomLogNow })
      this.offerCoach('mpFair', { target: { x: W / 2 - 90, y: 25, width: 180, height: 16 }, side: 'below' })
    } else if (this.lesson === 'receive' && guard.phase === 'away') {
      this.lesson = 'done'
      this.offerCoach('mpNoPause', { target: SETTINGS_TARGET, side: 'below' })
      this.offerCoach('mpFace')
      this.offerCoach('mpItems')
    } else if (this.lesson === 'done') {
      this.finishMpTutorial()
    }
  }

  private finishMpTutorial(): void {
    setTutorialDone(this, true, true)
    endFaceSession(this.game)
    this.scene.stop('Settings')
    this.scene.stop('Hud')
    this.scene.start('Multiplayer', {})
  }

  private offerCoach(id: CoachId, anchor?: CoachAnchor, step?: string): void {
    if (this.match) return
    if (this.isMpTutorial && !id.startsWith('mp')) return
    const hallLesson = !['intro', 'controls', 'eyes', 'suspicion', 'settings', 'away', 'guard', 'face', 'stand'].includes(id)
    if (import.meta.env.DEV && location.hash.includes('autoplay')) return
    if ((!this.isTutorial && !hallLesson) || this.registry.get(`coach-seen-${id}`)) return
    this.registry.set(`coach-seen-${id}`, true)
    if (!this.activeCoach && !this.away) {
      this.physics.world.pause()
      this.anims.pauseAll()
    }
    this.coachQueue.push({ id, anchor, step })
  }

  private returnToCheckpoint(): void {
    const at = respawn(this.s, this.level, undefined, this.isTutorial)
    const body = this.player.body as Phaser.Physics.Arcade.Body
    body.reset(at.x, at.y - 12)
    this.feet = { x: at.x, y: at.y }
    this.resetLessonGuards()
    if (this.isMpTutorial) {
      this.s.guards[0].phase = this.lesson === 'shop' ? 'watch' : 'away'
      this.s.guards[0].phaseLeft = Infinity
      if (this.lesson === 'receive') this.lesson = 'pose'
    }
    this.caughtPanel = this.ending = this.climbing = false
    this.last = { blinks: signals.blinkCount, head: signals.headOffset > 0.5, talking: signals.talking }
    this.popups.forEach((popup) => popup.view.destroy())
    this.popups.clear()
  }

  private resetLessonGuards(): void {
    this.fullWatch = -1
    if (!this.isTutorial) return
    const index = this.level.checkpoints.findIndex((c) => c.x === this.s.checkpoint.x && c.y === this.s.checkpoint.y) + 1
    this.s.guards.forEach((guard, i) => { guard.phaseLeft = i === index && index > 0 ? LESSON_AWAY : Infinity })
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

  private drawPeers(deltaMs: number): void {
    const match = this.match!
    const now = performance.now()
    for (const { id, name } of match.room.players) {
      if (id === match.room.playerId) continue
      let peer = this.peers.get(id)
      if (match.left.has(id) || match.standings.some((row) => row.id === id && row.escapedAt !== undefined)) {
        peer?.thief.container.destroy()
        peer?.tag.destroy()
        this.peers.delete(id)
        if (match.left.has(id) && !this.reportedLeft.has(id)) {
          this.reportedLeft.add(id)
          this.showNotice(`${name} left the room.`)
        }
        continue
      }
      const face = latestFaceTexture(this.game, id, now)
      const state = match.thieves.get(id)
      if (!state) continue
      if (!peer) {
        const thief = addThief(this, state.x, state.y, 1, artKey('stoneHead'), this.theme)
        thief.container.setDepth(10)
        const tag = this.add.text(0, 0, name, smallText).setOrigin(0.5, 1).setDepth(12)
        peer = { thief, tag, caught: state.caught }
        this.peers.set(id, peer)
      }
      const { thief, tag } = peer
      const stand = state.frozen ? exhibitAt(this.level, state) : undefined
      const special = stand?.kind === 'mummy' || stand?.kind === 'armour' ? stand.kind : undefined
      const look = stand?.kind === 'portrait' ? 'portrait' : stand ? 'statue' : 'thief'
      const nextX = stand?.x ?? state.x
      const nextY = stand ? stand.y - (stand.kind === 'portrait' ? 13 : PLINTH.size.h) : state.y
      const snap = peer.caught && !state.caught || Math.hypot(nextX - thief.container.x, nextY - thief.container.y) > 80
      const blend = snap ? 1 : 1 - Math.exp(-deltaMs / 65)
      peer.caught = state.caught
      const x = Phaser.Math.Linear(thief.container.x, nextX, blend)
      const y = Phaser.Math.Linear(thief.container.y, nextY, blend)
      thief.container.setPosition(x, y).setVisible(!special).setAlpha(state.caught ? 0.55 : 1)
      thief.body.setFlipX(state.facing < 0).play(animKey(look, stand || state.caught ? 'idle' : state.anim), true)
      const texture = face ?? this.textures.get(artKey('stoneHead'))
      if (thief.face.texture !== texture) thief.face.setTexture(texture.key).setDisplaySize(HEAD_W, HEAD_H)
      if (!face && look === 'portrait') thief.face.setTint(C.gold1)
      else thief.face.clearTint()
      thief.beanie.setVisible(!stand).setFlipX(state.facing < 0)
      thief.painting.setVisible(state.loot && !stand).setX(state.facing * 4)
      const height = special ? SPECIAL_EXHIBITS[special].size.h : BODY_H + HEAD_H
      tag.setPosition(Math.round(x), Math.round(y) - height - 5)
    }
  }

  private drawProps(): void {
    const { level } = this
    for (const exhibit of level.exhibits) {
      const stand = exhibit.kind !== 'portrait'
      const set = stand ? PLINTH : PORTRAIT_FRAME
      const x = exhibit.x - set.size.w / 2
      const y = exhibit.y - (stand ? set.size.h : portraitHeight)
      this.add.image(x, y, themeArt(this.theme, stand ? 'plinth' : 'tallPortrait')).setOrigin(0)
      const special = exhibit.kind === 'mummy' || exhibit.kind === 'armour' ? exhibit.kind : undefined
      if (special) this.add.image(exhibit.x, y, artKey(special)).setOrigin(0.5, 1)
      const checksFace = !!exhibit.face && level.guards.some((guard) =>
        inRect(guard.zone, exhibit) && (guard.checks ?? GUARD_CHECKS).includes('face'))
      const plaqueX = x + set.plaqueSlot.x
      const plaqueY = y + (stand ? set.plaqueSlot.y : portraitPlaqueY)
      if (special) {
        this.add.image(plaqueX + 4, plaqueY + 4, artKey('icon', special === 'mummy' ? 'shutEyes' : 'helmet'))
      } else if (exhibit.face && (!this.isTutorial || checksFace)) {
        this.add.image(plaqueX, plaqueY, artKey('plaqueFaces', exhibit.face)).setOrigin(0)
      }
      if (checksFace) {
        const fill = this.add.rectangle(1, 1, 0, 3, C.gold2).setOrigin(0)
        const view = this.add.container(plaqueX + 8, plaqueY + 1, [
          this.add.rectangle(0, 0, 14, 5, C.night0).setOrigin(0).setStrokeStyle(1, C.gold1),
          fill
        ]).setDepth(11).setVisible(false)
        this.faceMeters.set(exhibit, { view, fill })
      }
    }
    // Dress the open floor beside selected exhibits, clear of plaques and ledges.
    for (const x of this.mapKey !== 'hall' ? [] : [280, 440, 424, 888]) {
      const exhibit = level.exhibits.find((item) => item.x === x)!
      const left = exhibit.x + 20
      this.add.image(left, exhibit.y - 12, artKey('ropeSegment')).setOrigin(0)
      for (const post of [left, left + 15]) this.add.image(post, exhibit.y, artKey('ropePost')).setOrigin(0.5, 1)
    }
    this.painting = level.painting && this.add.image(level.painting.x, level.painting.y, themeArt(this.theme, 'loot')).setOrigin(0.5, 1)
    this.fakeFrames = (level.fakes ?? []).map(({ x, y }) =>
      this.add.image(x, y, themeArt(this.theme, 'loot')).setOrigin(0.5, 1))
    this.pickupIcons = (level.pickups ?? []).map(({ x, y, kind }) => {
      const icon = this.add.sprite(x, y - 11, kind === 'coin' ? artKey('coin', 'face') : artKey('icon', kind)).setDepth(10)
      if (kind === 'coin') icon.play(animKey('coin', 'spin'))
      return icon
    })
    if (level.entrances || this.isMpTutorial) {
      this.add.text(level.exit.x, level.exit.y - 66, 'Your exit', smallText)
        .setOrigin(0.5, 1).setDepth(11)
    }
    this.checkpoints = level.checkpoints.map(({ x, y }) =>
      this.add.sprite(x, y, artKey('checkpoint', 'off0')).setOrigin(0.5, 1).setDepth(this.isTutorial ? 11 : 0))
    if (this.isTutorial) {
      for (const guard of level.guards) {
        const icons = (guard.checks ?? GUARD_CHECKS).map((check) => lessonIcons[check])
        if (icons.length === 0) continue
        const y = guard.y - GUARD.size.h - 23
        this.add.rectangle(guard.x, y, icons.length * 12 + 3, 13, C.night0).setStrokeStyle(1, C.night5).setDepth(11)
        icons.forEach((icon, i) => {
          const image = this.add.image(guard.x + (i - (icons.length - 1) / 2) * 12, y, artKey('icon', icon)).setDepth(11)
          if (icon === 'eye') this.blinkLessons.push(image)
        })
      }
    }
    this.guards = level.guards.map(({ x, y }) => ({
      sprite: this.add.sprite(x, y, artKey('guard', 'stand')).setOrigin(0.5, 1),
      bang: this.add.image(x, y - GUARD.size.h - 7, artKey('icon', 'bang')).setScale(1.5).setDepth(11)
    }))
  }

  private drawActors(dir: number, moving = false, relayImmediately = false): void {
    const { s, level } = this
    const body = this.player.body as Phaser.Physics.Arcade.Body
    const blinkTexture = artKey('icon', blinkIconAt(this.time.now))
    for (const image of this.blinkLessons) {
      if (image.texture.key !== blinkTexture) image.setTexture(blinkTexture)
    }
    this.checkpoints.forEach((sprite, i) => {
      const c = level.checkpoints[i]
      const on = c.x === s.checkpoint.x && c.y === s.checkpoint.y
      sprite.play(animKey('checkpoint', on ? 'on' : 'off'), true)
    })
    this.painting?.setVisible(!s.loot)
    this.fakeFrames.forEach((frame, i) => {
      if (s.openedFakes.has(level.fakes![i])) frame.setTexture(themeArt(this.theme, 'emptyLoot'))
    })
    this.pickupIcons.forEach((icon, i) => {
      const pickup = level.pickups![i]
      const wave = Math.sin(s.time * 5 + i)
      icon.setVisible(!s.usedPickups.has(pickup)).setY(pickup.y - 11 + Math.round(wave * 2)).setAlpha(0.87 + wave * 0.13)
    })
    this.guards.forEach(({ sprite, bang }, i) => {
      const def = level.guards[i], guard = s.guards[i]
      const facing = guard.phase === 'away' ? -def.facing : def.facing
      const anim = guard.phase === 'warn' ? 'turn' : guard.phase === 'watch' ? 'watch' : 'stand'
      sprite.setFlipX(facing < 0).play(animKey('guard', anim), true)
      bang.setVisible(guard.phase === 'warn')
    })

    const feet = { x: body.center.x, y: body.bottom }
    const room = s.invisibility > 0 ? undefined : guardOver(s, level, feet)
    const phase = room?.g.phase
    const ex = exhibitAt(level, feet)
    if ((ex?.kind === 'mummy' || ex?.kind === 'armour') && body.blocked.down && !s.over) {
      const { size } = SPECIAL_EXHIBITS[ex.kind]
      this.offerCoach(ex.kind, {
        target: { x: ex.x - PLINTH.size.w / 2, y: ex.y - PLINTH.size.h - size.h,
          width: PLINTH.size.w, height: PLINTH.size.h + size.h },
        side: 'right', world: true
      })
    }
    const meterExhibit = ex && !s.over && this.faceMeters.has(ex) ? ex : undefined
    if (this.shownFaceMeter !== meterExhibit) {
      if (this.shownFaceMeter) this.faceMeters.get(this.shownFaceMeter)!.view.setVisible(false)
      this.shownFaceMeter = meterExhibit
    }
    if (meterExhibit?.face) {
      const { view, fill } = this.faceMeters.get(meterExhibit)!
      const progress = Phaser.Math.Clamp(signals.expression[meterExhibit.face] / TUNE.exprThreshold, 0, 1)
      const matched = topFace(signals.expression) === meterExhibit.face
      view.setVisible(true)
      fill.setSize(Math.round(12 * progress), 3).setFillStyle(matched ? matchGreen : C.gold2)
      this.offerCoach('face', { target: { x: view.x - 8, y: view.y - 1, width: 22, height: 7 }, side: 'above', world: true })
    }
    const movedCaught = s.over === 'caught' && s.reason === MOVED_IN_LIGHT
    const disguise = !movedCaught && !moving && body.blocked.down ? ex : undefined
    const specialDisguise = disguise?.kind === 'mummy' || disguise?.kind === 'armour' ? disguise.kind : undefined
    this.exhibitCue.clear()
    if (disguise && !s.over) {
      const stand = disguise.kind !== 'portrait'
      const w = stand ? PLINTH.size.w : PORTRAIT_FRAME.size.w
      const h = specialDisguise ? PLINTH.size.h + SPECIAL_EXHIBITS[specialDisguise].size.h
        : stand ? PLINTH.size.h : portraitHeight
      const left = disguise.x - w / 2
      const top = disguise.y - h
      if (disguise.kind === 'statue') {
        this.exhibitCue.fillStyle(C.gold2, 0.22).fillRect(left, top, w, h)
        this.exhibitCue.fillStyle(C.gold3, 0.9).fillRect(left + 1, top, w - 2, 1)
        this.offerCoach('stand', { target: { x: left, y: top, width: w, height: h }, side: 'right', world: true })
      }
      this.exhibitCue.lineStyle(1, C.gold3, 0.95).strokeRect(left - 0.5, top - 0.5, w + 1, h + 1)
    }
    const look = disguise?.kind === 'statue' || disguise?.kind === 'portrait' ? disguise.kind : undefined
    if (dir) this.direction = dir
    const x = disguise?.x ?? Math.round(feet.x)
    const y = disguise ? disguise.y - (look === 'statue' ? PLINTH.size.h : 13) : Math.round(feet.y)
    const anim = look || s.over === 'caught' ? 'idle'
      : this.climbing ? 'climb'
      : !body.blocked.down || body.velocity.y < 0 ? 'jump'
      : dir ? 'walk' : 'idle'
    this.match?.sendState({
      x: feet.x, y: feet.y, facing: this.direction < 0 ? -1 : 1, anim, frozen: !!disguise,
      suspicion: Math.round(s.sus), loot: s.loot, caught: s.over === 'caught', coins: this.shopCoins
    }, relayImmediately || s.over === 'escaped')
    this.thief.body.setFlipX(this.direction < 0).play(animKey(look ?? 'thief', anim), true)
    this.thief.painting.setVisible(s.loot && !look).setX(this.direction * (this.climbing ? -4 : 4)).setY(anim === 'jump' ? -9 : -10)
    this.thief.container.setPosition(x, y).setVisible(!specialDisguise).setAlpha(s.invisibility > 0 ? 0.42 : 1)
    if (s.speed > 0) this.thief.body.setTint(C.gold3)
    else this.thief.body.clearTint()
    this.thief.beanie.setVisible(!look).setFlipX(this.direction < 0)
    this.drawLocalHead(look)
    if (s.over !== 'escaped') this.match?.sendFace(this.registry.get(shareFaceKey) === true)
    const crown = y - BODY_H - HEAD_H
    this.distractionCrown = { x, y: specialDisguise && disguise ? disguise.y - PLINTH.size.h - SPECIAL_EXHIBITS[specialDisguise].size.h : crown }
    this.nameTag.setPosition(x, crown - 5).setVisible(!disguise && s.over !== 'caught')

    const checks = room?.def.checks ?? GUARD_CHECKS
    const textures: string[] = []
    if (!this.isTutorial && ex && phase && phase !== 'away' && !s.over) {
      if (ex.kind === 'mummy') textures.push(artKey('icon', 'shutEyes'))
      if (ex.face && checks.includes('face')) textures.push(artKey('plaqueFaces', ex.face))
      if (ex.face && checks.includes('blink')) textures.push(blinkTexture)
      if (ex.kind === 'armour' || checks.includes('head')) textures.push(artKey('icon', 'head'))
      if (checks.includes('talk')) textures.push(artKey('icon', 'speech'))
    }
    const showHint = textures.length > 0
    this.hint.setVisible(!!showHint)
    if (showHint && ex) {
      this.nameTag.setVisible(false)
      const height = ex.kind === 'portrait' ? portraitHeight
        : PLINTH.size.h + (ex.kind === 'statue' ? BODY_H + HEAD_H : SPECIAL_EXHIBITS[ex.kind].size.h)
      this.hint.setPosition(ex.x, ex.y - height - 12)
      this.hallHintBacking.setSize(textures.length * 12 + 4, 14)
      this.hallHintIcons.forEach((image, i) => {
        image.setVisible(!!textures[i])
        if (textures[i]) image.setX((i - (textures.length - 1) / 2) * 12).setTexture(textures[i])
      })
    }
    if (this.match) {
      const bubble = this.guardBubble
      const placed = this.nameTag.visible ? [this.nameTag.getBounds()] : []
      for (const { tag } of this.peers.values()) {
        const bounds = tag.getBounds()
        for (const above of placed.sort((a, b) => b.top - a.top)) {
          if (Phaser.Geom.Intersects.RectangleToRectangle(bounds, above)) {
            bounds.y = above.top - Math.max(8, bounds.height + 1)
          }
        }
        // Check again after lifting the tag into its final row.
        const visible = !bubble || !Phaser.Geom.Intersects.RectangleToRectangle(bounds, bubble)
        tag.setY(bounds.bottom).setVisible(visible)
        if (visible) placed.push(bounds)
      }
    }
    if (this.isTutorial && !s.over) {
      const room = guardOver(s, level, feet, true)
      const checks = room?.g.phase === 'warn' ? room.def.checks ?? GUARD_CHECKS : []
      if (checks.length) {
        const width = checks.length * 12 + 4
        this.hint.setPosition(x, crown - 20).setVisible(true)
        this.nameTag.setVisible(false)
        this.tutorialHintBacking.setSize(width, 14)
        this.tutorialHintIcons.forEach((image, i) => {
          const check = checks[i]
          image.setVisible(!!check)
          if (check) image.setX((i - (checks.length - 1) / 2) * 12)
            .setTexture(check === 'blink' ? blinkTexture : artKey('icon', lessonIcons[check]))
        })
        this.offerCoach('guard', { target: { x: x - width / 2, y: this.hint.y - 7, width, height: 20 }, side: 'right', world: true })
      }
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
  private monitor!: Phaser.GameObjects.Container
  private monitorFace!: Phaser.GameObjects.Image
  private rec!: Phaser.GameObjects.Arc
  private caught!: Phaser.GameObjects.Container
  private caughtCam!: Phaser.GameObjects.Image
  private reason!: Phaser.GameObjects.Text
  private droppedLoot!: Phaser.GameObjects.Text
  private controls!: Phaser.GameObjects.Text
  private notice!: Phaser.GameObjects.Text
  private renderDistraction?: ReturnType<typeof distractionView>
  private shop?: ReturnType<typeof distractionShop>
  private hearts!: Phaser.GameObjects.Container
  private effects: { time: Phaser.GameObjects.Text; view: Phaser.GameObjects.Container }[] = []
  private board: {
    id: string; name: Phaser.GameObjects.Text; paint: Phaser.GameObjects.Image
    coins: Phaser.GameObjects.Text; flash: Phaser.GameObjects.Text; star: Phaser.GameObjects.Text
  }[] = []

  constructor() { super('Hud') }

  create(): void {
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    const heist = this.scene.get('Heist') as Heist
    const shopping = !!heist.match || heist.isMpTutorial
    this.shop = shopping ? distractionShop(this, smallText, () => heist.shopCoins, () => heist.shopTargets(),
      (kind, target) => heist.shopSend(kind, target), () => heist.shopPicked(), () => heist.shopBlocked()) : undefined
    this.renderDistraction = shopping ? distractionView(this, W, H, smallText) : undefined
    this.g = this.add.graphics().setDepth(16)
    this.eye = this.add.image(14, 14, artKey('icon', 'eye')).setDepth(16)
    this.add.image(W - 35, 14, artKey('icon', 'suspicion')).setDepth(16)
    const gear = this.add.rectangle(W - 14, 14, 18, 18, C.night1)
      .setStrokeStyle(1, C.night5).setDepth(101).setInteractive({ useHandCursor: true })
    this.add.image(W - 14, 14, artKey('icon', 'gear')).setDepth(102)
    gear.on('pointerover', () => gear.setStrokeStyle(1, C.gold2))
      .on('pointerout', () => gear.setStrokeStyle(1, C.night5))
      .on('pointerdown', () => (this.scene.get('Heist') as Heist).openSettings())
    this.title = this.add.text(W / 2, 5, 'FREEZE', { ...textStyle(5), color: '#fff0a0', strokeThickness: 2 })
      .setOrigin(0.5, 0).setDepth(15)
    this.monitorFace = this.add.image(2, 2, heist.headTexture()).setOrigin(0).setDisplaySize(MONITOR_W, MONITOR_H)
    this.monitor = this.add.container(8, H - MONITOR_H - 31, [
      this.add.rectangle(0, 0, MONITOR_W + 4, MONITOR_H + 4, C.night3).setOrigin(0),
      this.add.rectangle(2, 2, MONITOR_W, MONITOR_H, C.night0).setOrigin(0),
      this.monitorFace
    ]).setDepth(15).setVisible(false)
    this.rec = this.add.circle(7, 7, 2, C.red2)
    this.monitor.add(this.rec)
    this.controls = this.add.text(W / 2, H - 3,
      'Move  A D / Left Right    Jump  Space / W / Up    Climb  W S / Up Down    Sound on/off  M' + (heist.match ? '    Shop  Q' : '') +
      (usingCamera ? '' : '\nBlink  B    Close eyes  Hold E    Turn head  H    Talk  T    Blank  1    Smile  2    Scream  3    Lose face  Hold V'), {
        ...smallText, align: 'center', color: '#9ec0e8', backgroundColor: '#0e0b1a'
      }).setOrigin(0.5, 1).setPadding(4, 2)
    const players = heist.match?.room.players ?? (heist.isMpTutorial ? [
      { id: 'you', name: this.registry.get('thief') ?? 'You' }, { id: 'friend', name: PRACTICE_THIEF }
    ] : [])
    this.board = players.map(({ id, name }, index) => {
      const x = SHOP_BOARD.x, y = 29 + index * 14
      this.add.rectangle(x, y, SHOP_BOARD.width, 13, C.night0, 0.92).setOrigin(0, 0.5).setStrokeStyle(1, C.night4)
        .setDepth(15).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.shop?.open())
      const label = this.add.text(x + 4, y, name, smallText).setOrigin(0, 0.5).setDepth(15)
      if (label.width > 60) label.setScale(60 / label.width)
      const star = this.add.text(x + 69, y, LEADER_STAR, { ...smallText, ...LEADER_STYLE })
        .setOrigin(0.5).setDepth(15).setVisible(false)
      const flash = this.add.text(x + 76, y, '', smallText).setOrigin(0, 0.5).setDepth(15)
      const paint = this.add.image(x + 109, y, themeArt(heist.theme, 'carriedLoot')).setDisplaySize(9, 10).setDepth(15).setVisible(false)
      this.add.image(x + 122, y, artKey('coinHud')).setDepth(15)
      const coins = this.add.text(x + 138, y, '0', smallText).setOrigin(1, 0.5).setDepth(15)
      return { id, name: label, flash, paint, coins, star }
    })
    this.notice = this.add.text(W / 2, 51, '', {
      ...smallText, align: 'center', backgroundColor: '#0e0b1a'
    }).setPadding(6, 4).setOrigin(0.5).setDepth(15).setVisible(false)
    const pill = (x: number, width: number, icon: Icon, time: Phaser.GameObjects.Text) =>
      this.add.container(x, HEART_TARGET.y, [
        this.add.rectangle(0, 0, width, 13, C.night0).setOrigin(0).setStrokeStyle(1, C.night5),
        this.add.image(7, 6, artKey('icon', icon)), time
      ])
    this.hearts = pill(HEART_TARGET.x, HEART_TARGET.width, 'heart', this.add.text(15, 2, '1', smallText)).setVisible(false)
    this.effects = (['speed', 'invisibility'] as const).map((kind, i) => {
      const time = this.add.text(14, 2, '', smallText)
      return { time, view: pill(EFFECT_TARGET.x + i * 32, 29, kind, time).setVisible(false) }
    })
    let mark: CoachMark | undefined
    let overlay: ReturnType<typeof coach> | undefined
    const syncCoach = () => {
      const current = heist.away ? undefined : heist.activeCoach
      if (mark !== current) {
        overlay?.destroy()
        mark = current
        overlay = mark && coach(this, { width: W, height: H }, coachCopy(heist.theme)[mark.id], smallText, mark.step)
      }
    }
    const project = ({ x, y }: Pt): Pt => {
      const camera = heist.cameras.main
      const zoom = camera.zoom / SCALE
      return { x: W / 2 + (x - camera.midPoint.x) * zoom, y: H / 2 + (y - camera.midPoint.y) * zoom }
    }
    const feed = roomLogBounds(players.length)
    const lessonBanner = heist.isMpTutorial ? this.add.text(W / 2, 51, '', {
      ...smallText, align: 'center', color: hex(C.gold3), backgroundColor: '#0e0b1a'
    }).setPadding(6, 4).setOrigin(0.5).setDepth(15).setVisible(false) : undefined
    const boardOutline = lessonBanner && this.add.rectangle(SHOP_BOARD.x - 1, SHOP_BOARD.y - 1,
      SHOP_BOARD.width + 2, SHOP_BOARD.height + 2).setOrigin(0).setStrokeStyle(1, C.gold3).setDepth(16).setVisible(false)
    const logRows = shopping ? Array.from({ length: 3 }, () => this.add.text(feed.x + feed.width, feed.y, '', {
      ...smallText, backgroundColor: '#0e0b1a'
    }).setOrigin(1, 0).setPadding(3, 0).setDepth(15).setVisible(false)) : []
    const renderLog = () => {
      const now = heist.roomLogNow
      const lines = heist.roomLog.filter(({ at }) => now - at < 5000)
      const bubble = heist.guardBubble
      let top = feed.y
      if (bubble) {
        const start = project(bubble)
        const end = project({ x: bubble.right, y: bubble.bottom })
        if (end.x > feed.x && start.x < feed.x + feed.width && end.y > top &&
            start.y < top + lines.length * LOG_LINE_HEIGHT) top = end.y + 3
      }
      logRows.forEach((row, index) => {
        const line = lines[index]
        const y = top + index * LOG_LINE_HEIGHT
        row.setVisible(!!line && y < H - 55)
        if (!row.visible || !line) return
        row.setText(line.text).setY(y).setAlpha(Math.min(1, (5000 - (now - line.at)) / 900))
        row.setScale(Math.min(1, feed.width / row.width), 1)
      })
    }
    const renderEffects = () => this.renderDistraction?.(heist.distraction, heist.distractionNow, project(heist.distractionCrown),
      { x: this.monitor.x + MONITOR_W / 2 + 2, y: this.monitor.y + MONITOR_H / 2 + 2 }, heist.facing)
    const renderCoach = () => {
      renderEffects()
      if (shopping) renderLog()
      if (lessonBanner && boardOutline) {
        const lesson = this.notice.visible ? undefined : heist.waitingLesson
        const shopOpen = this.shop?.isOpen
        const copy = lesson === 'shop' ? (shopOpen ? 'Pick a distraction, then a thief' : 'Press Q to open the shop')
          : lesson === 'pose' ? 'Stand still on the glowing statue' : ''
        lessonBanner.setVisible(!!copy)
        if (copy && lessonBanner.text !== copy) {
          lessonBanner.setText(copy).setX(Math.min(W / 2, feed.x - 6 - lessonBanner.width / 2))
        }
        boardOutline.setVisible(lesson === 'shop' && !shopOpen).setAlpha(spotlightAlpha(this.time.now))
      }
      if (!mark || !overlay) return
      const { anchor } = mark
      const now = this.time.now
      if (!anchor) {
        overlay.draw(now)
      } else if (anchor.target === 'controls') {
        overlay.draw(now, this.controls.getBounds(), anchor.side)
      } else if (anchor.world) {
        const { target } = anchor
        const camera = heist.cameras.main
        const zoom = camera.zoom / SCALE
        overlay.draw(now, { ...project(target),
          width: target.width * zoom, height: target.height * zoom }, anchor.side)
      } else {
        overlay.draw(now, anchor.target, anchor.side)
      }
    }
    // Update after the world camera has followed the player and rendered its zoom.
    const camera = this.cameras.main
    const closeShop = () => this.shop?.close()
    this.events.on('pause', closeShop)
    this.events.on('update', syncCoach)
    camera.on(Phaser.Cameras.Scene2D.Events.PRE_RENDER, renderCoach)
    this.events.once('shutdown', () => {
      this.events.off('pause', closeShop)
      this.events.off('update', syncCoach)
      camera.off(Phaser.Cameras.Scene2D.Events.PRE_RENDER, renderCoach)
    })
    if (heist.isTutorial || heist.isMpTutorial) {
      this.add.text(W - 8, H - 32, 'Tab: skip tutorial', {
        ...smallText, color: '#9ec0e8', backgroundColor: '#0e0b1a'
      }).setOrigin(1, 1).setPadding(4, 2)
    }
    this.caughtCam = this.add.image(-110, 0, 'face').setDisplaySize(48, 60)
    const detachCaughtFace = () => {
      if (this.caughtCam.scene) this.caughtCam.setTexture('face').setDisplaySize(48, 60)
    }
    const removeCaughtCam = Phaser.Textures.Events.REMOVE_KEY + 'caughtcam'
    this.textures.on(removeCaughtCam, detachCaughtFace)
    this.events.once('shutdown', () => this.textures.off(removeCaughtCam, detachCaughtFace))
    const tutorial = heist.isTutorial || heist.isMpTutorial
    this.reason = this.add.text(36, tutorial ? -1 : -8, '', {
      ...smallText, align: 'center', wordWrap: { width: 216 }
    }).setOrigin(0.5)
    this.droppedLoot = this.add.text(36, 16, `You dropped the ${lootName(heist.theme)}. Go back for it.`, {
      ...smallText, align: 'center', wordWrap: { width: 216 }
    }).setOrigin(0.5).setVisible(false)
    this.caught = this.add.container(W / 2, H / 2, [
      this.add.rectangle(0, 0, 312, 104, C.night0).setStrokeStyle(2, C.gold1),
      this.add.rectangle(-110, 0, 52, 64, C.night2).setStrokeStyle(1, C.night5),
      this.caughtCam,
      this.add.text(36, tutorial ? -26 : -32, `${this.registry.get('thief') ?? 'The Shadow'} CAUGHT`, { ...textStyle(3), color: '#e8b84a' }).setOrigin(0.5),
      this.reason,
      this.droppedLoot,
      this.add.text(36, tutorial ? 25 : 37, 'SPACE  try again from the lantern', {
        ...smallText, align: 'center', color: '#9ec0e8'
      }).setOrigin(0.5)
    ]).setDepth(31).setVisible(false)
  }

  update(_time: number, delta: number): void {
    const heist = this.scene.get('Heist') as Heist, s = heist.s, now = this.time.now
    if (!s) return
    const match = heist.match
    const purchase = match?.purchase
    const purchaseAge = performance.now() - (purchase?.at ?? -Infinity)
    if (s.over || this.scene.isActive('Settings') || this.scene.isActive('Away')) this.shop?.close()
    this.shop?.update()
    for (const row of this.board) {
      const self = row.id === (match?.room.playerId ?? 'you')
      const state: Pick<ThiefState, 'coins' | 'loot'> | undefined = self ? s : match?.thieves.get(row.id)
      const left = match?.left.has(row.id)
      const escaped = match?.standings.some(({ id, escapedAt }) => id === row.id && escapedAt !== undefined)
      const caught = match ? match.seconds - (match.caughtAt.get(row.id) ?? -Infinity) : Infinity
      const sent = purchase?.targetId === row.id && purchaseAge < 2300
      row.flash.setText(left ? 'Left' : escaped ? 'Out' : caught < 2.3 ? 'Caught' : '')
        .setColor(caught < 2.3 && !left && !escaped ? '#ffc8ae' : hex(C.marble4))
      row.name.setColor(hex(sent ? C.gold3 : C.marble4))
        .setAlpha(left || sent && Math.floor(purchaseAge / 125) % 2 ? 0.5 : 1)
      row.paint.setVisible(!left && (!!state?.loot || heist.isMpTutorial && row.id === 'friend'))
      row.star.setVisible(heist.leaderId === row.id)
      row.coins.setText(left ? '' : String(self ? heist.shopCoins : state?.coins ?? 0))
    }
    const g = this.g.clear()
    g.fillStyle(C.night0).fillRect(22, 11, 57, 6).fillRect(W - 119, 11, 76, 6)
    g.lineStyle(1, C.night5).strokeRect(22.5, 11.5, 56, 5).strokeRect(W - 118.5, 11.5, 75, 5)
    g.fillStyle(s.dry > 70 ? C.red2 : C.moon1).fillRect(23, 12, Math.round(55 * s.dry / 100), 4)
    g.fillStyle(s.sus > 75 ? C.red2 : s.sus > 40 ? C.gold2 : C.marble4)
      .fillRect(W - 118, 12, Math.round(74 * s.sus / 100), 4)
    const mummy = exhibitAt(heist.level, heist.feet)?.kind === 'mummy'
    const blinkTexture = artKey('icon', mummy ? 'shutEyes' : blinkIconAt(now))
    if (this.eye.texture.key !== blinkTexture) this.eye.setTexture(blinkTexture)
    this.hearts.setVisible(s.hearts > 0)
    this.effects.forEach(({ time, view }, i) => {
      const left = i === 0 ? s.speed : s.invisibility
      view.setVisible(left > 0)
      if (left > 0) time.setText(`${Math.ceil(left)}s`)
    })
    const notice = purchase && purchaseAge < 2300 ? purchase.text
      : heist.notice && heist.notice.until > heist.time.now ? heist.notice.text : ''
    this.notice.setVisible(!!notice && (!!match || !heist.caughtPanel))
    if (this.notice.text !== notice) this.notice.setText(notice)
    const phase = s.invisibility > 0 ? undefined : guardOver(s, heist.level, heist.feet)?.g.phase
    const watching = phase === 'watch' && !heist.caughtPanel
    this.monitor.setVisible(watching)
    const head = heist.headTexture()
    if (this.monitorFace.texture.key !== head) this.monitorFace.setTexture(head).setDisplaySize(MONITOR_W, MONITOR_H)
    this.rec.setVisible(Math.floor(now / 400) % 2 === 0)
    this.title.setVisible(watching)
    if (usingCamera && heist.moved && !heist.match && !heist.isMpTutorial) this.controls.setAlpha(Math.max(0, this.controls.alpha - delta / 550))
    this.controls.setVisible(!heist.caughtPanel)
    this.caught.setVisible(heist.caughtPanel)
    const texture = heist.caughtPanel && heist.hasCaughtFace && head === 'face' && this.textures.exists('caughtcam')
      ? 'caughtcam' : head
    if (this.caughtCam.texture !== this.textures.get(texture)) this.caughtCam.setTexture(texture).setDisplaySize(48, 60)
    if (heist.caughtPanel) {
      if (this.reason.text !== s.reason) this.reason.setText(s.reason)
      this.droppedLoot.setVisible(s.loot && !heist.isTutorial && !heist.isMpTutorial)
    }
  }
}

export class Result extends Phaser.Scene {
  private match?: Match
  private enableLobbyReturn?: () => void
  private winner?: Phaser.GameObjects.Text
  private ranking?: Phaser.GameObjects.Text
  constructor() { super('Result') }

  create(s: (State & { map: MatchMap }) | { match: Match }): void {
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    playSound(this, 'escape', 0.33)
    this.match = 'match' in s ? s.match : undefined
    if (this.match) {
      this.createMatchResult(this.match)
      return
    }
    if ('match' in s) return
    updateFace(this.game, 'skin', this.time.now)
    const head = localHeadTexture()
    void stopSignals().catch((error: unknown) => console.warn('[sdk] stop failed:', error))
    drawMuseumPanel(this.add.graphics(), W, H, 38, 13, 404, 244)
    this.add.text(W / 2, 32, 'ESCAPED', { ...textStyle(6), color: '#e8b84a' }).setOrigin(0.5)
    if (s.map === 'hall') this.registry.set('egypt-unlocked', true)
    this.add.image(131, 77, themeArt(s.map, 'loot')).setScale(1.25)
    addThief(this, 90, 104, 1.5, head)
    const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60).toString().padStart(2, '0')
    this.add.text(162, 54, [
      this.registry.get('thief') ?? 'The Shadow',
      `${mins}:${secs}   Caught ${s.catches}x   Blinks ${s.blinks}x`,
      `Peak suspicion ${Math.round(s.peak)}%`
    ], textStyle(3))
    if (s.blinks === 0) {
      this.add.rectangle(370, 77, 70, 14, C.gold0).setStrokeStyle(1, C.gold2)
      this.add.text(370, 77, 'STONE COLD', { ...smallText, color: '#fff0a0' }).setOrigin(0.5)
    }
    if (s.seed !== undefined) {
      this.add.text(370, 97, `Seed ${s.seed}`, { ...smallText, color: '#9ec0e8' }).setOrigin(0.5)
    }
    this.drawWall(this.registry.get(wallKey) ?? [])
    const play = (map: MatchMap) => {
      startSignals()
      this.scene.start('Heist', { map })
    }
    const title = () => this.scene.start('Title')
    const replay = { label: 'Play again', action: () => play(s.map) }
    const [first, second] = s.map === 'hall'
      ? [{ label: 'Next: Egyptian Wing', action: () => play('egypt') }, replay]
      : [replay, { label: 'Back to the Grand Hall', action: () => play('hall') }]
    const menu = menuRows(this, 110, 207, 260, 17, [
      { ...first, tag: 'SPACE' }, second, { label: 'Title', tag: 'Esc', action: title }
    ], textStyle(3))
    onMenuKey(this, (key) => {
      if (key === 'm') toggleMute(this)
      if (key === 'arrowup' || key === 'w') menu.move(-1)
      if (key === 'arrowdown' || key === 's') menu.move(1)
      if (key === ' ') first.action()
      if (key === 'enter') menu.activate()
      if (key === 'escape') title()
    })
    this.events.once('shutdown', () => {
      this.sound.stopAll()
      clearCaughtFaces(this.game)
    })
  }

  private createMatchResult(match: Match): void {
    endFaceSession(this.game)
    drawMuseumPanel(this.add.graphics(), W, H, 55, 13, 370, 244)
    this.add.image(W / 2, 39, themeArt(match.start.map ?? 'hall', 'loot'))
    this.winner = this.add.text(W / 2, 73, '', { ...textStyle(6), color: '#e8b84a' }).setOrigin(0.5)
    this.ranking = this.add.text(116, 103, '', { ...textStyle(3), lineSpacing: 5 })
    const leave = () => {
      match.leave()
      this.scene.start('Multiplayer', {})
    }
    const menu = menuRows(this, 105, 211, 270, 19, [
      { label: 'Waiting for other thieves' },
      { label: 'Leave', tag: 'Esc', action: leave }
    ], textStyle(3))
    this.enableLobbyReturn = () => {
      menu.setLabel(0, 'Back to lobby')
      menu.setAction(0, () => match.send({ type: 'back' }))
      this.enableLobbyReturn = undefined
    }
    onMenuKey(this, (key) => {
      if (key === 'escape') leave()
      if (key === 'arrowup' || key === 'w') menu.move(-1)
      if (key === 'arrowdown' || key === 's') menu.move(1)
      if (key === 'enter' || key === ' ') menu.activate()
    })
    this.events.once('shutdown', () => this.sound.stopByKey('escape'))
  }

  private drawWall(faces: CaughtFace[]): void {
    const g = this.add.graphics()
    g.fillStyle(C.night0).fillRect(51, 109, 378, 86)
    g.lineStyle(1, C.night4).strokeRect(51.5, 109.5, 377, 85)
    this.add.text(W / 2, 119, 'WALL OF SHAME', { ...textStyle(3), color: '#e8b84a' }).setOrigin(0.5)
    if (faces.length === 0) {
      this.add.text(W / 2, 158, 'Clean run! No shame.', { ...textStyle(4), color: '#fff0a0' }).setOrigin(0.5)
      return
    }
    faces.forEach(({ canvas, caption }, i) => {
      const count = Math.min(6, faces.length - (i >= 6 ? 6 : 0))
      const x = W / 2 + (i % 6 - (count - 1) / 2) * 61
      const y = faces.length <= 6 ? 154 : 136 + Math.floor(i / 6) * 32
      g.fillStyle(C.gold0).fillRect(x - 10, y - 9, 20, 21)
      g.fillStyle(C.gold2).fillRect(x - 9, y - 8, 18, 1).fillRect(x - 9, y - 7, 1, 18)
      g.fillStyle(C.gold1).fillRect(x - 9, y + 10, 18, 1).fillRect(x + 8, y - 7, 1, 18)
      const key = wallTexture(i)
      this.textures.addCanvas(key, canvas)
      this.add.image(x, y + 1, key).setDisplaySize(15, 18)
      const label = this.add.text(x, y + 12, caption, smallText).setOrigin(0.5, 0)
      if (label.width > 58) label.setScale(58 / label.width)
    })
  }

  update(): void {
    const match = this.match
    if (!match) return
    if (match.lost || match.lobby) {
      this.scene.start('Multiplayer', match.lost ? { status: 'Connection lost.' } : { match })
      return
    }
    const name = (id: string) => match.room.players.find((player) => player.id === id)!.name
    if (match.canReturnToLobby) this.enableLobbyReturn?.()
    const winner = match.standings.find(({ escapedAt }) => escapedAt !== undefined)
    this.winner!.setText(winner ? `${name(winner.id)} wins with the real ${lootName(match.start.map)}!` : 'Escaped!')
    this.winner!.setScale(Math.min(1, 330 / this.winner!.width))
    const places = ['1st', '2nd', '3rd', '4th']
    this.ranking!.setText(match.standings.map(({ id, escapedAt, left }, index) =>
      escapedAt !== undefined ? `${places[index]}   ${name(id)}` : `${name(id)}   ${left ? 'Left' : 'Still inside'}`))
  }
}
