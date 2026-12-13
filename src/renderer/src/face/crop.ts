import type { HeadPose } from '../signals/types'

export const FACE_W = 24, FACE_H = 30
export type Look = 'skin' | 'stone' | 'paint'

const OUTLINE = '#0e0b1a'
export const PALETTE = {
  skin: [
    OUTLINE, '#1a1530', '#282247', '#3a3260', '#504680', '#6b5fa0',
    '#5e5650', '#8a8078', '#b5aa9c', '#d8cfc0', '#f2ebde',
    '#2a1a14', '#4a2e20', '#6e4630', '#6b4a1a', '#b8862e', '#e8b84a', '#fff0a0',
    '#4a0f1e', '#8a1c30', '#c0344a', '#5a7ab0', '#9ec0e8', '#fff4d6', '#16233a', '#2e4468',
    '#3b2219', '#5c3624', '#8a5a3c', '#b57e5a', '#d9a57e', '#f0c9a4'
  ],
  stone: ['#5e5650', '#8a8078', '#b5aa9c', '#d8cfc0', '#f2ebde'],
  paint: ['#2a1a14', '#4a2e20', '#6e4630', '#b8862e', '#e8b84a', '#fff0a0']
}

type RGB = [number, number, number]
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB
const ramps = { skin: PALETTE.skin.map(rgb), stone: PALETTE.stone.map(rgb), paint: PALETTE.paint.map(rgb) }
const outline = rgb(OUTLINE)
const luminance = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b
const bayer = [-0.375, 0.125, 0.375, -0.125]

export function cropBox(head: HeadPose, srcW: number, srcH: number): { sx: number; sy: number; sw: number; sh: number } {
  const sw = Math.min(head.size * srcW * 1.35, srcW, srcH * FACE_W / FACE_H), sh = sw * FACE_H / FACE_W
  const sx = Math.max(0, Math.min(srcW - sw, head.x * srcW - sw / 2))
  const sy = Math.max(0, Math.min(srcH - sh, head.y * srcH - sh * 0.55))
  return { sx, sy, sw, sh }
}

export function recolour(rgba: Uint8ClampedArray, w: number, h: number, look: Look): void {
  const rx = w / 2, ry = h / 2
  const mask = new Uint8Array(w * h)
  let min = 255, max = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x + 0.5 - rx, dy = y + 0.5 - ry, p = y * w + x, i = p * 4
    if ((dx / rx) ** 2 + (dy / ry) ** 2 >= 1) {
      rgba[i + 3] = 0
      continue
    }
    mask[p] = 1
    if (rx <= 1 || ry <= 1 || (dx / (rx - 1)) ** 2 + (dy / (ry - 1)) ** 2 >= 1) continue
    mask[p] = 2
    if (!rgba[i + 3]) continue
    const lum = luminance(rgba[i], rgba[i + 1], rgba[i + 2])
    min = Math.min(min, lum)
    max = Math.max(max, lum)
  }

  const ramp = ramps[look]
  for (let p = 0; p < mask.length; p++) {
    const i = p * 4
    if (!rgba[i + 3]) continue
    if (mask[p] === 1) {
      rgba.set(outline, i)
      continue
    }
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2], lum = luminance(r, g, b)
    // Mix in a little local contrast while keeping the source's overall tone.
    const contrast = max > min ? (255 * (lum - min) / (max - min) - lum) * 0.22 : 0
    if (look === 'skin') {
      let best = Infinity, nearest = outline
      for (const colour of ramp) {
        const distance = luminance((r + contrast - colour[0]) ** 2, (g + contrast - colour[1]) ** 2, (b + contrast - colour[2]) ** 2)
        if (distance < best) { best = distance; nearest = colour }
      }
      rgba.set(nearest, i)
    } else {
      const x = p % w, y = Math.floor(p / w), grain = bayer[(y % 2) * 2 + x % 2]
      const tone = (lum + contrast + (look === 'paint' ? (r - b) * 0.08 + 4 : 0)) / 255
      const index = Math.round(tone * (ramp.length - 1) + grain * (look === 'stone' ? 0.6 : 0.25))
      rgba.set(ramp[Math.max(0, Math.min(ramp.length - 1, index))], i)
    }
  }

  if (look === 'stone') for (const [dx, dy] of [[0, 0], [-1, 1], [-1, 2], [-2, 3], [-1, 4]]) {
    const x = Math.floor(w * 0.72) + dx, y = Math.floor(h * 0.26) + dy
    if (x >= 0 && x < w && y < h && mask[y * w + x] === 2) rgba.set(ramp[0], (y * w + x) * 4)
  }
}
