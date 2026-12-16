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
  skin: 0xe0b090 // the guard's face only; the thief's head is the live camera
} as const
export type PalName = keyof typeof PAL
export const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0')

const paletteRgb = Object.values(PAL).map((color) => [color >> 16, (color >> 8) & 255, color & 255])

/** Return a palette-mapped copy. Preserve transparent and partially transparent pixels. */
export function snapToPalette(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const result = rgba.slice()
  const matches = new Map<number, number[]>()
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
