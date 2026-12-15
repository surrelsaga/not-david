import { randomInt, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { MAX_MESSAGE_BYTES, MAX_PLAYERS, ROOM_LETTERS, parseClientMessage } from '../src/shared/protocol.mts'

const ROOM_IDLE_MS = 10 * 60_000
const START_DELAY_MS = 4_000
const RATE_PER_SECOND = 30

export function createRoomServer({ idleMs = ROOM_IDLE_MS } = {}) {
  const http = createServer((req, res) => {
    const healthy = req.method === 'GET' && req.url === '/health'
    res.writeHead(healthy ? 200 : 404, { 'Content-Type': 'text/plain' })
    res.end(healthy ? 'OK' : 'Not found')
  })
  const sockets = new WebSocketServer({ server: http, maxPayload: MAX_MESSAGE_BYTES })
  const rooms = new Map()
  const send = (socket, message) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }

  const broadcastLobby = (room) => {
    const players = room.members.map(({ id, name, ready }, i) => ({ id, name, ready, host: i === 0 }))
    for (const member of room.members) {
      send(member.socket, { type: 'lobby', code: room.code, playerId: member.id, players })
    }
  }

  sockets.on('connection', (socket) => {
    const player = { id: randomUUID(), socket, name: '', ready: false }
    let room
    // Start with a small burst allowance and refill it at 30 messages/second.
    let tokens = RATE_PER_SECOND
    let lastMessage = performance.now()
    const error = (message) => send(socket, { type: 'error', message })
    const leave = () => {
      if (!room) return
      room.members.splice(room.members.indexOf(player), 1)
      if (!room.members.length) rooms.delete(room.code)
      else if (!room.started) broadcastLobby(room)
      room = undefined
    }
    socket.on('close', leave)
    socket.on('error', () => socket.terminate())
    socket.on('message', (raw, binary) => {
      const now = performance.now()
      tokens = Math.min(RATE_PER_SECOND, tokens + (now - lastMessage) * RATE_PER_SECOND / 1000)
      lastMessage = now
      const message = tokens >= 1 && !binary && parseClientMessage(raw.toString())
      if (!message) {
        leave()
        socket.terminate()
        return
      }
      tokens--
      if (room) room.active = now
      if (message.type === 'ping') {
        send(socket, { type: 'pong', now: Date.now() })
        return
      }
      switch (message.type) {
        case 'create':
        case 'join': {
          if (room) return error('Leave your room first.')
          const target = message.type === 'create' ? makeRoom(rooms, now) : rooms.get(message.code)
          if (!target) return error(message.type === 'join' ? 'Room not found.' : 'Try again in a moment.')
          if (target.started) return error('The game already started.')
          if (target.members.length >= MAX_PLAYERS) return error('Room is full.')
          room = target
          room.active = now
          player.name = message.name
          player.ready = false
          room.members.push(player)
          broadcastLobby(room)
          return
        }
        case 'leave':
          leave()
          return
        case 'ready':
          if (!room) return error('Join a room first.')
          if (room.started) return error('The game already started.')
          player.ready = message.ready
          broadcastLobby(room)
          return
        case 'start': {
          if (room?.members[0] !== player) return error('Only the host can start.')
          if (room.started) return error('The game already started.')
          if (room.members.length < 2 || !room.members.every((member) => member.ready)) {
            return error('Wait for at least two ready players.')
          }
          room.started = true
          const start = { type: 'start', seed: randomInt(1000, 100_000), startAt: Date.now() + START_DELAY_MS }
          for (const member of room.members) send(member.socket, start)
        }
      }
    })
  })

  const timer = setInterval(() => {
    const now = performance.now()
    for (const room of rooms.values()) {
      if (now - room.active < idleMs) continue
      for (const { socket } of room.members) socket.terminate()
    }
  }, Math.min(idleMs, 15_000))
  timer.unref()
  http.on('close', () => clearInterval(timer))
  return { http, sockets }
}

function makeRoom(rooms, now) {
  for (let attempt = 0; attempt < 32; attempt++) {
    let code = ''
    for (let i = 0; i < 4; i++) code += ROOM_LETTERS[randomInt(ROOM_LETTERS.length)]
    if (rooms.has(code)) continue
    const room = { code, members: [], started: false, active: now }
    rooms.set(code, room)
    return room
  }
}
