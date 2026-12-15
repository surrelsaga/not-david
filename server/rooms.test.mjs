import { once } from 'node:events'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { createRoomServer } from './rooms.mjs'

describe('room server', () => {
  let running
  let clients
  let url

  async function listen(options) {
    running = createRoomServer(options)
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
    socket.on('message', (raw) => {
      const message = JSON.parse(raw.toString())
      const waiter = waiters.shift()
      if (waiter) waiter(message)
      else queue.push(message)
    })
    await once(socket, 'open')
    return {
      socket,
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

  it('creates, joins, hands off the host and deletes an empty room', async () => {
    await listen()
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
    await listen()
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
    expect(a.startAt).toBeGreaterThan(pong.now)
    expect((await join(lobby.code)).reply.message).toBe('The game already started.')
  })

  it.each(['bad JSON', 'oversized', 'binary', 'rate'])('drops %s traffic', async (kind) => {
    await listen()
    const { host, lobby } = await create()
    const closed = once(host.socket, 'close')
    if (kind === 'bad JSON') host.socket.send('{')
    if (kind === 'oversized') host.socket.send('x'.repeat(2049))
    if (kind === 'binary') host.socket.send(Buffer.from('{"type":"ping"}'))
    if (kind === 'rate') for (let i = 0; i < 40; i++) host.send({ type: 'ping' })
    await closed
    expect((await join(lobby.code)).reply.message).toBe('Room not found.')
  })

  it('closes idle rooms', async () => {
    await listen({ idleMs: 50 })
    const { host, lobby } = await create()
    await once(host.socket, 'close')
    expect((await join(lobby.code)).reply.message).toBe('Room not found.')
  })
})
