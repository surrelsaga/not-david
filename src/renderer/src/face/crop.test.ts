import { describe, expect, it } from 'vitest'
import { cropBox, FACE_H, FACE_W, PALETTE, recolour } from './crop'

describe('cropBox', () => {
  it('centres the crop horizontally and includes extra space above the face', () => {
    const { sx, sy, sw, sh } = cropBox({ x: 0.5, y: 0.5, size: 0.3 }, 320, 240)
    expect(sw / sh).toBeCloseTo(32 / 40)
    expect(sw).toBeCloseTo(320 * 0.3 * 1.05)
    expect(sx + sw / 2).toBeCloseTo(160)
    expect(sy + sh * 0.55).toBeCloseTo(120)
  })

  it('gives a near-zero head size a crop at least eight source pixels wide', () => {
    const { sw, sh } = cropBox({ x: 0.5, y: 0.5, size: 0.0001 }, 320, 240)
    expect(sw).toBe(8)
    expect(sh).toBe(10)
  })

  it('shifts the full crop inside the frame near any edge', () => {
    const left = cropBox({ x: 0, y: 0, size: 0.3 }, 320, 240)
    const right = cropBox({ x: 1, y: 1, size: 0.3 }, 320, 240)
    expect(left.sx).toBe(0)
    expect(left.sy).toBe(0)
    expect(right.sx + right.sw).toBeCloseTo(320)
    expect(right.sy + right.sh).toBeCloseTo(240)
    expect(left.sw).toBe(right.sw)
    expect(left.sh).toBe(right.sh)
  })
})

const pixel = (data: Uint8ClampedArray, i: number): string =>
  '#' + [...data.slice(i, i + 3)].map((v) => v.toString(16).padStart(2, '0')).join('')

const outline = '#0e0b1a'

function opaqueColours(data: Uint8ClampedArray): Set<string> {
  const colours = new Set<string>()
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 255) colours.add(pixel(data, i))
  return colours
}

function variedPixels(): Uint8ClampedArray {
  const data = new Uint8ClampedArray(FACE_W * FACE_H * 4)
  for (let i = 0; i < data.length; i += 4) data.set([i % 251, i % 143, i % 131, 255], i)
  return data
}

describe('recolour', () => {
  it.each(['stone', 'paint'] as const)('uses only the %s ramp and outline', (look) => {
    const data = variedPixels()
    recolour(data, FACE_W, FACE_H, look)
    const colours = opaqueColours(data)
    expect(colours.has(outline)).toBe(true)
    expect([...colours].every((colour) => [...PALETTE[look], outline].includes(colour))).toBe(true)
  })

  it.each(['skin', 'stone', 'paint'] as const)('masks the corners for %s', (look) => {
    const data = variedPixels()
    recolour(data, FACE_W, FACE_H, look)
    for (const corner of [0, FACE_W - 1, FACE_W * (FACE_H - 1), FACE_W * FACE_H - 1]) {
      expect(data[corner * 4 + 3]).toBe(0)
    }
  })

  it('posterizes skin to at most sixteen colours plus the outline', () => {
    const data = variedPixels()
    recolour(data, FACE_W, FACE_H, 'skin')
    const colours = opaqueColours(data)
    expect(colours.delete(outline)).toBe(true)
    expect(colours.size).toBeGreaterThan(1)
    expect(colours.size).toBeLessThanOrEqual(16)
  })

  it('keeps orange-tan skin in the same hue family', () => {
    const data = new Uint8ClampedArray(FACE_W * FACE_H * 4)
    for (let i = 0; i < data.length; i += 4) {
      const shade = i % 91
      data.set([130 + shade, 88 + shade, 54 + shade, 255], i)
    }
    recolour(data, FACE_W, FACE_H, 'skin')
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3] || pixel(data, i) === outline) continue
      expect(data[i]).toBeGreaterThan(data[i + 1])
      expect(data[i + 1]).toBeGreaterThan(data[i + 2])
    }
  })

  it('maps later frames to the supplied skin palette', () => {
    const first = variedPixels()
    const palette = recolour(first, FACE_W, FACE_H, 'skin')
    const next = new Uint8ClampedArray(first.length).fill(255)
    expect(recolour(next, FACE_W, FACE_H, 'skin', palette)).toBe(palette)
    const colours = opaqueColours(first)
    expect([...opaqueColours(next)].every((colour) => colours.has(colour))).toBe(true)
  })

  it('preserves the difference between light and dark skin tones', () => {
    const skin = (rgb: number[]): Uint8ClampedArray => {
      const data = new Uint8ClampedArray(FACE_W * FACE_H * 4)
      for (let i = 0; i < data.length; i += 4) data.set([...rgb, 255], i)
      recolour(data, FACE_W, FACE_H, 'skin')
      const centre = 4 * (FACE_W * 20 + 16)
      return data.slice(centre, centre + 3)
    }
    const light = skin([240, 201, 164]), dark = skin([92, 54, 36])
    light.forEach((channel, i) => expect(channel).toBeGreaterThan(dark[i]))
  })
})
