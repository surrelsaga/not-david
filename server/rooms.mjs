import { randomInt, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { MAX_MESSAGE_BYTES, MAX_PLAYERS, MIN_MATCH_SECONDS, ROOM_LETTERS, lootName, parseClientMessage } from '../src/shared/protocol.mts'

import { canAfford, coinInReach, DISTRACTION_MS, priceFor } from '../src/shared/distractions.mts'
import { checkpointInReach, exitInReach, levelFromTiled, paintingInReach } from '../src/shared/heist-rules.mts'
import hall from '../src/renderer/src/maps/grand-hall.json' with { type: 'json' }
import egypt from '../src/renderer/src/maps/egyptian-wing.json' with { type: 'json' }

const maps = { hall, egypt }
const ROOM_IDLE_MS = 10 * 60_000
const SOCKET_IDLE_MS = 60_000
const START_DELAY_MS = 4_000
const CAUGHT_COOLDOWN_MS = 1_500
const MAX_ALARMS = 32
const RATE_PER_SECOND = 30
const FACE_INTERVAL_MS = 160
const MAX_CONNECTIONS = 256
const MAX_ROOMS = 128
const MAX_BUFFERED_BYTES = 64_000
const JOIN_COOLDOWN_MS = 1_000
const MAX_FAILED_JOINS = 5
const REJECTION_LOG_INTERVAL_MS = 10_000

export function createRoomServer({
  idleMs = ROOM_IDLE_MS, startDelayMs = START_DELAY_MS, socketIdleMs = SOCKET_IDLE_MS,
  maxConnections = MAX_CONNECTIONS, maxRooms = MAX_ROOMS, joinCooldownMs = JOIN_COOLDOWN_MS,
  minimumEscapeMs = MIN_MATCH_SECONDS * 1000, caughtCooldownMs = CAUGHT_COOLDOWN_MS, maxAlarms = MAX_ALARMS,
  log = console.log
} = {}) {
  const http = createServer((req, res) => {
    const healthy = req.method === 'GET' && req.url === '/health'
    res.writeHead(healthy ? 200 : 404, { 'Content-Type': 'text/plain' })
    res.end(healthy ? 'OK' : 'Not found')
  })
  const sockets = new WebSocketServer({
    server: http, maxPayload: MAX_MESSAGE_BYTES,
    verifyClient: (_info, done) => done(sockets.clients.size < maxConnections, 503)
  })
  // ws forwards the HTTP server's errors. The caller handles them on http.
  sockets.on('error', () => {})
  const rooms = new Map()
  const unattached = new Map()
  const noRoom = { lastRejection: -Infinity }
  const logRoom = (room, event) => log(`[room ${room.code}] ${event}`)
  const logRejection = (room, reason) => {
    const bucket = room ?? noRoom
    const now = performance.now()
    if (now - bucket.lastRejection < REJECTION_LOG_INTERVAL_MS) return
    bucket.lastRejection = now
    if (room) logRoom(room, `rejected reason=${reason}`)
    else log(`rejected reason=${reason}`)
  }
  const logMatchEnd = (room) => {
    const { match } = room
    if (match.ended || match.standings.some((row) => !row.left && row.escapedAt === undefined)) return
    match.ended = true
    logRoom(room, `ended escaped=${match.standings.filter((row) => row.escapedAt !== undefined).length}`)
  }
  const epoch = Date.now() - performance.now()
  const serverTime = () => Math.floor(epoch + performance.now())
  const send = (socket, message) => {
    if (socket.readyState !== WebSocket.OPEN) return
    if (socket.bufferedAmount > MAX_BUFFERED_BYTES) socket.terminate()
    else socket.send(JSON.stringify(message))
  }

  const broadcastLobby = (room) => {
    const players = room.members.map(({ id, name, ready }, i) => ({ id, name, ready, host: i === 0 }))
    for (const member of room.members) {
      send(member.socket, { type: 'lobby', map: room.map ?? 'hall', code: room.code, playerId: member.id, players })
    }
  }
  const broadcast = (room, message, except) => {
    for (const member of room.members) if (member !== except) send(member.socket, message)
  }
  const broadcastActivity = (room, event, actor, details = {}) => {
    const now = performance.now()
    const recent = room.match.recentLogs
    for (const [key, at] of recent) if (now - at >= 1000) recent.delete(key)
    const key = [event, actor, details.target, details.kind].join(':')
    if (recent.has(key)) return
    recent.set(key, now)
    broadcast(room, { type: 'log', event, actor, ...details })
  }
  const updateLeader = (room) => {
    const active = room.members.filter(({ id }) =>
      room.match.standings.some((row) => row.id === id && row.escapedAt === undefined))
    const carrying = active.filter(({ hasLoot }) => hasLoot)
    const candidates = carrying.length ? carrying : active.filter(({ bank }) => bank > 0)
    const mostCoins = Math.max(...candidates.map(({ bank }) => bank))
    const leaders = candidates.filter(({ bank }) => bank === mostCoins)
    const playerId = leaders.length === 1 ? leaders[0].id : null
    if (playerId === room.match.leaderId) return
    room.match.leaderId = playerId
    broadcast(room, { type: 'leader', playerId })
  }
  const rank = (room) => {
    const standings = [...room.match.standings].sort((a, b) =>
      (a.escapedAt ?? Infinity) - (b.escapedAt ?? Infinity) || Number(!!a.left) - Number(!!b.left))
    broadcast(room, { type: 'ranking', standings })
  }

  sockets.on('connection', (socket) => {
    log(`connection opened connections=${sockets.clients.size}`)
    const player = { id: randomUUID(), socket, name: '', ready: false }
    let room
    // Start with a small burst allowance and refill it at 30 messages/second.
    let tokens = RATE_PER_SECOND
    let lastMessage = performance.now()
    let lastJoin = -Infinity
    let failedJoins = 0
    unattached.set(socket, lastMessage)
    const reject = (type, reason, target = room) => {
      logRejection(target, reason)
      send(socket, { type, message: reason })
    }
    const error = (reason, target) => reject('error', reason, target)
    const leave = () => {
      if (!room) return
      room.members.splice(room.members.indexOf(player), 1)
      logRoom(room, `left players=${room.members.length}`)
      if (room.match) {
        const standing = room.match.standings.find(({ id }) => id === player.id)
        standing.left = true
        logMatchEnd(room)
        if (room.members.length) {
          broadcast(room, { type: 'left', playerId: player.id })
          rank(room)
          if (standing.escapedAt === undefined && serverTime() >= room.match.startAt) broadcastActivity(room, 'left', player.id)
          updateLeader(room)
        }
      } else if (room.members.length) broadcastLobby(room)
      if (!room.members.length) {
        rooms.delete(room.code)
        logRoom(room, 'closed')
      }
      room = undefined
      if (socket.readyState === WebSocket.OPEN) unattached.set(socket, performance.now())
    }
    socket.on('close', () => {
      leave()
      unattached.delete(socket)
      log(`connection closed connections=${sockets.clients.size}`)
    })
    socket.on('error', (error) => {
      if (error.code === 'WS_ERR_UNSUPPORTED_MESSAGE_LENGTH') logRejection(room, 'Message too large.')
      socket.terminate()
    })
    socket.on('message', (raw, binary) => {
      const now = performance.now()
      tokens = Math.min(RATE_PER_SECOND, tokens + (now - lastMessage) * RATE_PER_SECOND / 1000)
      lastMessage = now
      const message = tokens >= 1 && !binary && parseClientMessage(raw.toString())
      if (!message) {
        logRejection(room, tokens < 1 ? 'Message rate exceeded.' : binary ? 'Binary message.' : 'Invalid message.')
        leave()
        socket.terminate()
        return
      }
      tokens--
      if (room) room.active = now
      else unattached.set(socket, now)
      if (message.type === 'ping') {
        send(socket, { type: 'pong', now: serverTime() })
        return
      }
      switch (message.type) {
        case 'create':
        case 'join': {
          if (room) return error('Leave your room first.')
          if (message.type === 'create' && rooms.size >= maxRooms) return error('Too many rooms. Try again later.')
          if (message.type === 'join') {
            if (now - lastJoin < joinCooldownMs) return error('Wait a second before trying again.', rooms.get(message.code))
            lastJoin = now
          }
          const target = message.type === 'create' ? makeRoom(rooms, now) : rooms.get(message.code)
          const problem = !target ? 'Room not found.' : target.match ? 'The game already started.'
            : target.members.length >= MAX_PLAYERS ? 'Room is full.' : undefined
          if (problem) {
            if (message.type === 'join' && ++failedJoins >= MAX_FAILED_JOINS) {
              logRejection(target, problem)
              return socket.terminate()
            }
            return error(message.type === 'create' ? 'Try again in a moment.' : problem, target)
          }
          room = target
          room.active = now
          unattached.delete(socket)
          player.name = message.name
          player.ready = false
          room.members.push(player)
          logRoom(room, `${message.type === 'create' ? 'created' : 'joined'} players=${room.members.length}`)
          broadcastLobby(room)
          return
        }
        case 'leave':
          leave()
          return
        case 'ready':
          if (!room) return error('Join a room first.')
          if (room.match) return error('The game already started.')
          player.ready = message.ready
          broadcastLobby(room)
          return
        case 'map':
          if (room?.members[0] !== player) return error('Only the host can change the map.')
          if (room.match) return error('The game already started.')
          room.map = message.map
          broadcastLobby(room)
          return
        case 'start': {
          if (room?.members[0] !== player) return error('Only the host can start.')
          if (room.match) return error('The game already started.')
          if (room.members.length < 2 || !room.members.every((member) => member.ready)) {
            return error('Wait for at least two ready players.')
          }
          const start = { type: 'start', map: room.map ?? 'hall', seed: randomInt(1000, 100_000), startAt: serverTime() + startDelayMs }
          const level = levelFromTiled(maps[start.map], start.seed, 0)
          room.match = {
            startAt: start.startAt, alarmCount: 0, standings: room.members.map(({ id }) => ({ id })),
            painting: level.painting, fakes: level.fakes, checkpoints: level.checkpoints,
            leaderId: null, recentLogs: new Map(),
            coins: level.pickups.filter(({ kind }) => kind === 'coin'),
            heart: level.pickups.find(({ kind }) => kind === 'heart')
          }
          for (const [index, member] of room.members.entries()) {
            member.exit = level.entrances[index]
            member.hasLoot = member.checkpointLoot = false
            member.hasHeart = member.usedHeart = false
            member.bank = 0
            member.collected = new Set()
            member.openedFakes = new Set()
            member.foundPainting = member.reportedCaught = false
            member.state = undefined
            member.distractedUntil = 0
            member.lastCaughtAt = -Infinity
            member.lastFaceAt = -Infinity
          }
          logRoom(room, `started players=${room.members.length}`)
          broadcast(room, start)
          return
        }
        case 'distract': {
          const rejectDistraction = (reason) => reject('distraction-rejected', reason)
          if (!room?.match || serverTime() < room.match.startAt) return rejectDistraction('The match has not started.')
          const { targetId, kind } = message
          const target = room.members.find(({ id }) => id === targetId)
          const escaped = (id) => room.match.standings.some((row) => row.id === id && row.escapedAt !== undefined)
          if (escaped(player.id) || player.state?.caught) return rejectDistraction('You cannot send right now.')
          if (!target || target === player || escaped(targetId)) return rejectDistraction('That thief is not in the race.')
          const at = serverTime()
          if (at < target.distractedUntil) return rejectDistraction('That thief is busy.')
          const targetIsLeader = targetId === room.match.leaderId
          if (!canAfford(player.bank, kind, targetIsLeader)) return rejectDistraction('Not enough coins.')
          target.distractedUntil = at + DISTRACTION_MS
          player.bank -= priceFor(kind, targetIsLeader)
          player.state = player.state && { ...player.state, coins: player.bank }
          if (player.state) broadcast(room, { type: 'state', playerId: player.id, state: player.state }, player)
          send(socket, { type: 'distraction-sent', targetId, kind, coins: player.bank })
          broadcast(room, { type: 'distraction', from: player.name, targetId, kind, expiresAt: target.distractedUntil })
          logRoom(room, `distraction sent kind=${kind}`)
          broadcastActivity(room, 'distract', player.id, { target: targetId, kind })
          updateLeader(room)
          return
        }
        case 'face': {
          if (!room?.match || serverTime() < room.match.startAt ||
              room.match.standings.some(({ id, escapedAt }) => id === player.id && escapedAt !== undefined)) return
          if (message.tile !== null) {
            if (now - player.lastFaceAt < FACE_INTERVAL_MS) return
            player.lastFaceAt = now
          }
          broadcast(room, { type: 'face', playerId: player.id, tile: message.tile }, player)
          return
        }
        case 'state':
        case 'caught':
        case 'escaped':
        case 'back': {
          if (!room?.match) return
          const at = serverTime()
          if (at < room.match.startAt) return
          const standing = room.match.standings.find(({ id }) => id === player.id)
          if (message.type === 'back') {
            if (room.match.standings.some((row) => !row.left && row.escapedAt === undefined)) return
            room.match = undefined
            for (const member of room.members) member.ready = false
            broadcastLobby(room)
          } else if (standing.escapedAt === undefined && message.type === 'state') {
            const state = message.state
            const { painting, fakes, checkpoints, coins, heart } = room.match
            const before = player.bank
            if (!state.caught) {
              if (painting && paintingInReach(painting, state)) {
                player.hasLoot = true
                if (!player.foundPainting) broadcastActivity(room, 'painting', player.id)
                player.foundPainting = true
              }
              for (const fake of fakes) {
                if (player.openedFakes.has(fake) || !paintingInReach(fake, state)) continue
                player.openedFakes.add(fake)
                broadcastActivity(room, 'fake', player.id)
              }
              if (heart && !player.usedHeart && coinInReach(heart, state)) {
                player.hasHeart = player.usedHeart = true
              }
              coins.forEach((coin, index) => {
                if (player.collected.has(index) || !coinInReach(coin, state)) return
                player.collected.add(index)
                player.bank++
              })
            }
            // The client saves the checkpoint before the guard can catch it on that tick.
            if ((!state.caught || !player.state?.caught) && checkpoints.some((point) => checkpointInReach(point, state))) {
              player.checkpointLoot = player.hasLoot
            }
            if (state.caught) {
              player.hasLoot = player.checkpointLoot
              if (!player.reportedCaught) broadcastActivity(room, 'caught', player.id)
            }
            player.reportedCaught = state.caught
            if (player.bank !== before) send(socket, { type: 'coins', coins: player.bank })
            player.state = { ...state, loot: player.hasLoot, coins: player.bank }
            broadcast(room, { type: 'state', playerId: player.id, state: player.state }, player)
            updateLeader(room)
          } else if (standing.escapedAt === undefined && message.type === 'caught') {
            const savedByHeart = player.hasHeart && !player.state?.caught
            player.hasHeart = false
            if (savedByHeart) broadcastActivity(room, 'heart', player.id)
            else player.hasLoot = player.checkpointLoot
            if (player.state) {
              player.state = { ...player.state, loot: player.hasLoot, caught: !savedByHeart }
            }
            if (at - player.lastCaughtAt >= caughtCooldownMs && room.match.alarmCount < maxAlarms) {
              player.lastCaughtAt = at
              room.match.alarmCount++
              broadcast(room, { type: 'caught', playerId: player.id, at })
            }
            updateLeader(room)
          } else if (standing.escapedAt === undefined && message.type === 'escaped') {
            if (!player.hasLoot || !player.state || player.state.caught ||
                !exitInReach(player.exit, player.state) || at - room.match.startAt < minimumEscapeMs) {
              return reject('escape-rejected', `Bring the real ${lootName(room.map)} to your exit after 20 seconds.`)
            }
            standing.escapedAt = at
            // Keep arrival order even when two messages land in the same millisecond.
            room.match.standings.splice(room.match.standings.indexOf(standing), 1)
            room.match.standings.push(standing)
            rank(room)
            logRoom(room, 'escape accepted')
            logMatchEnd(room)
            broadcastActivity(room, 'escaped', player.id)
            updateLeader(room)
          }
          return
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
    for (const [socket, active] of unattached) {
      if (now - active >= socketIdleMs) socket.terminate()
    }
  }, Math.min(idleMs, socketIdleMs, 15_000))
  timer.unref()
  http.on('close', () => clearInterval(timer))
  return { http, sockets }
}

function makeRoom(rooms, now) {
  for (let attempt = 0; attempt < 32; attempt++) {
    let code = ''
    for (let i = 0; i < 4; i++) code += ROOM_LETTERS[randomInt(ROOM_LETTERS.length)]
    if (rooms.has(code)) continue
    const room = { code, members: [], active: now, lastRejection: -Infinity }
    rooms.set(code, room)
    return room
  }
}
