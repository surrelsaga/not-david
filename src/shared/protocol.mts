export const ROOM_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export const MAX_NAME_LENGTH = 16
export const MAX_MESSAGE_BYTES = 2048
export const MAX_PLAYERS = 4

export type ClientMessage =
  | { type: 'create'; name: string }
  | { type: 'join'; name: string; code: string }
  | { type: 'ready'; ready: boolean }
  | { type: 'leave' | 'start' | 'ping' }

export type Player = { id: string; name: string; host: boolean; ready: boolean }
export type Lobby = { type: 'lobby'; code: string; playerId: string; players: Player[] }
export type Start = { type: 'start'; seed: number; startAt: number }
export type ServerMessage = Lobby | Start | { type: 'pong'; now: number } | { type: 'error'; message: string }

const roomCode = new RegExp('^[' + ROOM_LETTERS + ']{4}$')
export function isRoomCode(code: string): boolean {
  return code.length === 4 && roomCode.test(code)
}

export function isThiefName(name: string): boolean {
  return name.length <= MAX_NAME_LENGTH && name.trim().length > 0 &&
    !/[\p{C}\p{Zl}\p{Zp}]/u.test(name)
}

export function parseClientMessage(raw: string): ClientMessage | undefined {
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
    case 'leave':
    case 'start':
    case 'ping':
      if (fields === 1) return { type: value.type }
  }
}
