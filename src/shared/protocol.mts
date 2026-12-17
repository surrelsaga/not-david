import { isDistraction, type Distraction, type IncomingDistraction } from './distractions.mts'
import { readFaceTile } from './face-tile.mts'

export const ROOM_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export const MAX_NAME_LENGTH = 16
export const MAX_MESSAGE_BYTES = 2048
export const MAX_PLAYERS = 4
const MAX_COINS = 19 // Largest match map slot count, checked against both maps in protocol.test.ts
export const MIN_MATCH_SECONDS = 20
export const THIEF_ANIMS = ['idle', 'walk', 'jump', 'climb'] as const
export type ThiefState = {
  x: number; y: number; facing: -1 | 1; anim: typeof THIEF_ANIMS[number]
  frozen: boolean; suspicion: number; loot: boolean; caught: boolean; coins: number
}

export type MatchMap = 'hall' | 'egypt'
export const isMatchMap = (map: unknown): map is MatchMap => map === 'hall' || map === 'egypt'
export const lootName = (map?: MatchMap): string => map === 'egypt' ? 'mask' : 'painting'

export type ClientMessage =
  | { type: 'create'; name: string }
  | { type: 'join'; name: string; code: string }
  | { type: 'ready'; ready: boolean }
  | { type: 'map'; map: MatchMap }
  | { type: 'start' }
  | { type: 'leave' | 'ping' | 'caught' | 'escaped' | 'back' }
  | { type: 'state'; state: ThiefState }
  | { type: 'face'; tile: string | null }
  | { type: 'distract'; targetId: string; kind: Distraction }

export type Player = { id: string; name: string; host: boolean; ready: boolean }
export type Lobby = { type: 'lobby'; map?: MatchMap; code: string; playerId: string; players: Player[] }
export type Start = { type: 'start'; map?: MatchMap; seed: number; startAt: number }
export const hasValidMap = (message: Lobby | Start): boolean => message.map === undefined || isMatchMap(message.map)
export type Standing = { id: string; escapedAt?: number; left?: boolean }
const ROOM_ACTIONS = ['painting', 'fake', 'caught', 'heart', 'escaped', 'left'] as const
export type RoomLog = { type: 'log'; actor: string } & (
  | { event: 'distract'; target: string; kind: Distraction }
  | { event: typeof ROOM_ACTIONS[number] }
)
export type Leader = { type: 'leader'; playerId: string | null }

export type ServerMessage = RoomLog | Leader | Lobby | Start | { type: 'pong'; now: number } | { type: 'error'; message: string }
  | { type: 'state'; playerId: string; state: ThiefState }
  | { type: 'face'; playerId: string; tile: string | null }
  | { type: 'caught'; playerId: string; at: number }
  | { type: 'left'; playerId: string }
  | { type: 'ranking'; standings: Standing[] }
  | { type: 'coins'; coins: number }
  | ({ type: 'distraction'; targetId: string } & IncomingDistraction)
  | { type: 'distraction-sent'; targetId: string; kind: Distraction; coins: number }
  | { type: 'distraction-rejected' | 'escape-rejected'; message: string }

const roomCode = new RegExp('^[' + ROOM_LETTERS + ']{4}$')
export function isRoomCode(code: string): boolean {
  return code.length === 4 && roomCode.test(code)
}

export function isThiefName(name: string): boolean {
  return name.length <= MAX_NAME_LENGTH && name.trim().length > 0 &&
    !/[\p{C}\p{Zl}\p{Zp}]/u.test(name)
}

export function parseClientMessage(raw: string): ClientMessage | undefined {
  if (raw.length > MAX_MESSAGE_BYTES) return
  let value: unknown
  try { value = JSON.parse(raw) } catch { return }
  if (!value || typeof value !== 'object' || !('type' in value)) return
  const fields = Object.keys(value).length
  switch (value.type) {
    case 'create':
    case 'join': {
      if (!('name' in value) || typeof value.name !== 'string' || !isThiefName(value.name)) return
      const name = value.name.trim()
      if (value.type === 'create' && fields === 2) return { type: 'create', name }
      if (value.type === 'join' && fields === 3 && 'code' in value &&
        typeof value.code === 'string' && isRoomCode(value.code)) return { type: 'join', name, code: value.code }
      return
    }
    case 'ready':
      if (fields === 2 && 'ready' in value && typeof value.ready === 'boolean') return { type: 'ready', ready: value.ready }
      return
    case 'map':
      if (fields === 2 && 'map' in value && isMatchMap(value.map)) return { type: 'map', map: value.map }
      return
    case 'start':
      // Older clients include a possibly stale map. Only the host's map command selects it.
      if (fields === 1 || (fields === 2 && 'map' in value)) return { type: 'start' }
      return
    case 'leave':
    case 'ping':
    case 'caught':
    case 'escaped':
    case 'back':
      if (fields === 1) return { type: value.type }
      return
    case 'distract':
      if (fields === 3 && 'targetId' in value && isPlayerId(value.targetId) &&
        'kind' in value && isDistraction(value.kind)) {
        return { type: 'distract', targetId: value.targetId, kind: value.kind }
      }
      return
    case 'state':
      if (fields === 2 && 'state' in value && isThiefState(value.state)) {
        return { type: 'state', state: value.state }
      }
      return
    case 'face':
      if (fields === 2 && 'tile' in value &&
          (value.tile === null || (typeof value.tile === 'string' && readFaceTile(value.tile)))) {
        return { type: 'face', tile: value.tile }
      }
  }
}

const isPlayerId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)

export function isRoomLog(value: unknown): value is RoomLog {
  if (!value || typeof value !== 'object') return false
  const { type, actor, event, target, kind } = value as Record<string, unknown>
  const fields = Object.keys(value).length
  if (type !== 'log' || !isPlayerId(actor)) return false
  if (event === 'distract') return fields === 5 && isPlayerId(target) && target !== actor && isDistraction(kind)
  return fields === 3 && ROOM_ACTIONS.some((action) => action === event)
}

export function isLeader(value: unknown): value is Leader {
  if (!value || typeof value !== 'object') return false
  const { type, playerId } = value as Record<string, unknown>
  return Object.keys(value).length === 2 && type === 'leader' && (playerId === null || isPlayerId(playerId))
}

function isThiefState(value: unknown): value is ThiefState {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 9) return false
  const s = value as Record<string, unknown>
  const inRange = (n: unknown, max: number) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max
  return inRange(s.x, 1024) && inRange(s.y, 640) && (s.facing === -1 || s.facing === 1) &&
    THIEF_ANIMS.some((anim) => anim === s.anim) && inRange(s.suspicion, 100) &&
    typeof s.frozen === 'boolean' && typeof s.loot === 'boolean' && typeof s.caught === 'boolean' &&
    inRange(s.coins, MAX_COINS) && Number.isInteger(s.coins)
}
