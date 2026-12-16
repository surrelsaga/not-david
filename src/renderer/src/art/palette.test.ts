import { describe, expect, it } from 'vitest'
import { EGYPT_PAL_KEYS, HALL_PAL_KEYS, PAL, snapToPalette } from './palette'

describe('snapToPalette', () => {
  it('snaps opaque pixels to the nearest weighted palette color without mutating input', () => {
    const pixels = new Uint8ClampedArray([15, 12, 27, 255, 158, 193, 232, 255, 111, 122, 151, 255])
    // Weighted RGB favors the moon blue over the violet for the last sample.
    expect([...snapToPalette(pixels)]).toEqual([14, 11, 26, 255, 158, 192, 232, 255, 90, 122, 176, 255])
    expect([...pixels]).toEqual([15, 12, 27, 255, 158, 193, 232, 255, 111, 122, 151, 255])
  })

  it('preserves alpha and leaves existing palette colors unchanged', () => {
    const pixels = new Uint8ClampedArray([
      28, 140, 21, 0, 28, 140, 21, 128,
      ...Object.values(PAL).flatMap((n) => [n >> 16, (n >> 8) & 255, n & 255, 255])
    ])
    expect(snapToPalette(pixels)).toEqual(pixels)
  })

  it('covers all PAL keys across HALL_PAL_KEYS and the 10 Egyptian warm colours', () => {
    const egyptOnly = ['tomb0', 'tomb1', 'sand0', 'sand1', 'sand2', 'sand3', 'flame0', 'flame1', 'lapis0', 'lapis1']
    expect(new Set([...HALL_PAL_KEYS, ...egyptOnly])).toEqual(new Set(Object.keys(PAL)))
    expect(HALL_PAL_KEYS.length).toBe(30)
    expect(Object.keys(PAL).length).toBe(40)
  })

  it('snaps Egyptian assets strictly within EGYPT_PAL_KEYS without cool hall colours', () => {
    const allowed = new Set<number>(EGYPT_PAL_KEYS.map((k) => PAL[k]))
    const samples = new Uint8ClampedArray([
      210, 190, 150, 255, // sandstone -> sand3 (never marble)
      235, 125, 45, 255,  // ember -> flame1
      58, 140, 165, 255,  // turquoise -> lapis1
      18, 12, 10, 255     // tomb shadow -> tomb0 (never night0)
    ])
    const snapped = snapToPalette(samples, EGYPT_PAL_KEYS)
    for (let i = 0; i < snapped.length; i += 4) {
      const rgb = (snapped[i] << 16) | (snapped[i + 1] << 8) | snapped[i + 2]
      expect(allowed.has(rgb)).toBe(true)
    }
  })
})
