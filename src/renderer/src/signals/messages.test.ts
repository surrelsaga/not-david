import { describe, expect, it } from 'vitest'
import { validationMessage } from './messages'

describe('validationMessage', () => {
  it.each([
    [1, "Can't see you."],
    [2, 'Only one face, please.'],
    [3, 'Centre your face.'],
    [5, 'Too dark.'],
    [6, 'Too bright.'],
    [12, 'Hold still.'],
    [13, 'Move back.'],
    [14, 'Come closer.'],
    [17, 'Look at the screen.']
  ])('uses friendly text for code %i', (code, message) => {
    expect(validationMessage(code, 'SDK hint')).toBe(message)
  })

  it('shows nothing for code zero', () => {
    expect(validationMessage(0, 'Old SDK hint')).toBe('')
  })

  it('uses the SDK hint for an unmapped code', () => {
    expect(validationMessage(10, 'Camera is adjusting.')).toBe('Camera is adjusting.')
  })

  it('uses a generic line when the hint is empty or blank', () => {
    expect(validationMessage(4, '')).toBe('Adjust your camera and try again.')
    expect(validationMessage(999, ' ')).toBe('Adjust your camera and try again.')
  })
})
