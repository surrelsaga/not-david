import { describe, expect, it } from 'vitest'
import { DISTRACTION_ICONS, DISTRACTION_SPRITES, SLIME_EDGE } from './distractions'
import { PAL } from './palette'
import { spriteToRGBA } from './sprites'

describe('multiplayer distraction and coin art', () => {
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
          for (const symbol of row) {
            expect(symbol === '.' || Object.hasOwn(sprite.legend, symbol), `${frame} row ${y}: ${symbol}`).toBe(true)
          }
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

  it('joins the slime strip at the same color on both edges', () => {
    for (const row of SLIME_EDGE.frames.default) expect(row[0]).toBe(row.at(-1))
  })
})
