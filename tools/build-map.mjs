// ASCII blockout -> Tiled JSON. Run: npm run map
// The ASCII plan is the source for both collision and dressing.
//
// Legend (one char = one 16px tile; object letters sit on the row the feet stand in):
//   #  solid stone    =  solid furniture   H  ladder   |  non-solid divider column
//   W  window         L  sconce            B  banner   *  chandelier (all decor)
//   S  spawn          E  exit           P  real-painting candidate (fixed in lessons)  C  checkpoint
//   A  match entrance and exit           o  match coin
//   @  solo spawn and match entrance
//   F  fake-only painting (always placed, never in the real candidate pool)
//   <  guard looking left               >  guard looking right
//   b  left-facing blink guard   t  left-facing talk guard   g  left-facing movement-only guard
//   a  statue, neutral   s  statue, smile   x  statue, scream
//   j  armour lesson guard (blink, head, face)  d  mummy lesson guard  v  right-facing movement guard
//   ?  optional stand exhibit
//   h  heart          f  speed           i  invisibility
//
// Seeded pick-up slots use one kind each, with at most one pick-up in a guard zone.
// Keep slots at least 12 tiles from spawn and exit and off the first entrance stretch.
// Put hearts by later lanterns or paintings, speed before an open walk, and invisibility
// at the approach to a long lit stretch with few places to hide. Tutorial pick-ups are fixed.
// Match coins share guard zones. Spread them across separate walks and platforms.
//   m  mummy             k  suit of armour
//   U  empty display plinth   r  velvet rope
//   c  checkpoint lantern on a divider column
//   p  portrait, smile  n  portrait, neutral (max one per map)  q  portrait, scream
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const [src = 'maps/grand-hall.txt', out = 'src/renderer/src/maps/grand-hall.json'] = process.argv.slice(2)
const egypt = src.endsWith('egyptian-wing.txt')
const T = 16
const rows = readFileSync(src, 'utf8').trimEnd().split('\n')
const H = rows.length, W = rows[0].length
if (rows.some((r) => r.length !== W)) throw new Error('all rows must be the same width')
const at = (c, r) => rows[r]?.[c] ?? '#'

const solid = (ch) => ch === '#' || ch === '='
const layer = (name, gids) => ({
  type: 'tilelayer', name, x: 0, y: 0, width: W, height: H, opacity: 1, visible: true,
  data: rows.flatMap((r) => [...r].map((c) => (gids[c] ?? 0)))
})

const CHECKS = { b: 'blink', t: 'talk', g: '', j: 'blink,head,face', d: '', v: '' }
const PICKUP = { h: 'heart', f: 'speed', i: 'invisibility', o: 'coin' }
const tutorial = rows.some((row) => row.includes('c'))
const EXHIBIT = { m: ['mummy'], k: ['armour'], a: ['statue', 'neutral'], s: ['statue', 'happy'], x: ['statue', 'surprise'], p: ['portrait', 'happy'], n: ['portrait', 'neutral'], q: ['portrait', 'surprise'] }
const props = (o) => Object.entries(o).map(([name, value]) => ({ name, type: typeof value === 'number' ? 'int' : 'string', value }))
const objects = []
let id = 1
const add = (type, c, r, extra = {}, w = 0, h = 0) =>
  objects.push({ id: id++, name: '', type, x: c * T + T / 2, y: (r + 1) * T, width: w, height: h, rotation: 0, visible: true, point: !w, properties: props(extra) })

// A guard lights from where he stands to the first full-height wall or `|` in the direction he faces,
// and from his floor up to the ceiling.
function zone(c, r, dir) {
  let top = r
  while (!solid(at(c, top - 1))) top--
  const wall = (x) => [...Array(r - top + 1)].every((_, i) => solid(at(x, top + i))) || [...Array(r - top + 1)].some((_, i) => '|c'.includes(at(x, top + i)))
  let end = c
  while (!wall(end + dir)) end += dir
  const x0 = Math.min(c, end), x1 = Math.max(c, end)
  return { zx: x0 * T, zy: top * T, zw: (x1 - x0 + 1) * T, zh: (r - top + 1) * T }
}

rows.forEach((row, r) => [...row].forEach((ch, c) => {
  if (ch === '@') {
    add('spawn', c, r, { layout: egypt ? 'egyptian-wing' : 'grand-hall' })
    add('entrance', c, r)
  }
  else if (ch === 'S') add('spawn', c, r)
  else if (ch === 'E') add('exit', c, r)
  else if (ch === 'A') add('entrance', c, r)
  else if (ch === '?') add('exhibitSlot', c, r)
  else if (ch in PICKUP) add(tutorial ? 'pickup' : 'pickupSlot', c, r, { kind: PICKUP[ch] })
  else if (ch === 'F') add('fake', c, r)
  else if (ch === 'P') add('painting', c, r)
  else if (ch === 'C' || ch === 'c') add('checkpoint', c, r)
  else if (ch === '<' || ch === '>' || ch in CHECKS) {
    const dir = ch === '>' || ch === 'v' ? 1 : -1
    const checks = CHECKS[ch]
    add('guard', c, r, { facing: dir, ...zone(c, r, dir), ...(checks !== undefined ? { checks } : {}), ...(ch === 'd' ? { warning: 1.65 } : {}) })
  }
  else if (EXHIBIT[ch]) {
    const [kind, face] = EXHIBIT[ch]
    add('exhibit', c, r, { kind, ...(face ? { face } : {}) })
  }
}))

// Ladder shafts are in shadow: one rect per vertical run of H.
for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) {
  if (at(c, r) !== 'H' || at(c, r - 1) === 'H') continue
  let end = r
  while (at(c, end + 1) === 'H') end++
  objects.push({ id: id++, name: '', type: 'shadow', x: c * T, y: r * T, width: T, height: (end - r + 1) * T, rotation: 0, visible: true, properties: [] })
}

// The tutorial adds two decor-only markers beyond the Hall's tileset.
const columns = rows.some((row) => /[Ur]/.test(row)) ? 10 : 8
const neutral = objects.filter((o) => o.properties.some((p) => p.value === 'neutral')).length
if (neutral > 1) throw new Error(`max one neutral exhibit per map, found ${neutral}`)

const json = JSON.stringify({
  type: 'map', version: '1.10', tiledversion: '1.11.0', orientation: 'orthogonal', renderorder: 'right-down',
  width: W, height: H, tilewidth: T, tileheight: T, infinite: false, nextlayerid: 5, nextobjectid: id,
  ...(egypt ? { properties: props({ theme: 'egypt' }) } : {}),
  tilesets: [{ firstgid: 1, name: 'blockout', image: 'blockout.png', imagewidth: columns * T, imageheight: 16, tilewidth: T, tileheight: T, tilecount: columns, columns, margin: 0, spacing: 0 }],
  layers: [
    layer('ground', { '#': 1, '=': 4 }), layer('ladders', { H: 2 }),
    layer('decor', { '|': 3, W: 5, L: 6, B: 7, '*': 8, c: 3, U: 9, r: 10 }),
    { type: 'objectgroup', name: 'objects', x: 0, y: 0, opacity: 1, visible: true, draworder: 'topdown', objects }
  ]
})
if (!existsSync(out) || readFileSync(out, 'utf8') !== json) writeFileSync(out, json)
console.log(`${out}: ${W}x${H} tiles, ${objects.length} objects`)
