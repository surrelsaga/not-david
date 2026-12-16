import { describe, expect, it } from 'vitest'
import { artKey, THEME_ART, themeArt, type ThemedArtKind } from './actors'
import { resolveTheme } from './env'
import {
  buildHangingBrazierFrame,
  buildTorchFrame,
  remapEgyptBrazier,
  remapEgyptGlyphs,
  remapEgyptRuins,
  remapEgyptTomb,
  remapEgyptTorch
} from './egypt-tiles'
import { EGYPT_PAL_KEYS, PAL } from './palette'
import {
  CARRIED_MASK,
  EGYPT_PLINTH,
  EGYPT_PORTRAIT_FRAME,
  EMPTY_MASK,
  GOLDEN_MASK,
  GOLDEN_PAINTING,
  PLINTH,
  PORTRAIT_FRAME,
  SPRITES
} from './sprites'

const rgbTuple = (hex: number): [number, number, number] => [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff]

function allEgyptColors(rgba: Uint8ClampedArray): boolean {
  const allowed = new Set<number>(EGYPT_PAL_KEYS.map((k) => PAL[k]))
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] !== 255) continue
    const rgb = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2]
    if (!allowed.has(rgb)) return false
  }
  return true
}

describe('resolveTheme', () => {
  it('reads theme=egypt from map properties and defaults to hall', () => {
    expect(resolveTheme({}, '', false)).toBe('hall')
    expect(resolveTheme({ properties: [{ name: 'theme', value: 'hall' }] }, '', false)).toBe('hall')
    expect(resolveTheme({ properties: [{ name: 'theme', value: 'egypt' }] }, '', false)).toBe('egypt')
  })

  it('honors theme=egypt in location.hash only in DEV mode', () => {
    expect(resolveTheme({}, '#sim,theme=egypt', true)).toBe('egypt')
    expect(resolveTheme({}, '#theme=egypt,spawn=104,608', true)).toBe('egypt')
    expect(resolveTheme({}, '#sim,theme=hall', true)).toBe('hall')
    expect(resolveTheme({}, '#sim,theme=egypt', false)).toBe('hall')
  })
})

describe('themeArt', () => {
  it('returns matching artKey values for every themed art kind in both themes', () => {
    const kinds: ThemedArtKind[] = ['loot', 'emptyLoot', 'carriedLoot', 'plinth', 'portraitFrame', 'tallPortrait']
    for (const kind of kinds) {
      expect(themeArt('hall', kind)).toBe(artKey(THEME_ART.hall[kind]))
      expect(themeArt('egypt', kind)).toBe(artKey(THEME_ART.egypt[kind]))
      expect(themeArt('egypt', kind)).not.toBe(themeArt('hall', kind))
    }
    expect(themeArt('hall', 'loot')).toBe('actor-goldenPainting-default')
    expect(themeArt('egypt', 'loot')).toBe('actor-goldenMask-default')
    expect(themeArt('egypt', 'plinth')).toBe('actor-egyptPlinth-default')
    expect(themeArt('egypt', 'tallPortrait')).toBe('actor-egyptTallPortrait-default')
  })
})

describe('Egyptian Wing sprites', () => {
  it('matches Hall exhibit, loot, and portrait face-slot dimensions', () => {
    expect(GOLDEN_MASK.size).toEqual(GOLDEN_PAINTING.size)
    expect(EMPTY_MASK.size).toEqual(GOLDEN_PAINTING.size)
    expect(CARRIED_MASK.size).toEqual(SPRITES.carriedPainting.size)
    expect(EGYPT_PLINTH.size).toEqual(PLINTH.size)
    expect(EGYPT_PLINTH.plaqueSlot).toEqual(PLINTH.plaqueSlot)
    expect(EGYPT_PORTRAIT_FRAME.size).toEqual(PORTRAIT_FRAME.size)
    expect(EGYPT_PORTRAIT_FRAME.plaqueSlot).toEqual(PORTRAIT_FRAME.plaqueSlot)
  })

  it('grounds bottom-aligned Egyptian sprites and preserves 7x7 night0 plaque recesses', () => {
    for (const sprite of [GOLDEN_MASK, EMPTY_MASK, EGYPT_PLINTH]) {
      const bottom = sprite.frames.default.at(-1)!
      expect([...bottom].some((ch) => ch !== '.')).toBe(true)
    }
    for (const sprite of [EGYPT_PLINTH, EGYPT_PORTRAIT_FRAME]) {
      const { x, y } = sprite.plaqueSlot
      const grid = sprite.frames.default
      for (let dy = 0; dy < 7; dy++) {
        for (let dx = 0; dx < 7; dx++) {
          expect(sprite.legend[grid[y + dy][x + dx]]).toBe('night0')
        }
      }
    }
  })

  it('keeps the portrait face aperture at x=6..21, y=4..27 for crop alignment', () => {
    const grid = EGYPT_PORTRAIT_FRAME.frames.default
    for (let y = 4; y <= 27; y++) {
      for (let x = 6; x <= 21; x++) {
        expect(EGYPT_PORTRAIT_FRAME.legend[grid[y][x]], `aperture (${x},${y})`).toBe('tomb1')
      }
    }
  })
})

describe('egypt-tiles pixel transforms', () => {
  it('remaps Egyptian tomb, ruins, glyphs, and torch pixels strictly within EGYPT_PAL_KEYS', () => {
    const sample = new Uint8ClampedArray([
      0x21, 0x21, 0x21, 255,
      0x58, 0x56, 0xbf, 255,
      0xd9, 0xd2, 0x6f, 255,
      0xde, 0xee, 0xd6, 255,
      255, 220, 40, 255,
      0, 0, 0, 0
    ])
    for (const fn of [remapEgyptTomb, remapEgyptRuins, remapEgyptGlyphs, remapEgyptTorch]) {
      const out = fn(sample)
      expect(allEgyptColors(out)).toBe(true)
      expect(out[23]).toBe(0)
    }
  })

  it('keys grotto brazier background, outlines pedestal, warms flame, and builds hanging brazier & torch frames', () => {
    const W = 16, H = 32
    const buf = new Uint8ClampedArray(W * H * 4)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        buf.set([0x02, 0x17, 0x21, 255], (y * W + x) * 4)
      }
    }
    buf.set([0x21, 0xb6, 0xfb, 255], (8 * W + 8) * 4)
    buf.set([0x05, 0x65, 0x92, 255], (8 * W + 7) * 4)
    buf.set([0x05, 0x65, 0x92, 255], (6 * W + 8) * 4)
    for (let x = 3; x <= 13; x++) {
      buf.set([0x00, 0x2a, 0x3e, 255], (14 * W + x) * 4)
      buf.set([0x03, 0x1f, 0x2d, 255], (15 * W + x) * 4)
    }
    buf.set([0x05, 0x65, 0x92, 255], (23 * W + 8) * 4)

    const remapped = remapEgyptBrazier(buf, W, H)
    expect(remapped[(0 * W + 0) * 4 + 3]).toBe(0)
    expect([...remapped.subarray((8 * W + 8) * 4, (8 * W + 8) * 4 + 3)]).toEqual(rgbTuple(PAL.gold3))
    expect([...remapped.subarray((8 * W + 7) * 4, (8 * W + 7) * 4 + 3)]).toEqual(rgbTuple(PAL.flame1))
    expect([...remapped.subarray((6 * W + 8) * 4, (6 * W + 8) * 4 + 3)]).toEqual(rgbTuple(PAL.flame0))
    expect([...remapped.subarray((14 * W + 2) * 4, (14 * W + 2) * 4 + 3)]).toEqual(rgbTuple(PAL.tomb0))
    expect([...remapped.subarray((14 * W + 5) * 4, (14 * W + 5) * 4 + 3)]).toEqual(rgbTuple(PAL.sand2))
    expect([...remapped.subarray((23 * W + 8) * 4, (23 * W + 8) * 4 + 3)]).toEqual(rgbTuple(PAL.lapis1))
    expect(allEgyptColors(remapped)).toBe(true)

    const hanging = buildHangingBrazierFrame(remapped, W, 0)
    expect(hanging.length).toBe(16 * 22 * 4)
    expect([...hanging.subarray((13 * 16 + 2) * 4, (13 * 16 + 2) * 4 + 3)]).toEqual(rgbTuple(PAL.gold1))
    expect([...hanging.subarray((21 * 16 + 8) * 4, (21 * 16 + 8) * 4 + 3)]).toEqual(rgbTuple(PAL.tomb0))

    const torchSheet = new Uint8ClampedArray(48 * 32 * 4)
    const torch = buildTorchFrame(torchSheet, 48, 0)
    expect(torch.length).toBe(16 * 16 * 4)
    expect([...torch.subarray((10 * 16 + 7) * 4, (10 * 16 + 7) * 4 + 3)]).toEqual(rgbTuple(PAL.gold1))
    expect([...torch.subarray((15 * 16 + 7) * 4, (15 * 16 + 7) * 4 + 3)]).toEqual(rgbTuple(PAL.tomb0))
  })
})
