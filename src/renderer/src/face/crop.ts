import type { HeadPose } from '../signals/types'
import { FACE_W, FACE_H } from '../../../shared/face-tile.mjs'

export { FACE_W, FACE_H }
export type Look = 'skin' | 'stone' | 'paint'

const OUTLINE = '#0e0b1a'
export const PALETTE = {
  stone: ['#5e5650', '#8a8078', '#b5aa9c', '#d8cfc0', '#f2ebde'],
  paint: ['#2a1a14', '#4a2e20', '#6e4630', '#b8862e', '#e8b84a', '#fff0a0']
}

type RGB = [number, number, number]
export type SkinPalette = readonly RGB[]
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB
const ramps = { stone: PALETTE.stone.map(rgb), paint: PALETTE.paint.map(rgb) }
const outline = rgb(OUTLINE)
const luminance = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b
const bayer = [-0.375, 0.125, 0.375, -0.125]

export function cropBox(head: HeadPose, srcW: number, srcH: number): { sx: number; sy: number; sw: number; sh: number } {
  const sw = Math.min(Math.max(8, head.size * srcW * 1.05), srcW, srcH * FACE_W / FACE_H), sh = sw * FACE_H / FACE_W
  const sx = Math.max(0, Math.min(srcW - sw, head.x * srcW - sw / 2))
  const sy = Math.max(0, Math.min(srcH - sh, head.y * srcH - sh * 0.55))
  return { sx, sy, sw, sh }
}

function medianCut(colours: RGB[]): SkinPalette {
  const box = (pixels: RGB[]) => {
    const ranges = [0, 1, 2].map((channel) => {
      const values = pixels.map((pixel) => pixel[channel])
      return Math.max(...values) - Math.min(...values)
    })
    const range = Math.max(...ranges)
    return { pixels, range, channel: ranges.indexOf(range) }
  }
  const boxes = [box(colours)]
  while (boxes.length < 12) {
    boxes.sort((a, b) => b.range - a.range)
    const widest = boxes[0]
    if (widest.range === 0) break
    const { pixels, channel } = widest
    pixels.sort((a, b) => a[channel] - b[channel])
    const middle = Math.floor(pixels.length / 2)
    boxes.splice(0, 1, box(pixels.slice(0, middle)), box(pixels.slice(middle)))
  }
  return boxes.map(({ pixels }) => [0, 1, 2].map((channel) =>
    Math.round(pixels.reduce((sum, pixel) => sum + pixel[channel], 0) / pixels.length)) as RGB)
}

// Both filters write to a separate buffer so every sample comes from the original image.
export function medianFilter(
  source: Uint8ClampedArray, target: Uint8ClampedArray, w: number, h: number
): void {
  const samples = new Uint8Array(9)
  target.set(source)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4
    for (let channel = 0; channel < 3; channel++) {
      let count = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const value = source[i + (dy * w + dx) * 4 + channel]
        let j = count++
        while (j > 0 && samples[j - 1] > value) {
          samples[j] = samples[j - 1]
          j--
        }
        samples[j] = value
      }
      target[i + channel] = samples[4]
    }
  }
}

export function unsharpMask(
  source: Uint8ClampedArray, target: Uint8ClampedArray, w: number, h: number
): void {
  target.set(source)
  const row = w * 4
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4
    for (let channel = 0; channel < 3; channel++) {
      const p = i + channel
      const corners = source[p - row - 4] + source[p - row + 4] + source[p + row - 4] + source[p + row + 4]
      const sides = source[p - row] + source[p - 4] + source[p + 4] + source[p + row]
      const centre = source[p]
      const blurred = (corners + 2 * sides + 4 * centre) / 16
      target[p] = centre + 1.2 * (centre - blurred)
    }
  }
}

export function recolour(
  rgba: Uint8ClampedArray, w: number, h: number, look: Look, skinPalette?: SkinPalette
): SkinPalette | undefined {
  const rx = w / 2, ry = h / 2
  const mask = new Uint8Array(w * h)
  let min = 255, max = 0, total = 0
  const interior: number[] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x + 0.5 - rx, dy = y + 0.5 - ry, p = y * w + x, i = p * 4
    if ((dx / rx) ** 2 + (dy / ry) ** 2 >= 1) {
      rgba[i + 3] = 0
      continue
    }
    if (rx <= 1 || ry <= 1 || (dx / (rx - 1)) ** 2 + (dy / (ry - 1)) ** 2 >= 1) {
      if (rgba[i + 3]) rgba.set(outline, i)
      continue
    }
    mask[p] = 1
    if (!rgba[i + 3]) continue
    const lum = luminance(rgba[i], rgba[i + 1], rgba[i + 2])
    if (look === 'skin') {
      total += lum
      interior.push(i)
    } else {
      min = Math.min(min, lum)
      max = Math.max(max, lum)
    }
  }

  if (look === 'skin') {
    if (interior.length === 0) return skinPalette
    const mean = total / interior.length
    for (const i of interior) {
      const lum = luminance(rgba[i], rgba[i + 1], rgba[i + 2])
      const tone = mean + (lum - mean) * 1.3
      for (let channel = 0; channel < 3; channel++) {
        rgba[i + channel] = tone + (rgba[i + channel] - lum) * 1.1
      }
    }
    const palette = skinPalette ?? medianCut(interior.map((i) => [rgba[i], rgba[i + 1], rgba[i + 2]]))
    for (const i of interior) {
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2]
      let best = Infinity, nearest = palette[0]
      for (const colour of palette) {
        const distance = luminance((r - colour[0]) ** 2, (g - colour[1]) ** 2, (b - colour[2]) ** 2)
        if (distance < best) {
          best = distance
          nearest = colour
        }
      }
      rgba.set(nearest, i)
    }
    return palette
  }

  const ramp = ramps[look]
  for (let p = 0; p < mask.length; p++) {
    const i = p * 4
    if (!mask[p] || !rgba[i + 3]) continue
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2], lum = luminance(r, g, b)
    // Mix in a little local contrast while keeping the source's overall tone.
    const contrast = max > min ? (255 * (lum - min) / (max - min) - lum) * 0.22 : 0
    const x = p % w, y = Math.floor(p / w), grain = bayer[(y % 2) * 2 + x % 2]
    const tone = (lum + contrast + (look === 'paint' ? (r - b) * 0.08 + 4 : 0)) / 255
    const index = Math.round(tone * (ramp.length - 1) + grain * (look === 'stone' ? 0.6 : 0.25))
    rgba.set(ramp[Math.max(0, Math.min(ramp.length - 1, index))], i)
  }

  if (look === 'stone') for (const [dx, dy] of [[0, 0], [-1, 1], [-1, 2], [-2, 3], [-1, 4]]) {
    const x = Math.floor(w * 0.72) + dx, y = Math.floor(h * 0.26) + dy
    if (x >= 0 && x < w && y < h && mask[y * w + x]) rgba.set(ramp[0], (y * w + x) * 4)
  }
}
