import { describe, expect, it } from 'vitest'
import { facePresent, validationMessage } from './messages'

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

it('keeps a ready face present through lighting and frame rate warnings', () => {
  expect(facePresent(true, 5)).toBe(true)
  expect(facePresent(true, 11)).toBe(true)
  expect(facePresent(true, 1)).toBe(false)
  expect(facePresent(false, 0)).toBe(false)
})
