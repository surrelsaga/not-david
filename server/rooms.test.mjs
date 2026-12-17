import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import egypt from '../src/renderer/src/maps/egyptian-wing.json' with { type: 'json' }
import hall from '../src/renderer/src/maps/grand-hall.json' with { type: 'json' }
import { createRoomServer } from './rooms.mjs'
import { levelFromTiled } from '../src/shared/heist-rules.mts'
import { FACE_TILE_BYTES } from '../src/shared/face-tile.mts'

describe('room server', () => {
  let running
  let clients
  let url

  async function listen(options) {
    running = createRoomServer({ log: () => {}, ...options })
    running.http.listen(0, '127.0.0.1')
    await once(running.http, 'listening')
    url = 'ws://127.0.0.1:' + running.http.address().port
  }

  beforeEach(() => { clients = [] })
  afterEach(async () => {
    for (const socket of clients) socket.terminate()
    if (running) {
      await Promise.all([
        new Promise((resolve) => running.sockets.close(resolve)),
        new Promise((resolve, reject) => running.http.close((error) => error ? reject(error) : resolve()))
      ])
    }
  })

  async function connect() {
    const socket = new WebSocket(url)
    clients.push(socket)
    const queue = []
    const waiters = []
    const updates = []
    socket.on('message', (raw) => {
      const message = JSON.parse(raw.toString())
      if (message.type === 'log' || message.type === 'leader') {
        updates.push(message)
        return
      }
      const waiter = waiters.shift()
      if (waiter) waiter(message)
      else queue.push(message)
    })
    await once(socket, 'open')
    return {
      socket, updates,
      send: (message) => socket.send(JSON.stringify(message)),
      next: () => queue.length ? Promise.resolve(queue.shift()) : new Promise((resolve) => waiters.push(resolve))
    }
  }

  async function create(name = 'Fox') {
    const host = await connect()
    host.send({ type: 'create', name })
    return { host, lobby: await host.next() }
  }

  async function join(code, name = 'Cat') {
    const guest = await connect()
    guest.send({ type: 'join', code, name })
    return { guest, reply: await guest.next() }
  }

  const thiefState = { facing: 1, anim: 'idle', frozen: false, suspicion: 0, loot: false, caught: false, coins: 0 }
  const report = (client, { x, y }, fields) => client.send({
    type: 'state', state: { ...thiefState, x, y, ...fields }
  })

  async function startPair(options) {
    await listen({ startDelayMs: 0, minimumEscapeMs: 0, ...options })
    const { host, lobby } = await create()
    const { guest, reply } = await join(lobby.code)
    await host.next()
    for (const client of [host, guest]) {
      client.send({ type: 'ready', ready: true })
      await Promise.all([host.next(), guest.next()])
    }
    host.send({ type: 'start' })
    const [start] = await Promise.all([host.next(), guest.next()])
    return { host, guest, hostId: lobby.playerId, guestId: reply.playerId, level: levelFromTiled(hall, start.seed, 0) }
  }

  it('creates, joins, hands off the host and deletes an empty room', async () => {
    await listen({ joinCooldownMs: 0 })
    const { host, lobby } = await create()
    expect(lobby).toMatchObject({ type: 'lobby', players: [{ id: lobby.playerId, name: 'Fox', host: true, ready: false }] })
    const { guest, reply } = await join(lobby.code)
    expect(reply.players).toHaveLength(2)
    expect((await host.next()).players).toEqual(reply.players)
    host.send({ type: 'leave' })
    expect((await guest.next()).players).toEqual([{ id: reply.playerId, name: 'Cat', host: true, ready: false }])
    guest.send({ type: 'leave' })
    guest.send({ type: 'join', name: 'Cat', code: lobby.code })
    expect(await guest.next()).toEqual({ type: 'error', message: 'Room not found.' })
  })

  it('rejects unknown and full rooms', async () => {
    await listen()
    expect((await join('AAAA')).reply.message).toBe('Room not found.')
    const { lobby } = await create()
    for (let i = 2; i <= 4; i++) expect((await join(lobby.code)).reply.players).toHaveLength(i)
    expect((await join(lobby.code)).reply.message).toBe('Room is full.')
  })

  it('requires the host and all players ready, synchronizes start, and rejects a late join', async () => {
    const lines = []
    await listen({ log: (line) => lines.push(line) })
    const { host, lobby } = await create()
    const { guest } = await join(lobby.code)
    await host.next()
    guest.send({ type: 'start' })
    expect((await guest.next()).message).toBe('Only the host can start.')
    host.send({ type: 'start' })
    expect((await host.next()).type).toBe('error')
    for (const player of [host, guest]) {
      player.send({ type: 'ready', ready: true })
      await Promise.all([host.next(), guest.next()])
    }
    host.send({ type: 'ping' })
    const pong = await host.next()
    expect(pong).toMatchObject({ type: 'pong', now: expect.any(Number) })
    host.send({ type: 'start' })
    const [a, b] = await Promise.all([host.next(), guest.next()])
    expect(a).toEqual(b)
    expect(a).toMatchObject({ type: 'start', seed: expect.any(Number), startAt: expect.any(Number) })
    expect(a.map).toBe('hall')
    expect(a.startAt).toBeGreaterThan(pong.now)
    expect((await join(lobby.code)).reply.message).toBe('The game already started.')
    expect(lines.filter((line) => / (joined|rejected|started) /.test(line))).toEqual([
      `[room ${lobby.code}] joined players=2`,
      `[room ${lobby.code}] rejected reason=Only the host can start.`,
      `[room ${lobby.code}] started players=2`
    ])
    expect(lines.join('\n')).not.toMatch(/Fox|Cat/)
  })

  it.each(['bad JSON', 'oversized', 'binary', 'rate'])('drops %s traffic', async (kind) => {
    await listen()
    const { host, lobby } = await create()
    const closed = once(host.socket, 'close')
    if (kind === 'bad JSON') host.socket.send('{')
    if (kind === 'oversized') host.socket.send('x'.repeat(2049))
    if (kind === 'binary') host.socket.send(Buffer.from('{"type":"ping"}'))
    if (kind === 'rate') for (let i = 0; i < 160; i++) host.send({ type: 'ping' })
    await closed
    expect((await join(lobby.code)).reply.message).toBe('Room not found.')
  })

  it('closes idle rooms', async () => {
    await listen({ idleMs: 50 })
    const { host, lobby } = await create()
    await once(host.socket, 'close')
    expect((await join(lobby.code)).reply.message).toBe('Room not found.')
  })

  it('caps rooms and connections', async () => {
    await listen({ maxRooms: 1, maxConnections: 2 })
    await create()
    const second = await connect()
    second.send({ type: 'create', name: 'Owl' })
    expect((await second.next()).message).toBe('Too many rooms. Try again later.')
    const third = new WebSocket(url)
    clients.push(third)
    const [error] = await once(third, 'error')
    expect(error.message).toContain('503')
  })

  it('closes idle unattached sockets and slow readers', async () => {
    await listen({ socketIdleMs: 50 })
    const idle = await connect()
    await once(idle.socket, 'close')
    const { host } = await create()
    const [serverSocket] = running.sockets.clients
    Object.defineProperty(serverSocket, 'bufferedAmount', { value: 64_001 })
    const closed = once(host.socket, 'close')
    host.send({ type: 'ping' })
    await closed
  })

  it('limits join attempts and closes the socket after five failed joins', async () => {
    await listen({ joinCooldownMs: 30 })
    const client = await connect()
    const attempt = () => client.send({ type: 'join', code: 'AAAA', name: 'Owl' })
    attempt()
    expect((await client.next()).message).toBe('Room not found.')
    attempt()
    expect((await client.next()).message).toBe('Wait a second before trying again.')
    for (let i = 0; i < 3; i++) {
      await delay(35)
      attempt()
      expect((await client.next()).message).toBe('Room not found.')
    }
    await delay(35)
    const closed = once(client.socket, 'close')
    attempt()
    await closed
  })

  it('charges earned coins for any-time sends and releases a busy target after four seconds', async () => {
    const { host, guest, guestId, level } = await startPair()
    const sendPigeon = () => host.send({ type: 'distract', kind: 'pigeon', targetId: guestId })
    report(host, level.entrances[0], { coins: 15 })
    expect((await guest.next()).state.coins).toBe(0)
    report(guest, level.entrances[1])
    expect((await host.next()).state.frozen).toBe(false)
    sendPigeon()
    expect(await host.next()).toMatchObject({ type: 'distraction-rejected', message: 'Not enough coins.' })

    const coins = level.pickups.filter(({ kind }) => kind === 'coin')
    for (const [i, coin] of coins.slice(0, 4).entries()) {
      report(host, coin)
      expect(await host.next()).toEqual({ type: 'coins', coins: i + 1 })
      expect((await guest.next()).state.coins).toBe(i + 1)
      report(host, coin)
      expect((await guest.next()).state.coins).toBe(i + 1)
    }

    host.send({ type: 'ping' })
    const before = await host.next()
    sendPigeon()
    expect(await host.next()).toMatchObject({ type: 'distraction-sent', coins: 2 })
    expect((await guest.next()).state.coins).toBe(2)
    const incoming = await guest.next()
    expect(incoming).toMatchObject({ type: 'distraction', from: 'Fox', targetId: guestId, kind: 'pigeon' })
    expect(await host.next()).toEqual(incoming)
    host.send({ type: 'ping' })
    const after = await host.next()
    expect(incoming.expiresAt).toBeGreaterThanOrEqual(before.now + 4000)
    expect(incoming.expiresAt).toBeLessThanOrEqual(after.now + 4000)
    sendPigeon()
    expect(await host.next()).toMatchObject({ type: 'distraction-rejected', message: 'That thief is busy.' })

    await delay(incoming.expiresAt - after.now + 20)
    sendPigeon()
    expect(await host.next()).toMatchObject({ type: 'distraction-sent', coins: 0 })
    expect((await guest.next()).state.coins).toBe(0)
    expect(await guest.next()).toMatchObject({ type: 'distraction', expiresAt: expect.any(Number) })
  }, 10_000)

  it('chooses the leader, charges the discounted price and relays validated room events', async () => {
    const { host, guest, hostId, guestId, level } = await startPair()
    const coins = level.pickups.filter(({ kind }) => kind === 'coin')
    const sync = async (client) => {
      client.send({ type: 'ping' })
      expect((await client.next()).type).toBe('pong')
    }
    const latestLeader = (client) => client.updates.filter(({ type }) => type === 'leader').at(-1)?.playerId
    const events = (client) => client.updates.filter(({ type }) => type === 'log')
    const move = async (client, other, point, fields) => {
      report(client, point, fields)
      expect((await other.next()).type).toBe('state')
      await sync(other)
    }
    const pickCoin = async (client, other, point) => {
      report(client, point)
      expect((await client.next()).type).toBe('coins')
      expect((await other.next()).type).toBe('state')
      await sync(other)
    }
    expect(host.updates).toEqual([])
    for (const coin of coins.slice(0, 2)) await pickCoin(host, guest, coin)
    expect(latestLeader(guest)).toBe(hostId)
    for (const coin of coins.slice(0, 2)) await pickCoin(guest, host, coin)
    expect(latestLeader(host)).toBeNull()
    await pickCoin(guest, host, coins[2])
    expect(latestLeader(host)).toBe(guestId)
    await move(host, guest, level.painting)
    expect(latestLeader(guest)).toBe(hostId)
    await move(guest, host, level.painting, { frozen: true })
    expect(latestLeader(host)).toBe(guestId)

    host.send({ type: 'distract', targetId: guestId, kind: 'spider' })
    expect(await host.next()).toMatchObject({ type: 'distraction-sent', coins: 0 })
    expect((await guest.next()).state.coins).toBe(0)
    expect(await guest.next()).toMatchObject({ type: 'distraction', kind: 'spider' })
    expect(await host.next()).toMatchObject({ type: 'distraction', targetId: guestId })
    await sync(host)
    expect(events(host).at(-1)).toEqual({ type: 'log', event: 'distract', actor: hostId, target: guestId, kind: 'spider' })

    await move(guest, host, level.painting, { caught: true })
    expect(latestLeader(host)).toBe(hostId)
    await move(guest, host, level.painting, { caught: true })
    await move(guest, host, level.fakes[0])
    await move(guest, host, level.fakes[0], { caught: true })
    expect(events(host).filter(({ actor, event }) => actor === guestId && event === 'caught')).toHaveLength(1)
    expect(events(host)).toContainEqual({ type: 'log', event: 'fake', actor: guestId })
    await move(host, guest, level.painting)
    expect(events(guest).filter(({ actor, event }) => actor === hostId && event === 'painting')).toHaveLength(1)

    await move(host, guest, level.exit)
    host.send({ type: 'escaped' })
    expect((await guest.next()).type).toBe('ranking')
    expect((await host.next()).type).toBe('ranking')
    await sync(guest)
    expect(latestLeader(guest)).toBe(guestId)
    expect(events(guest).at(-1)).toEqual({ type: 'log', event: 'escaped', actor: hostId })
    guest.send({ type: 'leave' })
    expect((await host.next()).type).toBe('left')
    expect((await host.next()).type).toBe('ranking')
    await sync(host)
    expect(latestLeader(host)).toBeNull()
    expect(events(host).at(-1)).toEqual({ type: 'log', event: 'left', actor: guestId })
  })

  it('rejects early escapes even with the painting, and limits alarms per player and per match', async () => {
    const { host, guest, level } = await startPair({ minimumEscapeMs: undefined, maxAlarms: 2 })
    report(host, level.painting)
    expect((await guest.next()).state.loot).toBe(true)
    report(host, level.exit)
    expect((await guest.next()).state.loot).toBe(true)
    host.send({ type: 'escaped' })
    expect(await host.next()).toMatchObject({ type: 'escape-rejected' })
    host.send({ type: 'caught' })
    for (const client of [host, guest]) expect(await client.next()).toMatchObject({ type: 'caught' })
    host.send({ type: 'caught' })
    host.send({ type: 'ping' })
    expect((await host.next()).type).toBe('pong')
    guest.send({ type: 'caught' })
    for (const client of [host, guest]) expect(await client.next()).toMatchObject({ type: 'caught' })
    await delay(1500)
    host.send({ type: 'caught' })
    for (const client of [host, guest]) {
      client.send({ type: 'ping' })
      expect((await client.next()).type).toBe('pong')
    }
  })

  it('starts on the new map when the host toggles and immediately starts', async () => {
    await listen()
    const { host, lobby } = await create()
    const { guest } = await join(lobby.code)
    await host.next()
    for (const client of [host, guest]) {
      client.send({ type: 'ready', ready: true })
      await Promise.all([host.next(), guest.next()])
    }
    host.send({ type: 'map', map: 'egypt' })
    host.send({ type: 'start' })
    for (const client of [host, guest]) {
      expect(await client.next()).toMatchObject({ type: 'lobby', map: 'egypt' })
      expect(await client.next()).toMatchObject({ type: 'start', map: 'egypt' })
    }
  })

  it('lets only the host choose the wing and checks its coins, mask and exit', async () => {
    await listen({ startDelayMs: 0, minimumEscapeMs: 0 })
    const { host, lobby } = await create()
    const { guest, reply } = await join(lobby.code)
    expect(reply.map).toBe('hall')
    await host.next()
    guest.send({ type: 'map', map: 'egypt' })
    expect((await guest.next()).message).toBe('Only the host can change the map.')
    host.send({ type: 'map', map: 'egypt' })
    for (const client of [host, guest]) expect((await client.next()).map).toBe('egypt')
    for (const client of [host, guest]) {
      client.send({ type: 'ready', ready: true })
      await Promise.all([host.next(), guest.next()])
    }
    host.send({ type: 'start', map: 'hall' }) // stale lobby snapshot from an older client
    const start = await host.next()
    expect(start.map).toBe('egypt')
    expect(await guest.next()).toEqual(start)
    host.send({ type: 'map', map: 'hall' })
    expect((await host.next()).message).toBe('The game already started.')
    const level = levelFromTiled(egypt, start.seed, 0)
    report(host, level.pickups.find(({ kind }) => kind === 'coin'))
    expect(await host.next()).toMatchObject({ type: 'coins', coins: 1 })
    await guest.next()
    report(host, level.fakes[0], { loot: true })
    expect((await guest.next()).state.loot).toBe(false)
    host.send({ type: 'escaped' })
    expect((await host.next()).message).toContain('the real mask')
    report(host, level.painting)
    expect((await guest.next()).state.loot).toBe(true)
    report(host, level.exit)
    await guest.next()
    host.send({ type: 'escaped' })
    expect((await host.next()).type).toBe('ranking')
  })

  it('requires the real painting and the thief’s own entrance', async () => {
    const { host, guest, level } = await startPair()
    const rejectEscape = async () => {
      host.send({ type: 'escaped' })
      expect(await host.next()).toMatchObject({ type: 'escape-rejected' })
    }
    report(host, level.fakes[0], { loot: true })
    expect((await guest.next()).state.loot).toBe(false)
    report(host, level.exit, { loot: true })
    expect((await guest.next()).state.loot).toBe(false)
    await rejectEscape()

    report(host, level.painting)
    expect((await guest.next()).state.loot).toBe(true)
    await rejectEscape()
    report(host, level.entrances[1])
    expect((await guest.next()).state.loot).toBe(true)
    await rejectEscape()
  })

  it.each(['drops unsaved loot', 'drops loot saved at a lantern', 'keeps loot with a heart'])('%s on a caught message', async (behavior) => {
    const { host, guest, level } = await startPair()
    const stateAt = async (position) => {
      report(host, position)
      return (await guest.next()).state
    }
    expect((await stateAt(level.painting)).loot).toBe(true)
    if (behavior === 'drops loot saved at a lantern') await stateAt(level.checkpoints[0])
    if (behavior === 'keeps loot with a heart') await stateAt(level.pickups.find(({ kind }) => kind === 'heart'))
    await stateAt(level.exit)
    host.send({ type: 'caught' })
    for (const client of [host, guest]) expect(await client.next()).toMatchObject({ type: 'caught' })

    const rejectEscape = async () => {
      host.send({ type: 'escaped' })
      expect(await host.next()).toMatchObject({ type: 'escape-rejected' })
    }
    if (behavior !== 'keeps loot with a heart') {
      await rejectEscape()
      expect((await stateAt(level.checkpoints[0])).loot).toBe(false)
      await stateAt(level.exit)
      await rejectEscape()
      expect((await stateAt(level.painting)).loot).toBe(true)
      await stateAt(level.exit)
    }
    host.send({ type: 'escaped' })
    expect(await host.next()).toMatchObject({ type: 'ranking' })
  })

  it('drops loot saved at a lantern on a caught state and lets the thief retake it', async () => {
    const { host, guest, level } = await startPair()
    const stateAt = async (position, fields) => {
      report(host, position, fields)
      return (await guest.next()).state
    }
    expect((await stateAt(level.painting)).loot).toBe(true)
    expect((await stateAt(level.checkpoints[0])).loot).toBe(true)
    expect(await stateAt(level.exit, { caught: true, loot: true })).toMatchObject({ caught: true, loot: false })
    expect((await stateAt(level.checkpoints[0], { loot: true })).loot).toBe(false)
    expect((await stateAt(level.painting)).loot).toBe(true)
  })

  it('relays state and alarms within a room and ranks escapes after the host leaves', async () => {
    await listen({ startDelayMs: 0, minimumEscapeMs: 0 })
    const { host, lobby } = await create()
    const { host: outsider } = await create('Owl')
    const { guest, reply } = await join(lobby.code)
    await host.next()
    const { guest: third, reply: thirdLobby } = await join(lobby.code, 'Crow')
    const players = [host, guest, third]
    await Promise.all([host.next(), guest.next()])
    for (const player of players) {
      player.send({ type: 'ready', ready: true })
      await Promise.all(players.map((client) => client.next()))
    }
    host.send({ type: 'start' })
    const [start] = await Promise.all(players.map((client) => client.next()))
    const state = { x: 200, y: 608, facing: 1, anim: 'idle', frozen: true, suspicion: 70, loot: false, caught: false, coins: 2 }
    host.send({ type: 'state', state })
    for (const other of [guest, third]) expect(await other.next()).toEqual({ type: 'state', playerId: lobby.playerId, state: { ...state, coins: 0 } })
    host.send({ type: 'caught' })
    const alarms = await Promise.all(players.map((client) => client.next()))
    expect(alarms[0]).toMatchObject({ type: 'caught', playerId: lobby.playerId, at: expect.any(Number) })
    expect(alarms[0].at).toBeGreaterThanOrEqual(start.startAt)
    expect(alarms[1]).toEqual(alarms[0])
    expect(alarms[2]).toEqual(alarms[0])
    host.send({ type: 'leave' })
    for (const other of [guest, third]) {
      expect(await other.next()).toEqual({ type: 'left', playerId: lobby.playerId })
      expect((await other.next()).standings.at(-1)).toEqual({ id: lobby.playerId, left: true })
    }
    third.send({ type: 'escaped' })
    expect(await third.next()).toMatchObject({ type: 'escape-rejected' })
    report(third, levelFromTiled(hall, start.seed, 2).painting)
    expect((await guest.next()).state.loot).toBe(true)
    report(third, levelFromTiled(hall, start.seed, 2).exit)
    expect((await guest.next()).state.loot).toBe(true)
    third.send({ type: 'escaped' })
    const first = await guest.next()
    expect(first).toEqual(await third.next())
    expect(first.standings).toEqual([
      { id: thirdLobby.playerId, escapedAt: expect.any(Number) }, { id: reply.playerId }, { id: lobby.playerId, left: true }
    ])
    third.send({ type: 'back' })
    third.send({ type: 'ping' })
    expect((await third.next()).type).toBe('pong')
    report(guest, levelFromTiled(hall, start.seed, 1).painting)
    expect((await third.next()).state.loot).toBe(true)
    report(guest, levelFromTiled(hall, start.seed, 1).exit)
    expect((await third.next()).state.loot).toBe(true)
    guest.send({ type: 'escaped' })
    const second = await guest.next()
    expect(second).toEqual(await third.next())
    expect(second.standings.slice(0, 2)).toEqual([
      first.standings[0], { id: reply.playerId, escapedAt: expect.any(Number) }
    ])
    guest.send({ type: 'back' })
    const [guestLobby, newLobby] = await Promise.all([guest.next(), third.next()])
    expect(guestLobby).toMatchObject({ type: 'lobby', code: lobby.code, players: [
      { id: reply.playerId, host: true, ready: false }, { id: thirdLobby.playerId, host: false, ready: false }
    ] })
    expect(newLobby.players).toEqual(guestLobby.players)
    outsider.send({ type: 'ping' })
    expect((await outsider.next()).type).toBe('pong')
  })

  it.each(['short', 'invalid index'])('relays a valid face only in its match and drops a %s face', async (kind) => {
    await listen({ startDelayMs: 0 })
    const { host, lobby } = await create()
    const { host: outsider } = await create('Owl')
    const { guest } = await join(lobby.code)
    await host.next()
    const tile = btoa('\u0001' + '\0'.repeat(FACE_TILE_BYTES - 1))
    host.send({ type: 'face', tile })
    host.send({ type: 'ping' })
    expect((await host.next()).type).toBe('pong')
    for (const client of [host, guest]) {
      client.send({ type: 'ready', ready: true })
      expect((await host.next()).type).toBe('lobby')
      expect((await guest.next()).type).toBe('lobby')
    }
    host.send({ type: 'start' })
    await Promise.all([host.next(), guest.next()])
    host.send({ type: 'face', tile })
    expect(await guest.next()).toEqual({ type: 'face', playerId: lobby.playerId, tile })
    host.send({ type: 'face', tile: null })
    expect(await guest.next()).toEqual({ type: 'face', playerId: lobby.playerId, tile: null })
    outsider.send({ type: 'ping' })
    expect((await outsider.next()).type).toBe('pong')
    const closed = once(host.socket, 'close')
    const invalid = kind === 'short' ? tile.slice(4) : '4' + tile.slice(1)
    host.send({ type: 'face', tile: invalid })
    await closed
    expect(await guest.next()).toEqual({ type: 'left', playerId: lobby.playerId })
  })
})
