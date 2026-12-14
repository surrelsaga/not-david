import { mkdirSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[a-z]+$/i.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context)
    }
    return nextResolve(specifier, context)
  }
})

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const [{ PAL }, sprites] = await Promise.all([
  import(resolve(root, 'src/renderer/src/art/palette.ts')),
  import(resolve(root, 'src/renderer/src/art/sprites.ts'))
])

const {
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
  THIEF,
  THIEF_RECOLOUR,
  spriteToRGBA
} = sprites

const SCALE = 4

// Tiny 3x5 bitmap font for clean crisp labels on the sheet
const FONT = {
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['011', '100', '100', '100', '011'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  G: ['011', '100', '101', '101', '011'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  J: ['001', '001', '001', '101', '010'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['101', '111', '111', '101', '101'],
  N: ['101', '111', '111', '111', '101'],
  O: ['010', '101', '101', '101', '010'],
  P: ['110', '101', '110', '100', '100'],
  Q: ['010', '101', '101', '111', '011'],
  R: ['110', '101', '110', '101', '101'],
  S: ['011', '100', '010', '001', '110'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  W: ['101', '101', '111', '111', '101'],
  X: ['101', '101', '010', '101', '101'],
  Y: ['101', '101', '010', '010', '010'],
  Z: ['111', '001', '010', '100', '111'],
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['110', '001', '010', '100', '111'],
  '3': ['110', '001', '010', '001', '110'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '110', '001', '110'],
  '6': ['011', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '110'],
  ':': ['000', '010', '000', '010', '000'],
  '-': ['000', '000', '111', '000', '000'],
  '+': ['000', '010', '111', '010', '000'],
  ',': ['000', '000', '000', '010', '100'],
  '.': ['000', '000', '000', '000', '010'],
  '/': ['001', '001', '010', '100', '100'],
  '(': ['010', '100', '100', '100', '010'],
  ')': ['010', '001', '001', '001', '010'],
  ' ': ['000', '000', '000', '000', '000']
}

function rgb(hex) {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff]
}

class Canvas {
  constructor(w, h, bgHex) {
    this.w = w
    this.h = h
    this.data = new Uint8ClampedArray(w * h * 4)
    const [r, g, b] = rgb(bgHex)
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = r
      this.data[i + 1] = g
      this.data[i + 2] = b
      this.data[i + 3] = 255
    }
  }

  fillRect(x, y, w, h, hex) {
    const [r, g, b] = rgb(hex)
    const x0 = Math.max(0, Math.round(x))
    const y0 = Math.max(0, Math.round(y))
    const x1 = Math.min(this.w, Math.round(x + w))
    const y1 = Math.min(this.h, Math.round(y + h))
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const i = (py * this.w + px) * 4
        this.data[i] = r
        this.data[i + 1] = g
        this.data[i + 2] = b
        this.data[i + 3] = 255
      }
    }
  }

  blit(img, dx, dy, scale = SCALE) {
    for (let sy = 0; sy < img.h; sy++) {
      for (let sx = 0; sx < img.w; sx++) {
        const si = (sy * img.w + sx) * 4
        const a = img.data[si + 3]
        if (a === 0) continue
        const r = img.data[si]
        const g = img.data[si + 1]
        const b = img.data[si + 2]
        const px0 = dx + sx * scale
        const py0 = dy + sy * scale
        for (let oy = 0; oy < scale; oy++) {
          const py = py0 + oy
          if (py < 0 || py >= this.h) continue
          for (let ox = 0; ox < scale; ox++) {
            const px = px0 + ox
            if (px < 0 || px >= this.w) continue
            const di = (py * this.w + px) * 4
            this.data[di] = r
            this.data[di + 1] = g
            this.data[di + 2] = b
            this.data[di + 3] = a
          }
        }
      }
    }
  }

  text(str, x, y, hex = PAL.marble4, scale = 2) {
    const upper = str.toUpperCase()
    let cursor = x
    for (const ch of upper) {
      const glyph = FONT[ch] ?? FONT[' ']
      for (let gy = 0; gy < 5; gy++) {
        for (let gx = 0; gx < 3; gx++) {
          if (glyph[gy][gx] === '1') {
            this.fillRect(cursor + gx * scale, y + gy * scale, scale, scale, hex)
          }
        }
      }
      cursor += 4 * scale
    }
  }
}

// 16x20 oval placeholder head matching face/crop.ts ellipse mask & outline
function makePlaceholderHead(look, expression = 'neutral') {
  const w = 16
  const h = 20
  const data = new Uint8ClampedArray(w * h * 4)
  const rx = w / 2
  const ry = h / 2

  const ramps = {
    thief: [PAL.wood2, PAL.skin, PAL.beam],
    statue: [PAL.marble1, PAL.marble3, PAL.marble4],
    portrait: [PAL.wood1, PAL.gold1, PAL.gold2]
  }
  const [shadow, mid, hi] = ramps[look]
  const [or, og, ob] = rgb(PAL.night0)

  const put = (x, y, hex) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return
    const [r, g, b] = rgb(hex)
    const i = (y * w + x) * 4
    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
    data[i + 3] = 255
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - rx
      const dy = y + 0.5 - ry
      if ((dx / rx) ** 2 + (dy / ry) ** 2 >= 1) continue
      const isOutline = (dx / (rx - 1)) ** 2 + (dy / (ry - 1)) ** 2 >= 1
      if (isOutline) {
        put(x, y, PAL.night0)
      } else {
        const tone = dx < -1 && dy < 1 ? hi : dx > 2 || dy > 4 ? shadow : mid
        put(x, y, tone)
      }
    }
  }

  // Facial features (facing slightly right, crisp dark night0)
  const eyeCol = look === 'statue' ? PAL.marble0 : PAL.night0
  // Eyes
  put(6, 9, eyeCol)
  put(6, 10, eyeCol)
  put(10, 9, eyeCol)
  put(10, 10, eyeCol)

  // Mouth
  if (expression === 'happy') {
    put(6, 14, eyeCol)
    put(7, 15, eyeCol)
    put(8, 15, eyeCol)
    put(9, 15, eyeCol)
    put(10, 14, eyeCol)
  } else if (expression === 'surprise') {
    put(7, 13, eyeCol)
    put(8, 13, eyeCol)
    put(7, 14, eyeCol)
    put(8, 14, eyeCol)
    put(7, 15, eyeCol)
    put(8, 15, eyeCol)
  } else {
    put(6, 14, eyeCol)
    put(7, 14, eyeCol)
    put(8, 14, eyeCol)
    put(9, 14, eyeCol)
    put(10, 14, eyeCol)
  }

  // Subtle marble crack matching crop.ts on statue face
  if (look === 'statue') {
    for (const [dx, dy] of [[0, 0], [-1, 1], [-1, 2], [-2, 3]]) {
      put(11 + dx, 5 + dy, PAL.marble0)
    }
  }

  // Keep lint-happy reference to or/og/ob
  void or; void og; void ob
  return { w, h, data }
}

function encodePNG(w, h, rgba) {
  const stride = w * 4 + 1
  const raw = Buffer.alloc(stride * h)
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * stride + 1)
  }
  const compressed = deflateSync(raw)

  const crcTable = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    crcTable[n] = c >>> 0
  }
  const crc32 = (buf) => {
    let c = 0xffffffff
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type, payload) => {
    const t = Buffer.from(type, 'ascii')
    const len = Buffer.alloc(4)
    len.writeUInt32BE(payload.length, 0)
    const crcBuf = Buffer.concat([t, payload])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(crcBuf), 0)
    return Buffer.concat([len, t, payload, crc])
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0))
  ])
}

// Build sheet layout (1080 x 900)
const sheet = new Canvas(1080, 900, PAL.night2)
const pad = 24

// Helper to draw a subtle section box & header
function section(title, x, y, w, h) {
  sheet.fillRect(x, y, w, h, PAL.night1)
  sheet.fillRect(x + 2, y + 2, w - 4, h - 4, PAL.night2)
  sheet.text(title, x + 10, y + 10, PAL.gold2, 2)
}

// Title bar
sheet.text('STATUE HEIST - M5B SPRITE SHEET (4X ON NIGHT2)', pad, 16, PAL.marble4, 3)

// 1. Thief looks side-by-side with 16x20 placeholder head
section('1. THIEF LOOKS + 16X20 HEAD (4X)', pad, 44, 520, 224)
{
  const floorY = 232
  const drawThiefLook = (cx, label, look, expr, showBeanie) => {
    const bodyImg = spriteToRGBA(
      THIEF.frames.idle,
      THIEF.legend,
      look === 'thief' ? undefined : THIEF_RECOLOUR[look]
    )
    const headImg = makePlaceholderHead(look, expr)
    const bodyX = cx - (bodyImg.w * SCALE) / 2
    const bodyY = floorY - bodyImg.h * SCALE
    const headX = cx - (headImg.w * SCALE) / 2
    const headY = bodyY - headImg.h * SCALE
    sheet.blit(bodyImg, bodyX, bodyY)
    sheet.blit(headImg, headX, headY)
    if (showBeanie) {
      const beanieImg = spriteToRGBA(BEANIE.frames.default, BEANIE.legend)
      sheet.blit(beanieImg, headX, headY + 1 * SCALE)
    }
    sheet.text(label, cx - (label.length * 4 * 2) / 2, floorY + 10, PAL.moon1, 2)
  }

  // Baseline guide
  sheet.fillRect(pad + 16, floorY, 488, 2, PAL.night3)
  drawThiefLook(pad + 68, 'THIEF', 'thief', 'neutral', true)
  drawThiefLook(pad + 160, 'STATUE', 'statue', 'happy', false)
  drawThiefLook(pad + 252, 'PORTRAIT', 'portrait', 'surprise', false)

  // In-context: statue standing on plinth + portrait standing inside frame
  const plinthImg = spriteToRGBA(PLINTH.frames.default, PLINTH.legend)
  const happyIcon = spriteToRGBA(PLAQUE_FACES.frames.happy, PLAQUE_FACES.legend)
  const plinthX = pad + 306
  const plinthY = floorY - plinthImg.h * SCALE
  sheet.blit(plinthImg, plinthX, plinthY)
  sheet.blit(happyIcon, plinthX + PLINTH.plaqueSlot.x * SCALE, plinthY + PLINTH.plaqueSlot.y * SCALE)
  const statueBody = spriteToRGBA(THIEF.frames.idle, THIEF.legend, THIEF_RECOLOUR.statue)
  const statueHead = makePlaceholderHead('statue', 'happy')
  const sx = plinthX + (plinthImg.w * SCALE) / 2
  sheet.blit(statueBody, sx - (statueBody.w * SCALE) / 2, plinthY - statueBody.h * SCALE)
  sheet.blit(statueHead, sx - (statueHead.w * SCALE) / 2, plinthY - (statueBody.h + statueHead.h) * SCALE)
  sheet.text('ON PLINTH', plinthX + 18, floorY + 10, PAL.marble3, 2)

  const frameImg = spriteToRGBA(PORTRAIT_FRAME.frames.default, PORTRAIT_FRAME.legend)
  const screamIcon = spriteToRGBA(PLAQUE_FACES.frames.surprise, PLAQUE_FACES.legend)
  const frameX = pad + 408
  const frameY = floorY - frameImg.h * SCALE
  sheet.blit(frameImg, frameX, frameY)
  sheet.blit(screamIcon, frameX + PORTRAIT_FRAME.plaqueSlot.x * SCALE, frameY + PORTRAIT_FRAME.plaqueSlot.y * SCALE)
  const portBody = spriteToRGBA(THIEF.frames.idle, THIEF.legend, THIEF_RECOLOUR.portrait)
  const portHead = makePlaceholderHead('portrait', 'surprise')
  const px = frameX + (frameImg.w * SCALE) / 2
  // Portrait frame canvas spans rows 4..27; draw bust (head + upper torso cropped cleanly inside canvas)
  const bustBody = { w: portBody.w, h: 6, data: portBody.data.slice(0, portBody.w * 6 * 4) }
  const portHeadY = frameY + 4 * SCALE
  sheet.blit(bustBody, px - (bustBody.w * SCALE) / 2, portHeadY + (portHead.h - 1) * SCALE)
  sheet.blit(portHead, px - (portHead.w * SCALE) / 2, portHeadY)
  sheet.text('IN FRAME', frameX + 20, floorY + 10, PAL.gold2, 2)
}

// 2. Guard frames (14x40)
section('2. GUARD FRAMES (14X40, 4X) + LANTERN ORIGIN', 560, 44, 496, 224)
{
  const guardFrames = ['stand', 'turn', 'watch', 'walk0', 'walk1']
  const floorY = 232
  sheet.fillRect(576, floorY, 464, 2, PAL.night3)
  guardFrames.forEach((f, idx) => {
    const img = spriteToRGBA(GUARD.frames[f], GUARD.legend)
    const gx = 586 + idx * 92
    const gy = floorY - img.h * SCALE
    sheet.blit(img, gx, gy)
    const lp = GUARD.lantern[f]
    // Subtle cross-marker below label showing exact lantern pixel index
    sheet.text(f, gx + 4, floorY + 8, PAL.moon1, 2)
    sheet.text(`${lp.x},${lp.y}`, gx + 4, floorY + 20, PAL.gold3, 2)
  })
}

// 3. Thief body frames (12x16) & Beanie (16x5)
section('3. THIEF BODY FRAMES (12X16) + BEANIE (16X5)', pad, 282, 1032, 148)
{
  const names = Object.keys(THIEF.frames)
  const baseY = 396
  sheet.fillRect(pad + 16, baseY, 1000, 2, PAL.night3)
  names.forEach((name, idx) => {
    const img = spriteToRGBA(THIEF.frames[name], THIEF.legend)
    const x = pad + 20 + idx * 74
    const y = baseY - img.h * SCALE
    sheet.blit(img, x, y)
    sheet.text(name, x, baseY + 8, PAL.moon1, 2)
  })
  const beanieImg = spriteToRGBA(BEANIE.frames.default, BEANIE.legend)
  const bx = pad + 20 + names.length * 74 + 16
  sheet.blit(beanieImg, bx, baseY - beanieImg.h * SCALE - 20)
  sheet.text('BEANIE', bx, baseY + 8, PAL.moon1, 2)
}

// 4. Exhibits & Plaques
section('4. EXHIBITS & PLAQUE ICONS (4X + 3X READABILITY CHECK)', pad, 444, 580, 240)
{
  const baseY = 648
  sheet.fillRect(pad + 16, baseY, 548, 2, PAL.night3)

  // Plinth
  const plinthImg = spriteToRGBA(PLINTH.frames.default, PLINTH.legend)
  sheet.blit(plinthImg, pad + 20, baseY - plinthImg.h * SCALE)
  sheet.text('PLINTH', pad + 40, baseY + 10, PAL.marble3, 2)

  // Plaque faces at 4x and 3x
  const faceNames = ['happy', 'surprise', 'neutral']
  faceNames.forEach((face, idx) => {
    const img = spriteToRGBA(PLAQUE_FACES.frames[face], PLAQUE_FACES.legend)
    const x = pad + 24 + idx * 44
    sheet.blit(img, x, 482, 4)
    sheet.blit(img, x + 3, 524, 3)
    sheet.text(face.slice(0, 5), x - 2, 552, PAL.gold2, 2)
  })
  sheet.text('4X', pad + 160, 490, PAL.moon1, 2)
  sheet.text('3X', pad + 160, 528, PAL.moon1, 2)

  // Portrait frame
  const pFrame = spriteToRGBA(PORTRAIT_FRAME.frames.default, PORTRAIT_FRAME.legend)
  const pfx = pad + 216
  sheet.blit(pFrame, pfx, baseY - pFrame.h * SCALE)
  sheet.text('PORTRAIT FRAME', pfx - 2, baseY + 10, PAL.gold2, 2)

  // Golden painting (the goal)
  const goal = spriteToRGBA(GOLDEN_PAINTING.frames.default, GOLDEN_PAINTING.legend)
  const gx = pad + 388
  sheet.blit(goal, gx, baseY - goal.h * SCALE - 24)
  sheet.text('GOLDEN PAINTING', gx + 4, baseY + 10, PAL.gold3, 2)
}

// 5. Props: Checkpoint, Velvet Rope, Display Case
section('5. CHECKPOINT, VELVET ROPE, DISPLAY CASE (4X)', 618, 444, 438, 240)
{
  const baseY = 648
  sheet.fillRect(634, baseY, 406, 2, PAL.night3)

  // Checkpoint frames
  const cpNames = ['off0', 'off1', 'on0', 'on1']
  cpNames.forEach((f, idx) => {
    const img = spriteToRGBA(CHECKPOINT.frames[f], CHECKPOINT.legend)
    const cx = 636 + idx * 44
    sheet.blit(img, cx, baseY - img.h * SCALE)
    sheet.text(f, cx + 2, baseY + 10, f.startsWith('on') ? PAL.gold3 : PAL.moon1, 2)
  })

  // Velvet rope standalone + assembled post-rope-post
  const postImg = spriteToRGBA(ROPE_POST.frames.default, ROPE_POST.legend)
  const ropeImg = spriteToRGBA(ROPE_SEGMENT.frames.default, ROPE_SEGMENT.legend)
  const rx = 826
  const postY = baseY - postImg.h * SCALE
  sheet.blit(postImg, rx, postY)
  sheet.blit(ropeImg, rx + 3 * SCALE, postY + 3 * SCALE)
  sheet.blit(postImg, rx + 18 * SCALE, postY)
  sheet.text('POST+ROPE', rx + 8, baseY + 10, PAL.red2, 2)

  // Display case
  const dcImg = spriteToRGBA(DISPLAY_CASE.frames.default, DISPLAY_CASE.legend)
  const dcx = 922
  sheet.blit(dcImg, dcx, baseY - dcImg.h * SCALE - 36)
  sheet.text('DISPLAY CASE', dcx + 12, baseY - 22, PAL.moon1, 2)
}

// 6. Palette swatch strip at bottom for verification
section('6. GAME PALETTE (27 COLOURS)', pad, 698, 1032, 178)
{
  const entries = Object.entries(PAL)
  entries.forEach(([name, hex], idx) => {
    const col = idx % 9
    const row = Math.floor(idx / 9)
    const x = pad + 20 + col * 112
    const y = 736 + row * 44
    sheet.fillRect(x, y, 24, 24, hex)
    sheet.text(name, x + 30, y + 6, PAL.marble4, 2)
  })
}

const outPath = resolve(root, 'out/shots/m5b-sprites.png')
mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, encodePNG(sheet.w, sheet.h, sheet.data))
console.log(`Wrote ${outPath} (${sheet.w}x${sheet.h})`)
