export const FACE_W = 48, FACE_H = 60
const PIXELS = FACE_W * FACE_H
const INDEX_BYTES = PIXELS / 2
const COLOURS = 13 // Twelve skin colours plus the outline. Index zero is transparent.
export const FACE_TILE_BYTES = INDEX_BYTES + COLOURS * 3

export function encodeFaceTile(rgba: Uint8ClampedArray): string | undefined {
  if (rgba.length !== PIXELS * 4) return
  const bytes = new Uint8Array(FACE_TILE_BYTES)
  const indices = new Map<number, number>()
  for (let p = 0; p < PIXELS; p++) {
    const i = p * 4
    if (!rgba[i + 3]) continue
    const colour = rgba[i] * 65536 + rgba[i + 1] * 256 + rgba[i + 2]
    let index = indices.get(colour)
    if (index === undefined) {
      index = indices.size + 1
      if (index > COLOURS) return
      indices.set(colour, index)
      bytes.set(rgba.subarray(i, i + 3), INDEX_BYTES + (index - 1) * 3)
    }
    bytes[p >> 1] |= index << (p % 2 === 0 ? 4 : 0)
  }
  if (indices.size) return btoa(String.fromCharCode(...bytes))
}

export function readFaceTile(tile: unknown): string | undefined {
  if (typeof tile !== 'string' || tile.length !== FACE_TILE_BYTES * 4 / 3 || /[^A-Za-z0-9+/]/.test(tile)) return
  const bytes = atob(tile)
  for (let i = 0; i < INDEX_BYTES; i++) {
    const pair = bytes.charCodeAt(i)
    if ((pair >> 4) > COLOURS || (pair & 15) > COLOURS) return
  }
  return bytes
}

export function drawFaceTile(bytes: string, rgba: Uint8ClampedArray): void {
  rgba.fill(0)
  for (let p = 0; p < PIXELS; p++) {
    const pair = bytes.charCodeAt(p >> 1)
    const index = p % 2 === 0 ? pair >> 4 : pair & 15
    if (!index) continue
    const colour = INDEX_BYTES + (index - 1) * 3
    const i = p * 4
    rgba[i] = bytes.charCodeAt(colour)
    rgba[i + 1] = bytes.charCodeAt(colour + 1)
    rgba[i + 2] = bytes.charCodeAt(colour + 2)
    rgba[i + 3] = 255
  }
}
