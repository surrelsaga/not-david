import { expect, it, vi } from 'vitest'
import { RemoteFaces } from './remote'

it('removes textures and zeroes canvases on expiry, peer departure and full cleanup', () => {
  const remove = vi.fn()
  const faces = new RemoteFaces(remove)
  const a = { width: 48, height: 60 }
  const b = { ...a }, c = { ...a }
  faces.set('a', a, 100)
  faces.set('b', b, 100)
  faces.set('c', c, 100)
  faces.set('a', a, 500)
  expect(faces.get('a', 2499)).toBe(a)
  expect(faces.get('a', 2500)).toBeUndefined()
  faces.remove('b')
  faces.clear()
  faces.clear()
  expect(remove.mock.calls).toEqual([['a'], ['b'], ['c']])
  for (const canvas of [a, b, c]) expect(canvas).toEqual({ width: 0, height: 0 })
  expect(faces.get('c', 200)).toBeUndefined()
})
