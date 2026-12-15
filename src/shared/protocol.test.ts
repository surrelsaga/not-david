import { describe, expect, it } from 'vitest'
import { isThiefName, parseClientMessage } from './protocol.mjs'

describe('client messages', () => {
  it('accepts valid messages and trims names', () => {
    expect(parseClientMessage('{"type":"create","name":"  The Fox  "}')).toEqual({ type: 'create', name: 'The Fox' })
    expect(parseClientMessage('{"type":"join","name":"Élan","code":"ABYZ"}')).toEqual({ type: 'join', name: 'Élan', code: 'ABYZ' })
    expect(parseClientMessage('{"type":"ready","ready":false}')).toEqual({ type: 'ready', ready: false })
    for (const type of ['start', 'leave', 'ping']) expect(parseClientMessage(JSON.stringify({ type }))).toEqual({ type })
    expect(isThiefName('1234567890123456')).toBe(true)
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
})
