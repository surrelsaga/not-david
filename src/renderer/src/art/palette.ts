// The game palette (BUILD_PLAN §8). Every pixel of art snaps to these.
export const PAL = {
  night0: 0x0e0b1a, night1: 0x1a1530, night2: 0x282247, night3: 0x3a3260, night4: 0x504680, night5: 0x6b5fa0,
  marble0: 0x5e5650, marble1: 0x8a8078, marble2: 0xb5aa9c, marble3: 0xd8cfc0, marble4: 0xf2ebde,
  wood0: 0x2a1a14, wood1: 0x4a2e20, wood2: 0x6e4630,
  gold0: 0x6b4a1a, gold1: 0xb8862e, gold2: 0xe8b84a, gold3: 0xfff0a0,
  slime0: 0x39764a, slime1: 0x72d750, slime2: 0xb6f675,
  red0: 0x4a0f1e, red1: 0x8a1c30, red2: 0xc0344a,
  moon0: 0x5a7ab0, moon1: 0x9ec0e8,
  beam: 0xfff4d6, guard0: 0x16233a, guard1: 0x2e4468,
  skin: 0xe0b090, // the guard's face only; the thief's head is the live camera
  // Egyptian Wing warm tomb, sandstone, torch flame, and lapis accents.
  tomb0: 0x140d0a, tomb1: 0x231610,
  sand0: 0x5c422c, sand1: 0x8c6844, sand2: 0xc29860, sand3: 0xe6ca94,
  flame0: 0xb84824, flame1: 0xe67c2e,
  lapis0: 0x1d4b6e, lapis1: 0x3c8da6
} as const
export type PalName = keyof typeof PAL
export const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0')

export const HALL_PAL_KEYS: readonly PalName[] = [
  'night0', 'night1', 'night2', 'night3', 'night4', 'night5',
  'marble0', 'marble1', 'marble2', 'marble3', 'marble4',
  'wood0', 'wood1', 'wood2',
  'gold0', 'gold1', 'gold2', 'gold3',
  'slime0', 'slime1', 'slime2',
  'red0', 'red1', 'red2',
  'moon0', 'moon1',
  'beam', 'guard0', 'guard1', 'skin'
]

export const EGYPT_PAL_KEYS: readonly PalName[] = [
  'tomb0', 'tomb1',
  'wood0', 'wood1', 'wood2',
  'sand0', 'sand1', 'sand2', 'sand3',
  'gold0', 'gold1', 'gold2', 'gold3', 'beam',
  'flame0', 'flame1',
  'red0', 'red1', 'red2',
  'lapis0', 'lapis1'
]

type RGB = readonly [number, number, number]
const toRgb = (color: number): RGB => [color >> 16, (color >> 8) & 255, color & 255]
const fullPaletteRgb = Object.values(PAL).map(toRgb)
const subsetCache = new WeakMap<readonly PalName[], RGB[]>()

function paletteFor(keys?: readonly PalName[]): RGB[] {
  if (!keys) return fullPaletteRgb
  let cached = subsetCache.get(keys)
  if (!cached) {
    cached = keys.map((key) => toRgb(PAL[key]))
    subsetCache.set(keys, cached)
  }
  return cached
}

/** Return a palette-mapped copy. Preserve transparent and partially transparent pixels. */
export function snapToPalette(rgba: Uint8ClampedArray, keys?: readonly PalName[]): Uint8ClampedArray {
  const paletteRgb = paletteFor(keys)
  const result = rgba.slice()
  const matches = new Map<number, RGB>()
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] !== 255) continue
    const [r, g, b] = rgba.subarray(i, i + 3)
    const key = (r << 16) | (g << 8) | b
    let best = matches.get(key)
    if (!best) {
      let closest = Infinity
      for (const color of paletteRgb) {
        const [pr, pg, pb] = color
        const distance = 2 * (r - pr) ** 2 + 4 * (g - pg) ** 2 + 3 * (b - pb) ** 2
        if (distance < closest) {
          closest = distance
          best = color
        }
      }
      matches.set(key, best!)
    }
    result.set(best!, i)
  }
  return result
}
