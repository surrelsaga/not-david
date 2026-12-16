import { describe, expect, it } from 'vitest'
import { faceLost, facePresent, validationMessage } from './messages'

describe('validationMessage', () => {
  it.each([
    [1, "Can't see you."],
    [2, 'Only one face, please.'],
    [3, 'Centre your face.'],
    [5, 'Too dark.'],
    [6, 'Too bright.'],
    [10, 'Adjusting camera…'],
    [11, 'Camera is running slow.\nMore light usually helps.'],
    [12, 'Hold still.'],
    [13, 'Move back.'],
    [14, 'Come closer.'],
    [15, 'Lower your face in the frame.'],
    [16, 'Raise your face in the frame.'],
    [17, 'Look at the screen.']
  ])('uses friendly text for code %i', (code, message) => {
    expect(validationMessage(code)).toBe(message)
  })

  it('shows nothing for a clear code', () => {
    expect(validationMessage(0)).toBe('')
  })

  it('uses a generic line for an unmapped code', () => {
    expect(validationMessage(4)).toBe('Adjust your camera and try again.')
    expect(validationMessage(999)).toBe('Adjust your camera and try again.')
  })
})

it.each([0, 3, 5, 11, 16])('expires a face after 700 ms even with validation %i', (validationCode) => {
  const signals = { ready: true, validationCode, lastFaceAt: 100 }
  expect(faceLost(signals, 799)).toBe(false)
  expect(faceLost(signals, 800)).toBe(true)
  expect(facePresent({ ...signals, lastFaceAt: performance.now() })).toBe(true)
})

it('distinguishes startup from explicit no-face and keeps the sim untimed', () => {
  expect(faceLost({ ready: false, validationCode: 0 })).toBe(false)
  expect(faceLost({ ready: false, validationCode: 1 })).toBe(true)
  expect(facePresent({ ready: true, validationCode: 1 })).toBe(false)
  expect(facePresent({ ready: true, validationCode: 0 })).toBe(true)
  expect(facePresent({ ready: false, validationCode: 0 })).toBe(false)
})
