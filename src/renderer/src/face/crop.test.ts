import { describe, expect, it } from 'vitest'
import { cropBox, FACE_H, FACE_W, PALETTE, recolour } from './crop'

describe('cropBox', () => {
  it('centres the crop horizontally and includes extra space above the face', () => {
    const { sx, sy, sw, sh } = cropBox({ x: 0.5, y: 0.5, size: 0.3 }, 320, 240)
    expect(sw / sh).toBeCloseTo(FACE_W / FACE_H)
    expect(sw).toBeCloseTo(320 * 0.3 * 1.35)
    expect(sx + sw / 2).toBeCloseTo(160)
    expect(sy + sh * 0.55).toBeCloseTo(120)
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

describe('recolour', () => {
  it.each(['skin', 'stone', 'paint'] as const)('uses only the %s palette and masks the ellipse', (look) => {
    const data = new Uint8ClampedArray(FACE_W * FACE_H * 4)
    for (let i = 0; i < data.length; i += 4) data.set([i % 251, i % 143, i % 131, 255], i)
    recolour(data, FACE_W, FACE_H, look)
    for (const corner of [0, FACE_W - 1, FACE_W * (FACE_H - 1), FACE_W * FACE_H - 1]) {
      expect(data[corner * 4 + 3]).toBe(0)
    }
    const colours = new Set<string>()
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) colours.add(pixel(data, i))
    expect(colours.has('#0e0b1a')).toBe(true)
    expect([...colours].every((colour) => [...PALETTE[look], '#0e0b1a'].includes(colour))).toBe(true)
  })

  it('preserves the difference between light and dark skin tones', () => {
    const skin = (rgb: number[]): string => {
      const data = new Uint8ClampedArray(FACE_W * FACE_H * 4)
      for (let i = 0; i < data.length; i += 4) data.set([...rgb, 255], i)
      recolour(data, FACE_W, FACE_H, 'skin')
      return pixel(data, 4 * (FACE_W * 15 + 12))
    }
    expect(skin([240, 201, 164])).toBe('#f0c9a4')
    expect(skin([92, 54, 36])).toBe('#5c3624')
  })
})
