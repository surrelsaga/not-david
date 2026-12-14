import { describe, expect, it } from 'vitest'
import { blinkIconAt, ICONS } from './icons'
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

  it('cycles the blink icon open -> closed -> red cross over 1200 ms', () => {
    expect(blinkIconAt(0)).toBe('eye')
    expect(blinkIconAt(599)).toBe('eye')
    expect(blinkIconAt(600)).toBe('closedEye')
    expect(blinkIconAt(799)).toBe('closedEye')
    expect(blinkIconAt(800)).toBe('blinkCross')
    expect(blinkIconAt(1199)).toBe('blinkCross')
    expect(blinkIconAt(1200)).toBe('eye')
  })

  it('draws blinkCross with a full two-stroke red X and drops unused noBlink', () => {
    expect('noBlink' in ICONS.frames).toBe(false)
    const cross = ICONS.frames.blinkCross
    for (let i = 1; i <= 7; i++) {
      expect(cross[i][i]).toBe('r')
      expect(cross[i][8 - i]).toBe('r')
    }
  })

  it('draws devil with red horns and white grin', () => {
    const devil = ICONS.frames.devil
    expect(devil[0][1]).toBe('r')
    expect(devil[0][7]).toBe('r')
    expect(devil[1][1]).toBe('r')
    expect(devil[1][7]).toBe('r')
    expect(devil[5]).toContain('w')
    expect(devil[6]).toContain('w')
  })
})
