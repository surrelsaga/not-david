import { describe, expect, it } from 'vitest'
import {
  DISTRACTION_ICONS,
  DISTRACTION_SPRITES,
  LENS_FLY,
  SLIME_SPLAT_L,
  SLIME_SPLAT_M,
  SLIME_SPLAT_S,
  SLIME_SPLAT_W
} from './distractions'
import { SLIME_SPLATS } from '../distraction-view'
import { PAL } from './palette'
import { spriteToRGBA } from './sprites'

describe('multiplayer distraction and coin art', () => {
  it('draws four glossy blobby slime splash variants with organic transparent margins', () => {
    for (const splat of [SLIME_SPLAT_L, SLIME_SPLAT_W, SLIME_SPLAT_M, SLIME_SPLAT_S]) {
      const grid = splat.frames.default
      const flat = grid.join('')
      for (const ch of ['d', 'm', 'h', 'w']) expect(flat).toContain(ch)
      const opaque = [...flat].filter((ch) => ch !== '.').length
      const ratio = opaque / (splat.size.w * splat.size.h)
      expect(ratio).toBeGreaterThan(0.20)
      expect(ratio).toBeLessThan(0.72)
    }
  })

  it('spreads 8–14 separate slime splats across the screen clear of top HUD', () => {
    expect(SLIME_SPLATS.length).toBeGreaterThanOrEqual(8)
    expect(SLIME_SPLATS.length).toBeLessThanOrEqual(14)
    const xs = SLIME_SPLATS.map((s) => s.x)
    const ys = SLIME_SPLATS.map((s) => s.y)
    expect(Math.min(...xs)).toBeLessThanOrEqual(0.15)
    expect(Math.max(...xs)).toBeGreaterThanOrEqual(0.85)
    expect(Math.min(...ys)).toBeLessThanOrEqual(0.30)
    expect(Math.max(...ys)).toBeGreaterThanOrEqual(0.72)
    for (const s of SLIME_SPLATS) expect(s.y).toBeGreaterThanOrEqual(0.24)
    for (let i = 0; i < SLIME_SPLATS.length; i++) {
      for (let j = i + 1; j < SLIME_SPLATS.length; j++) {
        const a = SLIME_SPLATS[i], b = SLIME_SPLATS[j]
        const dist = Math.hypot((a.x - b.x) * 480, (a.y - b.y) * 270)
        expect(dist, `splats ${i} and ${j} too close`).toBeGreaterThanOrEqual(50)
      }
    }
  })

  it('gives LENS_FLY flight, groom, and walk animations with red eyes and light wings', () => {
    expect(Object.keys(LENS_FLY.anims)).toEqual(['flight', 'groom', 'walk'])
    for (const frame of Object.values(LENS_FLY.frames)) {
      const flat = frame.join('')
      expect(flat).toContain('r')
      expect(flat).toContain('R')
      expect(flat).toContain('b')
      expect(flat).toContain('w')
    }
  })

  for (const [name, sprite] of Object.entries({ ...DISTRACTION_SPRITES, shopIcons: DISTRACTION_ICONS })) {
    it(`${name} uses valid PAL legends and rectangular grids`, () => {
      expect(Object.keys(sprite.legend)).not.toContain('.')
      for (const [symbol, color] of Object.entries(sprite.legend)) {
        expect(symbol).toHaveLength(1)
        expect(Object.hasOwn(PAL, color)).toBe(true)
      }
      for (const [frame, grid] of Object.entries(sprite.frames)) {
        expect(grid, frame).toHaveLength(sprite.size.h)
        for (const [y, row] of grid.entries()) {
          expect(row, `${frame} row ${y}`).toHaveLength(sprite.size.w)
          const invalid = [...row].find((symbol) => symbol !== '.' && !Object.hasOwn(sprite.legend, symbol))
          expect(invalid, `${frame} row ${y} contains unknown symbol ${invalid}`).toBeUndefined()
        }
        const { w, h, data } = spriteToRGBA(grid, sprite.legend)
        expect({ w, h }).toEqual(sprite.size)
        expect(data.some((value, index) => index % 4 === 3 && value === 255)).toBe(true)
      }
      if ('anims' in sprite) {
        for (const frames of Object.values(sprite.anims)) {
          for (const frame of frames) expect(Object.hasOwn(sprite.frames, frame), frame).toBe(true)
        }
      }
    })
  }
})
