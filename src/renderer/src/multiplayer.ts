import Phaser from 'phaser'
import { drawMuseumPanel } from './art/panel'
import { FONT } from './art/font'
import { hex, PAL } from './art/palette'
import { endFaceSession } from './face/session'
import { canSendFace, localFaceTile } from './face/texture'
import { matchAlarmReadyAt } from './game/rules'
import { menuRows, onMenuKey } from './menu'
import { W, H, SCALE } from './scenes'
import { startSignals } from './signals'
import { randomThiefName } from './thief-name'
import { uiText } from './title'
import {
  isLeader, hasValidMap, lootName, isRoomCode, isRoomLog, isThiefName, MAX_NAME_LENGTH, MAX_PLAYERS, ROOM_LETTERS,
  type ClientMessage, type Lobby, type ServerMessage, type Standing, type Start, type ThiefState
} from '../../shared/protocol.mjs'

const serverUrl = import.meta.env.RENDERER_VITE_SERVER_URL || 'wss://statue-heist.onrender.com'
const unreachable = "Can't reach the server. Try again."
const nonCodeLetter = new RegExp('[^' + ROOM_LETTERS + ']', 'g')
export const shareFaceKey = 'multiplayer-share-face'
export const faceChoiceLabel = (scene: Phaser.Scene): string =>
  scene.registry.get(shareFaceKey) ? 'Face: shared' : 'Face: hidden'

export class Match {
  readonly alarms: number[] = []
  readonly thieves = new Map<string, ThiefState>()
  readonly caughtAt = new Map<string, number>()
  readonly left = new Set<string>()
  readonly distractedUntil = new Map<string, number>()
  coins = 0
  leaderId: string | null = null
  readonly roomLog: { text: string; at: number }[] = []
  incoming?: Extract<ServerMessage, { type: 'distraction' }>
  purchase?: { text: string; at: number; targetId?: string }
  standings: Standing[]
  lobby?: Lobby
  escapeRejected?: string
  get lost(): boolean { return this.socket.readyState !== WebSocket.OPEN }
  private nextStateAt = 0
  private nextFaceAt = 0
  private sentFace = false
  onFace?: (id: string, tile: string | null) => void

  constructor(readonly socket: WebSocket, readonly room: Lobby, readonly start: Start, readonly clockOffset: number) {
    this.standings = room.players.map(({ id }) => ({ id }))
    socket.onmessage = ({ data }) => this.receive(JSON.parse(data) as ServerMessage)
    socket.onclose = null
  }

  get canReturnToLobby(): boolean {
    return this.standings.every(({ escapedAt, left }) => escapedAt !== undefined || !!left)
  }

  get now(): number { return performance.now() + this.clockOffset }
  get seconds(): number { return Math.max(0, (this.now - this.start.startAt) / 1000) }

  send(message: ClientMessage): void {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message))
  }

  sendState(state: ThiefState, immediate = false): void {
    const now = performance.now()
    if (!immediate && now < this.nextStateAt) return
    this.nextStateAt = now + 100
    if (immediate || this.socket.bufferedAmount === 0) this.send({ type: 'state', state })
  }

  sendFace(shared: boolean): void {
    if (!shared || !canSendFace()) { this.hideFace(); return }
    const now = performance.now()
    if (now < this.nextFaceAt || this.lost || this.socket.bufferedAmount > 0) return
    this.nextFaceAt = now + 200
    const tile = localFaceTile()
    if (!tile) { this.hideFace(); return }
    this.send({ type: 'face', tile })
    this.sentFace = true
  }

  hideFace(): void {
    if (!this.sentFace) return
    this.sentFace = false
    this.send({ type: 'face', tile: null })
  }

  leave(): void {
    this.send({ type: 'leave' })
    this.socket.close()
  }

  private logName(id: string): string | undefined {
    return id === this.room.playerId ? 'You' : this.room.players.find((player) => player.id === id)?.name
  }

  private receive(message: ServerMessage): void {
    switch (message.type) {
      case 'state':
        this.thieves.set(message.playerId, message.state)
        break
      case 'face':
        if (!this.left.has(message.playerId) && this.room.players.some(({ id }) =>
          id === message.playerId && id !== this.room.playerId)) this.onFace?.(message.playerId, message.tile)
        break
      case 'leader':
        if (isLeader(message) && (message.playerId === null || this.logName(message.playerId))) {
          this.leaderId = message.playerId
        }
        break
      case 'log': {
        if (!isRoomLog(message)) break
        const actor = this.logName(message.actor)
        if (!actor) break
        let text: string
        if (message.event === 'distract') {
          const target = this.logName(message.target)
          if (!target) break
          text = `${actor} sent a ${message.kind} to ${target}`
        } else {
          const action = {
            painting: `grabbed the real ${lootName(this.start.map)}`, fake: 'found a fake', caught: actor === 'You' ? 'were caught' : 'was caught',
            heart: 'used a heart', escaped: 'escaped!', left: 'left the heist'
          }[message.event]
          text = `${actor} ${action}`
        }
        this.roomLog.push({ text, at: performance.now() })
        if (this.roomLog.length > 3) this.roomLog.shift()
        break
      }
      case 'coins': this.coins = message.coins; break
      case 'distraction':
        this.distractedUntil.set(message.targetId, message.expiresAt)
        if (message.targetId === this.room.playerId) this.incoming = message
        break
      case 'escape-rejected': this.escapeRejected = message.message; break
      case 'distraction-rejected':
        this.purchase = { at: performance.now(), text: message.message }
        break
      case 'distraction-sent': {
        this.coins = message.coins
        const target = this.room.players.find(({ id }) => id === message.targetId)
        this.purchase = { at: performance.now(), targetId: message.targetId,
          text: `Sent ${message.kind} to ${target?.name ?? 'your friend'}!` }
        break
      }
      case 'caught': {
        const time = (message.at - this.start.startAt) / 1000
        this.alarms.push(matchAlarmReadyAt(time, this.seconds))
        this.caughtAt.set(message.playerId, time)
        break
      }
      case 'left':
        this.left.add(message.playerId)
        this.thieves.delete(message.playerId)
        this.onFace?.(message.playerId, null)
        break
      case 'ranking':
        this.standings = message.standings
        for (const { id, escapedAt } of this.standings) {
          if (escapedAt !== undefined) this.onFace?.(id, null)
        }
        break
      case 'lobby':
        if (hasValidMap(message)) this.lobby = message
        break
    }
  }
}

export class Multiplayer extends Phaser.Scene {
  private socket?: WebSocket
  private lobby?: Lobby
  private match?: Match
  private deadline = 0
  private clockOffset = 0
  private timer?: Phaser.Time.TimerEvent
  private countdown?: Phaser.GameObjects.Text
  private menu!: ReturnType<typeof menuRows>
  private nameInput?: HTMLInputElement
  private codeInput?: HTMLInputElement
  private name = ''
  private code = ''
  private starting = false
  private status = ''
  private statusView?: Phaser.GameObjects.Text

  constructor() { super('Multiplayer') }

  create(data?: { match?: Match; status?: string }): void {
    this.lobby = data?.match?.lobby
    this.match = undefined
    this.code = ''
    this.name = this.registry.get('thief') ?? ''
    this.starting = false
    this.status = data?.status ?? ''
    if (data?.match?.socket.readyState === WebSocket.OPEN) {
      this.socket = data.match.socket
      this.clockOffset = data.match.clockOffset
      this.listen(this.socket)
    } else if (data?.match) {
      this.lobby = undefined
      this.status = 'Connection lost.'
    }
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    this.draw(true)
    onMenuKey(this, (key) => {
      const focused = document.activeElement
      if (focused === this.nameInput || focused === this.codeInput) {
        if (key === 'escape') (focused as HTMLInputElement).blur()
        if (key === 'enter') {
          (focused as HTMLInputElement).blur()
          if (focused === this.codeInput) this.connect('join')
          else this.menu.select(0)
        }
        return
      }
      if (key === 'escape') this.back()
      if (this.match) return
      if (key === 'arrowup' || key === 'w') this.menu.move(-1)
      if (key === 'arrowdown' || key === 's') this.menu.move(1)
      if (key === 'enter' || key === ' ') this.menu.activate()
    })
    this.events.once('shutdown', () => this.close())
  }

  update(): void {
    if (this.lobby && this.socket?.readyState !== WebSocket.OPEN) { this.reset('Connection lost.'); return }
    if (!this.match) return
    if (this.match.lost) { this.reset('Connection lost.'); return }
    const seconds = Math.ceil((this.deadline - performance.now()) / 1000)
    if (seconds > 0) {
      this.countdown?.setText(String(seconds))
      return
    }
    const match = this.match
    this.match = undefined
    this.socket = undefined
    this.registry.set('thief', match.room.players.find(({ id }) => id === match.room.playerId)!.name)
    this.scene.start('Heist', { map: match.start.map ?? 'hall', seed: match.start.seed, match })
  }

  private draw(resetSelection = false): void {
    const selected = resetSelection ? 0 : this.menu?.selected ?? 0
    for (const child of [...this.children.getChildren()]) child.destroy()
    this.nameInput = undefined
    this.codeInput = undefined
    drawMuseumPanel(this.add.graphics(), W, H, 65, 11, 350, 248)
    this.add.text(W / 2, 30, 'Multiplayer', uiText(6, PAL.gold3)).setOrigin(0.5)
    if (this.registry.get(shareFaceKey) === undefined) {
      this.add.text(W / 2, 93,
        'In multiplayer, your pixel face is shown to the players in your room.\n' +
        'Only the small pixel picture is sent, never your camera video. It is not saved.',
        { ...uiText(3), align: 'center', lineSpacing: 5, wordWrap: { width: 306 } }).setOrigin(0.5)
      this.menu = menuRows(this, 104, 155, 272, 25, [
        { label: 'Share my pixel face', action: () => this.chooseFace(true) },
        { label: 'Play without my face', action: () => this.chooseFace(false) },
        { label: 'Back', tag: 'Esc', action: () => this.back() }
      ], uiText(3))
      return
    }
    const faceRow = { label: faceChoiceLabel(this), action: () => this.chooseFace(!this.registry.get(shareFaceKey)) }
    if (this.match) {
      this.add.text(W / 2, 95, 'The heist starts in', uiText(4)).setOrigin(0.5)
      this.countdown = this.add.text(W / 2, 151, '', uiText(12, PAL.gold3)).setOrigin(0.5)
      this.menu = menuRows(this, 124, 216, 232, 22, [
        { label: 'Leave', tag: 'Esc', action: () => this.back() }
      ], uiText(3))
    } else if (this.lobby) {
      const { code, playerId, players, map = 'hall' } = this.lobby
      const me = players.find((player) => player.id === playerId)!
      const canStart = players.length >= 2 && players.every((player) => player.ready)
      this.add.text(W / 2, 60, 'Share this code', uiText(3, PAL.marble3)).setOrigin(0.5)
      this.add.text(W / 2, 83, code, uiText(7, PAL.gold3)).setOrigin(0.5)
      for (let i = 0; i < MAX_PLAYERS; i++) {
        const player = players[i]
        const y = 103 + i * 14
        this.add.rectangle(96, y, 288, 14, PAL.night2).setOrigin(0, 0.5)
        const name = this.add.text(104, y, player?.name ?? 'Open spot',
          uiText(3, player ? PAL.marble4 : PAL.marble2)).setOrigin(0, 0.5)
        if (name.width > 156) name.setScale(156 / name.width)
        if (player?.host) this.add.text(269, y, 'Host', uiText(3, PAL.gold3)).setOrigin(0, 0.5)
        if (player) this.add.text(375, y, player.ready ? 'Ready' : 'Not ready',
          uiText(3, player.ready ? PAL.gold3 : PAL.marble2)).setOrigin(1, 0.5)
      }
      const rows = [
        { label: me.ready ? 'Cancel ready' : 'Ready', action: () => this.send({ type: 'ready', ready: !me.ready }) },
        { label: map === 'egypt' ? 'Egyptian Wing' : 'Grand Hall', tag: me.host ? 'Change map' : 'Map',
          action: me.host ? () => this.send({ type: 'map', map: map === 'egypt' ? 'hall' : 'egypt' }) : undefined },
        ...(me.host ? [{ label: 'Start', action: canStart ? () => this.startMatch() : undefined }] : []),
        faceRow,
        { label: 'Leave', tag: 'Esc', action: () => this.back() }
      ]
      this.menu = menuRows(this, 96, 162, 288, 16, rows, uiText(3))
      if (rows[selected]?.action) this.menu.select(selected, false)
    } else {
      this.nameInput = this.field('Thief name', 73, MAX_NAME_LENGTH, this.name, 'Random name')
      this.nameInput.addEventListener('input', () => { this.name = this.nameInput!.value })
      this.codeInput = this.field('Room code', 105, 4, this.code, '4 letters')
      this.codeInput.addEventListener('input', () => {
        this.code = this.codeInput!.value.toUpperCase().replace(nonCodeLetter, '').slice(0, 4)
        this.codeInput!.value = this.code
      })
      this.menu = menuRows(this, 108, 133, 264, 24, [
        { label: 'Create room', action: () => this.connect('create') },
        { label: 'Join room', action: () => this.connect('join') },
        faceRow,
        { label: 'Back', tag: 'Esc', action: () => this.back() }
      ], uiText(3))
    }
    this.statusView = this.add.text(W / 2, 244, this.status, uiText(3, PAL.moon1)).setOrigin(0.5)
  }

  private chooseFace(shared: boolean): void {
    const firstChoice = this.registry.get(shareFaceKey) === undefined
    this.registry.set(shareFaceKey, shared)
    this.draw(firstChoice)
    if (!firstChoice && !this.lobby) this.menu.select(2, false)
  }

  private field(label: string, y: number, max: number, value: string, placeholder: string): HTMLInputElement {
    this.add.text(109, y, label, uiText(3)).setOrigin(0, 0.5)
    this.add.rectangle(286, y, 159, 22, PAL.night0).setStrokeStyle(1, PAL.gold1)
    const input = document.createElement('input')
    input.type = 'text'
    input.maxLength = max
    input.value = value
    input.placeholder = placeholder
    input.className = 'thief-name'
    input.setAttribute('aria-label', label)
    input.style.cssText = 'width: 145px; height: 18px; padding: 0; border: 0; background: transparent;' +
      'color: ' + hex(PAL.gold2) + '; font: ' + (48 / SCALE) + 'px "' + FONT + '"'
    this.add.dom(286, y, input)
    return input
  }

  private showStatus(message: string): void {
    this.status = message
    this.statusView?.setText(message)
  }

  private connect(type: 'create' | 'join'): void {
    if (this.socket) return
    if (type === 'join' && !isRoomCode(this.code)) {
      this.showStatus('Enter the 4-letter room code.')
      this.codeInput?.focus()
      return
    }
    const name = this.name.trim() || randomThiefName()
    if (!isThiefName(name)) {
      this.showStatus('Use up to 16 printable characters.')
      this.nameInput?.focus()
      return
    }
    this.nameInput?.blur()
    this.codeInput?.blur()
    this.showStatus('Connecting...')
    let socket: WebSocket
    try { socket = new WebSocket(serverUrl) } catch {
      this.showStatus(unreachable)
      return
    }
    this.socket = socket
    this.clockOffset = Date.now() - performance.now()
    this.pings = 0
    this.bestRtt = Infinity
    this.timer = this.time.delayedCall(5000, () => {
      this.close()
      this.showStatus(unreachable)
    })
    socket.onopen = () => {
      if (this.socket !== socket) return
      this.ping(() => this.send(type === 'create' ? { type, name } : { type, name, code: this.code }))
    }
    this.listen(socket)
  }

  private pingAt = 0
  private pings = 0
  private bestRtt = Infinity
  private afterPings?: () => void

  private ping(after?: () => void): void {
    if (after) this.afterPings = after
    this.pingAt = performance.now()
    this.send({ type: 'ping' })
  }

  private listen(socket: WebSocket): void {
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket) return
      const message = JSON.parse(data) as ServerMessage
      if ((message.type === 'lobby' || message.type === 'start') && !hasValidMap(message)) return
      if (message.type === 'pong') {
        const now = performance.now()
        const rtt = now - this.pingAt
        if (rtt < this.bestRtt) {
          this.bestRtt = rtt
          this.clockOffset = message.now - (this.pingAt + now) / 2
        }
        if (++this.pings < 3) this.ping()
        else {
          this.afterPings?.()
          this.afterPings = undefined
        }
        return
      }
      this.timer?.remove()
      if (message.type === 'error') {
        this.starting = false
        if (!this.lobby) this.close()
        this.showStatus(message.message)
      } else if (message.type === 'lobby') {
        const previous = this.lobby?.players.find(({ id }) => id === message.playerId)
        const me = message.players.find(({ id }) => id === message.playerId)
        this.lobby = message
        this.status = ''
        this.draw(!previous || previous.host !== me?.host)
      } else if (message.type === 'start' && this.lobby) {
        this.match = new Match(socket, this.lobby, message, this.clockOffset)
        this.deadline = message.startAt - this.clockOffset
        startSignals()
        this.draw(true)
      }
    }
    socket.onclose = () => {
      if (this.socket !== socket) return
      const wasInRoom = !!this.lobby
      this.reset(wasInRoom ? 'Disconnected from the room.' : unreachable)
    }
  }

  private send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message))
  }

  private startMatch(): void {
    if (this.starting) return
    this.starting = true
    this.send({ type: 'start' })
  }

  private back(): void {
    if (this.socket) {
      if (this.lobby) this.send({ type: 'leave' })
      this.reset('')
    } else this.scene.start('Title')
  }

  private reset(message: string): void {
    this.close()
    this.match = undefined
    this.starting = false
    this.lobby = undefined
    this.status = message
    this.draw(true)
  }

  private close(): void {
    this.timer?.remove()
    this.timer = undefined
    const socket = this.socket
    this.socket = undefined
    if (!socket) return
    if (this.match) endFaceSession(this.game)
    socket.onopen = socket.onmessage = socket.onclose = null
    socket.close()
  }
}
