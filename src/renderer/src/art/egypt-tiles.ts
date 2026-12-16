import { EGYPT_PAL_KEYS, PAL, snapToPalette } from './palette'

const clampByte = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v))

function setRgb(data: Uint8ClampedArray, idx: number, color: number, alpha = 255): void {
  data[idx] = (color >> 16) & 0xff
  data[idx + 1] = (color >> 8) & 0xff
  data[idx + 2] = color & 0xff
  data[idx + 3] = alpha
}

/** Shift gtkampos Egypt_Tomb olive/violet tones to warm sandstone + lapis and snap to EGYPT_PAL_KEYS. */
export function remapEgyptTomb(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const shifted = rgba.slice()
  for (let i = 0; i < shifted.length; i += 4) {
    if (shifted[i + 3] !== 255) continue
    const [r, g, b] = shifted.subarray(i, i + 3)
    if (r === 0x21 && g === 0x21 && b === 0x21) {
      setRgb(shifted, i, PAL.tomb0)
    } else if (r === 0x3b && g === 0x29 && b === 0x25) {
      setRgb(shifted, i, PAL.wood0)
    } else if (b > r + 15) {
      shifted[i] = clampByte(r - 45)
      shifted[i + 1] = clampByte(g + 8)
      shifted[i + 2] = clampByte(b - 35)
    } else if (r > 70 && g > 70 && b < 110) {
      shifted[i] = clampByte(r + 6)
      shifted[i + 1] = clampByte(g - 10)
      shifted[i + 2] = clampByte(b - 4)
    }
  }
  return snapToPalette(shifted, EGYPT_PAL_KEYS)
}

/** Warm-shift surt classical_ruin_tiles stone toward sandstone and snap strictly to EGYPT_PAL_KEYS. */
export function remapEgyptRuins(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const shifted = rgba.slice()
  for (let i = 0; i < shifted.length; i += 4) {
    if (shifted[i + 3] !== 255) continue
    const [r, g, b] = shifted.subarray(i, i + 3)
    shifted[i] = clampByte(r + 12)
    shifted[i + 1] = clampByte(g + 2)
    shifted[i + 2] = clampByte(b - 16)
  }
  return snapToPalette(shifted, EGYPT_PAL_KEYS)
}

/** Stretch contrast on imacubsfan23 hieroglyph plaques so all carved sandstone tones stay distinct. */
export function remapEgyptGlyphs(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const shifted = rgba.slice()
  for (let i = 0; i < shifted.length; i += 4) {
    if (shifted[i + 3] !== 255) continue
    for (let c = 0; c < 3; c++) {
      shifted[i + c] = clampByte(155 + (shifted[i + c] - 155) * 1.22)
    }
  }
  return snapToPalette(shifted, EGYPT_PAL_KEYS)
}

/** Key out grotto-torch background, outline the lower stone pedestal, and warm cyan flame into gold/ember. */
export function remapEgyptBrazier(rgba: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length)
  const isBg = (x: number, y: number): boolean => {
    const i = (y * width + x) * 4
    return rgba[i + 3] === 0 || (rgba[i] < 10 && rgba[i + 1] < 30 && rgba[i + 2] < 40)
  }
  const hasFrameNeighbor = (x: number, y: number, pred: (nx: number, ny: number) => boolean): boolean => {
    const frameX = Math.floor(x / 16) * 16
    const maxX = Math.min(width, frameX + 16) - 1
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nx = x + dx, ny = y + dy
      if (nx >= frameX && nx <= maxX && ny >= 0 && ny < height && pred(nx, ny)) return true
    }
    return false
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (isBg(x, y)) {
        if (y >= 13 && hasFrameNeighbor(x, y, (nx, ny) => !isBg(nx, ny))) {
          setRgb(out, i, PAL.tomb0)
        }
        continue
      }
      const b = rgba[i + 2]
      if (y <= 13) {
        if (b > 200) {
          setRgb(out, i, PAL.gold3)
        } else if (b > 100) {
          const hot = hasFrameNeighbor(x, y, (nx, ny) => !isBg(nx, ny) && rgba[(ny * width + nx) * 4 + 2] > 200)
          setRgb(out, i, hot ? PAL.flame1 : PAL.flame0)
        } else {
          setRgb(out, i, b > 50 ? PAL.sand2 : PAL.sand0)
        }
      } else if (b > 100) {
        setRgb(out, i, PAL.lapis1)
      } else {
        setRgb(out, i, b > 50 ? PAL.sand2 : PAL.sand0)
      }
    }
  }
  return out
}

/** Boost bright core of egypt-torch frames toward gold3 and snap strictly to EGYPT_PAL_KEYS. */
export function remapEgyptTorch(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const shifted = rgba.slice()
  for (let i = 0; i < shifted.length; i += 4) {
    if (shifted[i + 3] !== 255) continue
    if (shifted[i] > 235 && shifted[i + 1] > 205) {
      setRgb(shifted, i, PAL.gold3)
    }
  }
  return snapToPalette(shifted, EGYPT_PAL_KEYS)
}

/** Extract one 16x16 torch frame (0..4) from a remapped 48x32 sheet and add a bronze collar + tomb0 shaft outline. */
export function buildTorchFrame(remappedSheet: Uint8ClampedArray, sheetW: number, frameIndex: number): Uint8ClampedArray {
  const W = 16, H = 16
  const out = new Uint8ClampedArray(W * H * 4)
  const sx = (frameIndex % 3) * W
  const sy = Math.floor(frameIndex / 3) * H
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const src = ((sy + y) * sheetW + (sx + x)) * 4
      const dst = (y * W + x) * 4
      out.set(remappedSheet.subarray(src, src + 4), dst)
    }
  }
  // Add bronze sconce collar & dark shaft outline so the torch matches Map 1's crisp line weight.
  const collar: readonly string[] = [
    '......oggo......',
    '......okko......',
    '......oggo......'
  ]
  for (let dy = 0; dy < collar.length; dy++) {
    const y = 9 + dy
    for (let x = 0; x < W; x++) {
      const ch = collar[dy][x]
      if (ch === '.') continue
      setRgb(out, (y * W + x) * 4, ch === 'k' ? PAL.gold1 : ch === 'g' ? PAL.gold0 : PAL.tomb0)
    }
  }
  for (let y = 12; y <= 14; y++) {
    setRgb(out, (y * W + 6) * 4, PAL.tomb0)
    setRgb(out, (y * W + 9) * 4, PAL.tomb0)
  }
  setRgb(out, (15 * W + 7) * 4, PAL.tomb0)
  setRgb(out, (15 * W + 8) * 4, PAL.tomb0)
  return out
}

const HANGING_BOWL_UNDER: readonly string[] = [
  '...ossutttssso..',
  '....ooskgysoo...',
  '.....oogkgoo....',
  '......ooyoo.....',
  '.......oYo......',
  '........o.......'
]

/** Extract fire + bowl (top 16 rows) of a remapped brazier frame (0..2) and give it a suspended bowl underside + lugs. */
export function buildHangingBrazierFrame(remappedBrazier: Uint8ClampedArray, sheetW: number, frameIndex: number): Uint8ClampedArray {
  const W = 16, H = 22
  const out = new Uint8ClampedArray(W * H * 4)
  const sx = frameIndex * W
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < W; x++) {
      const src = (y * sheetW + (sx + x)) * 4
      const dst = (y * W + x) * 4
      out.set(remappedBrazier.subarray(src, src + 4), dst)
    }
  }
  // Bronze chain ring lugs on the bowl rim (symmetric at x=2 and x=14 around center x=8).
  for (const x of [2, 14]) {
    setRgb(out, (13 * W + x) * 4, PAL.gold1)
    setRgb(out, (14 * W + x) * 4, PAL.gold0)
  }
  const palette: Record<string, number> = {
    o: PAL.tomb0, s: PAL.sand0, t: PAL.sand1, u: PAL.sand2, g: PAL.gold0, k: PAL.gold1, y: PAL.gold2, Y: PAL.gold3
  }
  for (let dy = 0; dy < HANGING_BOWL_UNDER.length; dy++) {
    const y = 16 + dy
    for (let x = 0; x < W; x++) {
      const ch = HANGING_BOWL_UNDER[dy][x]
      if (ch !== '.') setRgb(out, (y * W + x) * 4, palette[ch])
    }
  }
  return out
}
