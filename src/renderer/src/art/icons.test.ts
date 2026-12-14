import { describe, expect, it } from 'vitest'
import { ICONS } from './icons'
import { PAL } from './palette'
import { spriteToRGBA } from './sprites'

describe('HUD and event icons', () => {
  for (const [name, grid] of Object.entries(ICONS.frames)) {
    it(`${name} rasterizes to a 9×9 icon with transparent edges or corners`, () => {
      const { w, h, data } = spriteToRGBA(grid, ICONS.legend)
      expect({ w, h }).toEqual(ICONS.size)
      const colors = new Set<number>()
      let transparent = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) transparent++
        else {
          expect(data[i + 3]).toBe(255)
          colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
        }
      }
      expect(transparent).toBeGreaterThan(0)
      expect(colors.size).toBeGreaterThan(0)
      for (const color of colors) expect(Object.values(PAL)).toContain(color)
    })
  }
})
