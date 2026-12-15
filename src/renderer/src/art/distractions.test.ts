import { describe, expect, it } from 'vitest'
import { DISTRACTION_ICONS, DISTRACTION_SPRITES, SLIME_GLASS } from './distractions'
import { PAL } from './palette'
import { spriteToRGBA } from './sprites'

describe('multiplayer distraction and coin art', () => {
  it('leaves three separate clear windows inside the main slime splat', () => {
    const { default: glass } = SLIME_GLASS.frames
    for (const [x, y, radius] of [[26, 35, 3], [63, 32, 5], [92, 30, 3]]) {
      const window = glass.slice(y - 1, y + 2)
      for (const row of window) expect(row.slice(x - radius, x + radius + 1)).toBe('.'.repeat(2 * radius + 1))
    }
    expect([43, 78].every((x) => glass[33][x] !== '.')).toBe(true)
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
