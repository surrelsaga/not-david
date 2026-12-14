import { describe, expect, it } from 'vitest'
import { PAL, snapToPalette } from './palette'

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
})
