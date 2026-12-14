import { expect, it } from 'vitest'
import { applyFace, createFaceState } from './face'
import { createSignalSession } from './session'

it('clears the active frame, face history and baseline when a session ends', () => {
  const session = createSignalSession()
  const signals = {
    ready: true,
    source: {} as HTMLVideoElement,
    validationCode: 1,
    validationHint: 'Move closer'
  }
  session.setBaseline({ x: 0.5, y: 0.5, size: 0.3 })
  applyFace(session.face, {
    blinking: [{ timestamp: 1, detected: true }],
    talking: [{ timestamp: 1, detected: true }],
    landmarks: [{ value: [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.8 }] }]
  }, { w: 1280, h: 720 })

  session.reset(signals)

  expect(session.face).toEqual(createFaceState())
  expect(session.baseline).toBeNull()
  expect(signals).toEqual({ ready: false, source: null, validationCode: 0, validationHint: '' })
})
