import { describe, expect, it } from 'vitest'
import { PAL } from './palette'
import {
  BEANIE,
  CHECKPOINT,
  DISPLAY_CASE,
  GOLDEN_PAINTING,
  GUARD,
  PLAQUE_FACES,
  PLINTH,
  PORTRAIT_FRAME,
  ROPE_POST,
  ROPE_SEGMENT,
  SPRITES,
  spriteToRGBA,
  THIEF,
  THIEF_RECOLOUR,
  type SpriteGrid
} from './sprites'

describe('sprites metadata & grids', () => {
  const expectedSizes = {
    thief: { w: 12, h: 16 },
    beanie: { w: 16, h: 5 },
    guard: { w: 14, h: 40 },
    plinth: { w: 28, h: 14 },
    plaqueFaces: { w: 7, h: 7 },
    portraitFrame: { w: 26, h: 40 },
    goldenPainting: { w: 32, h: 26 },
    checkpoint: { w: 8, h: 26 },
    ropePost: { w: 4, h: 14 },
    ropeSegment: { w: 16, h: 8 },
    displayCase: { w: 32, h: 24 }
  } as const

  it('matches all expected sprite dimensions', () => {
    for (const [name, size] of Object.entries(expectedSizes)) {
      const sprite = SPRITES[name as keyof typeof SPRITES]
      expect(sprite.size, `${name} size`).toEqual(size)
    }
  })

  it('has uniform row widths and exact dimensions for every frame', () => {
    for (const [name, sprite] of Object.entries(SPRITES)) {
      for (const [frameName, grid] of Object.entries(sprite.frames) as [string, SpriteGrid][]) {
        expect(grid.length, `${name}.${frameName} height`).toBe(sprite.size.h)
        grid.forEach((row: string, y: number) => {
          expect(row.length, `${name}.${frameName} row ${y} width`).toBe(sprite.size.w)
        })
      }
    }
  })

  it('uses only legend characters (or .) and valid PAL colours everywhere', () => {
    const palKeys = new Set(Object.keys(PAL))
    for (const [name, sprite] of Object.entries(SPRITES)) {
      for (const [ch, palName] of Object.entries(sprite.legend)) {
        expect(ch.length, `${name} legend key '${ch}'`).toBe(1)
        expect(ch, `${name} legend cannot define '.'`).not.toBe('.')
        expect(palKeys.has(palName), `${name}.legend['${ch}'] = ${palName}`).toBe(true)
      }
      for (const [frameName, grid] of Object.entries(sprite.frames) as [string, SpriteGrid][]) {
        grid.forEach((row: string, y: number) => {
          for (let x = 0; x < row.length; x++) {
            const ch = row[x]
            if (ch !== '.') {
              expect(
                Object.prototype.hasOwnProperty.call(sprite.legend, ch),
                `${name}.${frameName} (${x},${y}) char '${ch}' missing from legend`
              ).toBe(true)
            }
          }
        })
      }
    }
  })

  it('exports valid PAL recolour maps for statue and portrait looks', () => {
    const palKeys = new Set(Object.keys(PAL))
    for (const [look, map] of Object.entries(THIEF_RECOLOUR)) {
      for (const [src, dst] of Object.entries(map)) {
        expect(palKeys.has(src), `${look} source ${src}`).toBe(true)
        expect(palKeys.has(dst!), `${look} target ${dst}`).toBe(true)
      }
    }
    expect(Object.values(THIEF_RECOLOUR.statue).every((c) => c === 'night0' || c!.startsWith('marble'))).toBe(true)
    expect(Object.values(THIEF_RECOLOUR.portrait).every((c) => c === 'night0' || c!.startsWith('wood') || c!.startsWith('red') || c!.startsWith('gold'))).toBe(true)
  })

  it('exports all required animation frames', () => {
    expect(Object.keys(THIEF.frames)).toEqual([
      'idle',
      'walk0', 'walk1', 'walk2', 'walk3',
      'climb0', 'climb1',
      'jump',
      'carry0', 'carry1', 'carry2', 'carry3'
    ])
    expect(Object.keys(GUARD.frames)).toEqual(['stand', 'turn', 'watch', 'walk0', 'walk1'])
    expect(Object.keys(PLAQUE_FACES.frames)).toEqual(['happy', 'surprise', 'neutral'])
    expect(Object.keys(CHECKPOINT.frames)).toEqual(['off0', 'off1', 'on0', 'on1'])
  })

  it('grounds bottom-aligned sprites on their bottom row', () => {
    for (const [name, sprite] of [
      ['thief', THIEF],
      ['guard', GUARD],
      ['plinth', PLINTH],
      ['checkpoint', CHECKPOINT],
      ['ropePost', ROPE_POST],
      ['displayCase', DISPLAY_CASE]
    ] as const) {
      for (const [frameName, grid] of Object.entries(sprite.frames)) {
        const bottom = grid[grid.length - 1]
        expect([...bottom].some((ch) => ch !== '.'), `${name}.${frameName} bottom row empty`).toBe(true)
      }
    }
  })

  it('marks valid guard lantern positions pointing at bright lantern pixels', () => {
    for (const frameName of Object.keys(GUARD.frames) as (keyof typeof GUARD.frames)[]) {
      const pt = GUARD.lantern[frameName]
      expect(pt.x).toBeGreaterThanOrEqual(0)
      expect(pt.x).toBeLessThan(GUARD.size.w)
      expect(pt.y).toBeGreaterThanOrEqual(0)
      expect(pt.y).toBeLessThan(GUARD.size.h)
      const ch = GUARD.frames[frameName][pt.y][pt.x]
      const col = GUARD.legend[ch]
      expect(col === 'beam' || col === 'gold3', `guard.${frameName} lantern (${pt.x},${pt.y}) is ${col}`).toBe(true)
    }
  })

  it('provides dark 7x7 plaque slots inside plinth and portrait frame', () => {
    for (const [name, sprite] of [
      ['plinth', PLINTH],
      ['portraitFrame', PORTRAIT_FRAME]
    ] as const) {
      const { x, y } = sprite.plaqueSlot
      const grid = sprite.frames.default
      expect(x + 7).toBeLessThanOrEqual(sprite.size.w)
      expect(y + 7).toBeLessThanOrEqual(sprite.size.h)
      for (let dy = 0; dy < 7; dy++) {
        for (let dx = 0; dx < 7; dx++) {
          const ch = grid[y + dy][x + dx]
          expect(sprite.legend[ch], `${name} plaqueSlot (${x + dx},${y + dy})`).toBe('night0')
        }
      }
    }
  })
})

describe('spriteToRGBA', () => {
  it('converts every sprite and frame to matching RGBA buffers', () => {
    for (const [name, sprite] of Object.entries(SPRITES)) {
      for (const [frameName, grid] of Object.entries(sprite.frames)) {
        const img = spriteToRGBA(grid, sprite.legend)
        expect(img.w, `${name}.${frameName} w`).toBe(sprite.size.w)
        expect(img.h, `${name}.${frameName} h`).toBe(sprite.size.h)
        expect(img.data).toBeInstanceOf(Uint8ClampedArray)
        expect(img.data.length).toBe(sprite.size.w * sprite.size.h * 4)

        for (let y = 0; y < img.h; y++) {
          for (let x = 0; x < img.w; x++) {
            const ch = grid[y][x]
            const i = (y * img.w + x) * 4
            if (ch === '.') {
              expect([...img.data.slice(i, i + 4)]).toEqual([0, 0, 0, 0])
            } else {
              const hex = PAL[sprite.legend[ch]]
              expect(img.data[i]).toBe((hex >> 16) & 0xff)
              expect(img.data[i + 1]).toBe((hex >> 8) & 0xff)
              expect(img.data[i + 2]).toBe(hex & 0xff)
              expect(img.data[i + 3]).toBe(255)
            }
          }
        }
      }
    }
  })

  it('recolours thief frames cleanly into statue marble and portrait oil tones', () => {
    const base = spriteToRGBA(THIEF.frames.idle, THIEF.legend)
    const statue = spriteToRGBA(THIEF.frames.idle, THIEF.legend, THIEF_RECOLOUR.statue)
    const portrait = spriteToRGBA(THIEF.frames.idle, THIEF.legend, THIEF_RECOLOUR.portrait)

    expect(statue.w).toBe(base.w)
    expect(statue.h).toBe(base.h)
    expect(portrait.w).toBe(base.w)
    expect(portrait.h).toBe(base.h)

    // Alpha mask stays identical across looks
    for (let i = 3; i < base.data.length; i += 4) {
      expect(statue.data[i]).toBe(base.data[i])
      expect(portrait.data[i]).toBe(base.data[i])
    }

    // Suit colour (guard0) shifts to marble1 on statue and red1 on portrait
    const suitHex = PAL.guard0
    const marbleHex = PAL.marble1
    const redHex = PAL.red1
    let checked = 0
    for (let i = 0; i < base.data.length; i += 4) {
      if (base.data[i + 3] === 0) continue
      const rgb = (base.data[i] << 16) | (base.data[i + 1] << 8) | base.data[i + 2]
      if (rgb === suitHex) {
        checked++
        expect((statue.data[i] << 16) | (statue.data[i + 1] << 8) | statue.data[i + 2]).toBe(marbleHex)
        expect((portrait.data[i] << 16) | (portrait.data[i + 1] << 8) | portrait.data[i + 2]).toBe(redHex)
      }
    }
    expect(checked).toBeGreaterThan(0)
  })

  it('throws on ragged rows or unknown characters', () => {
    expect(() => spriteToRGBA(['..', '...'], { o: 'night0' })).toThrow()
    expect(() => spriteToRGBA(['?'], { o: 'night0' })).toThrow()
  })
})
