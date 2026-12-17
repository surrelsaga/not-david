import { describe, expect, it } from 'vitest'
import { hasValidMap, isLeader, isRoomLog, isThiefName, parseClientMessage } from './protocol.mjs'
import { FACE_TILE_BYTES, FACE_W, FACE_H, drawFaceTile, encodeFaceTile, readFaceTile } from './face-tile.mts'
import hall from '../renderer/src/maps/grand-hall.json'
import wing from '../renderer/src/maps/egyptian-wing.json'
import { levelFromTiled } from './heist-rules.mts'

const maxCoins = Math.max(...[hall, wing].map((map) =>
  levelFromTiled(map, 1234, 0).pickups!.filter(({ kind }) => kind === 'coin').length))
const state = { x: 455.25, y: 608, facing: -1, anim: 'climb', frozen: false, suspicion: 99, loot: true, caught: false, coins: maxCoins }

describe('client messages', () => {
  it('accepts only playable map selections and discards any map on start', () => {
    expect(parseClientMessage('{"type":"start"}')).toEqual({ type: 'start' })
    expect(parseClientMessage('{"type":"map"}')).toBeUndefined()
    for (const map of ['hall', 'egypt']) {
      expect(parseClientMessage(JSON.stringify({ type: 'map', map }))).toEqual({ type: 'map', map })
    }
    for (const map of ['tutorial', '__proto__', null, 1, ['hall']]) {
      expect(parseClientMessage(JSON.stringify({ type: 'map', map }))).toBeUndefined()
    }
    for (const map of ['hall', 'egypt', 'tutorial', null]) {
      expect(parseClientMessage(JSON.stringify({ type: 'start', map }))).toEqual({ type: 'start' })
    }
    for (const type of ['map', 'start']) {
      expect(parseClientMessage(JSON.stringify({ type, map: 'hall', seed: 1 }))).toBeUndefined()
    }
  })

  it('validates post-match lobby maps while accepting legacy lobbies', () => {
    const lobby = { type: 'lobby' as const, code: 'ABCD', playerId: '1', players: [] }
    expect(hasValidMap(lobby)).toBe(true)
    for (const map of ['hall', 'egypt', 'tutorial', null, 1, ['hall']]) {
      const frame = JSON.parse(JSON.stringify({ ...lobby, map }))
      expect(hasValidMap(frame)).toBe(map === 'hall' || map === 'egypt')
    }
  })

  it('round trips only the native face tile and its palette', () => {
    const rgba = new Uint8ClampedArray(FACE_W * FACE_H * 4)
    for (let i = 1; i < 14; i++) rgba.set([i, i + 20, i + 40, 255], i * 4)
    const tile = encodeFaceTile(rgba)!
    expect(atob(tile)).toHaveLength(FACE_TILE_BYTES)
    expect(encodeFaceTile(new Uint8ClampedArray(rgba.length * 9))).toBeUndefined()
    const raw = JSON.stringify({ type: 'face', tile })
    expect(parseClientMessage(raw)).toEqual({ type: 'face', tile })
    const decoded = new Uint8ClampedArray(rgba.length)
    drawFaceTile(readFaceTile(tile)!, decoded)
    expect(decoded).toEqual(rgba)
    expect(parseClientMessage('{"type":"face","tile":null}')).toEqual({ type: 'face', tile: null })
  })

  it.each([
    btoa('\0'.repeat(FACE_TILE_BYTES - 3)),
    btoa(String.fromCharCode(14) + '\0'.repeat(FACE_TILE_BYTES - 1))
  ])('rejects a face with the wrong length or an invalid index', (tile) => {
    expect(parseClientMessage(JSON.stringify({ type: 'face', tile }))).toBeUndefined()
  })
  it('accepts valid messages and trims names', () => {
    expect(parseClientMessage('{"type":"create","name":"  The Fox  "}')).toEqual({ type: 'create', name: 'The Fox' })
    expect(parseClientMessage('{"type":"join","name":"Élan","code":"ABYZ"}')).toEqual({ type: 'join', name: 'Élan', code: 'ABYZ' })
    expect(parseClientMessage('{"type":"ready","ready":false}')).toEqual({ type: 'ready', ready: false })
    for (const type of ['start', 'leave', 'ping', 'caught', 'escaped', 'back']) {
      expect(parseClientMessage(JSON.stringify({ type }))).toEqual({ type })
    }
    expect(parseClientMessage(JSON.stringify({ type: 'state', state }))).toEqual({ type: 'state', state })
    expect(isThiefName('1234567890123456')).toBe(true)
  })

  it('validates distraction requests with just a target and a kind', () => {
    const message = { type: 'distract', targetId: '1e19cb89-6e04-4049-8090-737b0d3e0fda', kind: 'pigeon' }
    expect(parseClientMessage(JSON.stringify(message))).toEqual(message)
    expect(parseClientMessage(JSON.stringify({ ...message, freeze: 1 }))).toBeUndefined()
    expect(parseClientMessage(JSON.stringify({ ...message, targetId: 'x'.repeat(36) }))).toBeUndefined()
    expect(parseClientMessage(JSON.stringify({ ...message, kind: 'beetle' }))).toBeUndefined()
  })

  it.each([
    '{', 'null', '[]', '{"type":"unknown"}', '{"type":"join","code":"ABCD"}',
    '{"type":"join","name":"Fox","code":"abcd"}', '{"type":"join","name":"Fox","code":"ABIO"}',
    '{"type":"join","name":"Fox","code":"ABCD\n"}', '{"type":"join","name":"Fox","code":"ABC"}',
    '{"type":"create","name":" "}', '{"type":"create","name":"12345678901234567"}',
    '{"type":"create","name":"Fox\u0000"}', '{"type":"create","name":"Fox\u202e"}',
    '{"type":"ready","ready":1}', '{"type":"start","host":true}', '{"type":"leave","playerId":"spoof"}'
  ])('rejects %s', (raw) => {
    expect(parseClientMessage(raw)).toBeUndefined()
  })

  it.each([
    { x: -1 }, { x: 1025 }, { y: 641 }, { y: null }, { facing: 0 }, { anim: 'fly' },
    { suspicion: 101 }, { suspicion: '99' }, { frozen: 1 }, { loot: 'true' }, { caught: null },
    { coins: maxCoins + 1 }, { coins: 0.5 }, { coins: undefined }, { playerId: 'fake' }
  ])('rejects invalid state fields %o', (fields) => {
    expect(parseClientMessage(JSON.stringify({ type: 'state', state: { ...state, ...fields } }))).toBeUndefined()
  })

  it('rejects oversized state and self-reported timestamps', () => {
    const raw = JSON.stringify({ type: 'state', state })
    expect(parseClientMessage(' '.repeat(2048) + raw)).toBeUndefined()
    expect(parseClientMessage(raw.replace('455.25', '1e999'))).toBeUndefined()
    expect(parseClientMessage('{"type":"caught","at":123}')).toBeUndefined()
    expect(parseClientMessage('{"type":"escaped","at":123}')).toBeUndefined()
  })
})

describe('room updates', () => {
  const actor = '1e19cb89-6e04-4049-8090-737b0d3e0fda'
  const target = 'a39f26a7-f6bb-4fe5-9d5f-98faad42ac01'

  it('only accepts structured room logs from the server', () => {
    const send = { type: 'log', event: 'distract', actor, target, kind: 'pigeon' }
    expect(isRoomLog(send)).toBe(true)
    expect(isRoomLog({ type: 'log', event: 'caught', actor })).toBe(true)
    expect(isRoomLog({ ...send, target: actor })).toBe(false)
    expect(isRoomLog({ ...send, actor: 'Fox' })).toBe(false)
    expect(isRoomLog({ ...send, kind: 'cat' })).toBe(false)
    expect(isRoomLog({ ...send, text: 'forged' })).toBe(false)
    expect(isRoomLog({ type: 'log', event: 'unknown', actor })).toBe(false)
    expect(parseClientMessage(JSON.stringify(send))).toBeUndefined()
  })

  it('validates leader updates and a cleared leader', () => {
    expect(isLeader({ type: 'leader', playerId: actor })).toBe(true)
    expect(isLeader({ type: 'leader', playerId: null })).toBe(true)
    expect(isLeader({ type: 'leader', playerId: 'Fox' })).toBe(false)
    expect(isLeader({ type: 'leader' })).toBe(false)
  })
})
