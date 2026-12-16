import type { Legend, SpriteSet } from './sprites'

export type SpiderFrame = 'walk0' | 'walk1' | 'walk2' | 'walk3'

const SPIDER_LEGEND = { o: 'night0', d: 'night2', m: 'night4', h: 'night5', r: 'red2', w: 'gold3' } as const satisfies Legend

// 10 fps walk. Drop on the strand, then scuttle across the screen with short pauses.
export const SPIDER = {
  size: { w: 22, h: 12 },
  legend: SPIDER_LEGEND,
  anims: { walk: ['walk0', 'walk1', 'walk2', 'walk3'] },
  frames: {
    walk0: [
      '......................',
      '.....mh........hm.....',
      '..m..dm..oooo..md..m..',
      '..dm..m.ohmddo.m..md..',
      '...mm.dohmddddod.mm...',
      '.....mmoomddoomm......',
      '...mmddomoooooddmm....',
      '..md..momwowom.m..dm..',
      '.md..md.orrro..dm..dm.',
      '....md...ooo....dm....',
      '...m..............m...',
      '......................'
    ],
    walk1: [
      '......................',
      '....mh..........hm....',
      '.....dm..oooo..md.....',
      '..mm..m.ohmddo.m..mm..',
      '....m.dohmddddod.m....',
      '.....mmoomddoomm......',
      '..mmdd.omooooo.ddmm...',
      '.md...momwowom.m...dm.',
      'md....m.orrro..m....dm',
      '.....md..ooo...dm.....',
      '.....m..........m.....',
      '......................'
    ],
    walk2: [
      '......................',
      '......h........h......',
      '..mh..m..oooo..m..hm..',
      '...md.m.ohmddo.m.dm...',
      '....md.ohmddddo.dm....',
      '.....mmoomddoomm......',
      '....md.omooooo.dm.....',
      '...md.mmowowomm.dm....',
      '..md.md.orrrro.dm.dm..',
      '....md...oooo...dm....',
      '......................',
      '......................'
    ],
    walk3: [
      '......................',
      '..............hm......',
      '......hm.oooo.md......',
      '.mh....mohmddom....hm.',
      '..dm...ohmddddo...md..',
      '....dmmoomddoommd.....',
      '...mm..omooooo..mm....',
      '..md...omwowo....dm...',
      '.md..m..orrro.m...dm..',
      '....md...ooo..dm......',
      '...m............m.....',
      '......................'
    ]
  }
} as const satisfies SpriteSet<SpiderFrame> & { anims: { walk: readonly SpiderFrame[] } }

// Crisp 34x20 hero spider (drawn at 2x scale) preserving SPIDER's eyes, highlight, and fang grin.
const spiderBody = [
  { row: 3, x: 13, str: 'oooooooo' },
  { row: 4, x: 11, str: 'oohmhhddoo' },
  { row: 5, x: 10, str: 'oohhmhddddoo' },
  { row: 6, x: 10, str: 'ohmmddddddddoo' },
  { row: 7, x: 10, str: 'odddddddddddo' },
  { row: 8, x: 10, str: 'oodddddddddoo' },
  { row: 9, x: 11, str: 'oomddddddoo' },
  { row: 10, x: 11, str: 'oomoooooomo' },
  { row: 11, x: 11, str: 'omoooooomo' },
  { row: 12, x: 11, str: 'omwwowwomo' },
  { row: 13, x: 11, str: 'omwwowwomo' },
  { row: 14, x: 12, str: 'oorrrroo' },
  { row: 15, x: 12, str: 'oorrrroo' },
  { row: 16, x: 13, str: 'oooooo' }
] as const

type LegSeg = readonly [number, number, string]
type LegPair = readonly LegSeg[]

function makeSpiderBigFrame(leftLegs: readonly LegPair[], rightLegs: readonly LegPair[]): string[] {
  const grid = Array.from({ length: 20 }, () => Array<string>(34).fill('.'))
  const paint = (x: number, y: number, ch: string) => {
    if (x >= 0 && x < 34 && y >= 0 && y < 20) grid[y][x] = ch
  }
  const drawLegs = (legs: readonly LegPair[], mirror: boolean) => {
    for (const pair of legs) {
      for (const [lx, ly, ch] of pair) paint(mirror ? 33 - lx : lx, ly, ch)
    }
  }
  drawLegs(leftLegs, false)
  drawLegs(rightLegs, true)
  for (const { row, x, str } of spiderBody) {
    for (let i = 0; i < str.length; i++) paint(x + i, row, str[i])
  }
  return grid.map((r) => r.join(''))
}

const legA: readonly LegPair[] = [
  [[10, 8, 'm'], [9, 8, 'm'], [9, 6, 'm'], [9, 5, 'h'], [8, 4, 'h'], [7, 2, 'h'], [6, 2, 'm'], [6, 3, 'm'], [5, 4, 'm'], [5, 5, 'd'], [4, 6, 'm'], [4, 7, 'h']],
  [[10, 10, 'm'], [9, 10, 'm'], [8, 8, 'm'], [7, 8, 'h'], [6, 6, 'h'], [5, 5, 'h'], [4, 5, 'm'], [4, 6, 'm'], [3, 7, 'm'], [2, 9, 'm'], [2, 10, 'h']],
  [[10, 12, 'm'], [9, 12, 'm'], [8, 11, 'm'], [7, 10, 'h'], [6, 10, 'h'], [5, 11, 'm'], [5, 12, 'm'], [4, 13, 'm'], [3, 15, 'm'], [3, 16, 'm'], [2, 17, 'h']],
  [[11, 13, 'm'], [10, 14, 'm'], [9, 14, 'm'], [8, 15, 'h'], [7, 15, 'h'], [6, 16, 'm'], [6, 17, 'm'], [5, 18, 'm'], [4, 19, 'h']]
]
const legB: readonly LegPair[] = [
  [[10, 8, 'm'], [9, 8, 'm'], [9, 7, 'm'], [8, 6, 'h'], [7, 5, 'h'], [6, 3, 'h'], [5, 3, 'm'], [5, 4, 'm'], [4, 5, 'm'], [3, 7, 'm'], [3, 8, 'h']],
  [[10, 10, 'm'], [9, 10, 'm'], [8, 9, 'm'], [7, 9, 'h'], [6, 8, 'h'], [5, 7, 'h'], [4, 7, 'm'], [3, 8, 'm'], [3, 9, 'm'], [2, 10, 'm'], [1, 12, 'h']],
  [[10, 12, 'm'], [9, 12, 'm'], [8, 12, 'm'], [7, 12, 'h'], [6, 12, 'h'], [5, 13, 'm'], [5, 14, 'm'], [4, 15, 'm'], [3, 17, 'm'], [3, 18, 'h']],
  [[11, 13, 'm'], [10, 14, 'm'], [10, 15, 'm'], [9, 16, 'h'], [8, 16, 'h'], [7, 17, 'm'], [6, 18, 'm'], [5, 19, 'h']]
]

export const SPIDER_BIG = {
  size: { w: 34, h: 20 },
  legend: SPIDER_LEGEND,
  anims: { walk: ['walk0', 'walk1', 'walk2', 'walk3'] },
  frames: {
    walk0: makeSpiderBigFrame(legA, legA),
    walk1: makeSpiderBigFrame(legB, legA),
    walk2: makeSpiderBigFrame(legB, legB),
    walk3: makeSpiderBigFrame(legA, legB)
  }
} as const satisfies SpriteSet<SpiderFrame> & { anims: { walk: readonly SpiderFrame[] } }

// Crisp metaball + droplet rasterizer for separate native-scale organic slime splashes.
const SLIME_LEGEND = { d: 'slime0', m: 'slime1', h: 'slime2', w: 'marble4' } as const satisfies Legend
type SlimeLobe = { cx: number; cy: number; rx: number; ry: number; weight: number }
type SlimeDroplet = { cx: number; cy: number; rx: number; ry: number }
type SlimeCrescent = { cx: number; cy: number; rx: number; ry: number; cutCx: number; cutCy: number; cutRx: number; cutRy: number }

function buildSlimeSplat(
  w: number, h: number,
  lobes: readonly SlimeLobe[],
  droplets: readonly SlimeDroplet[],
  highlights: readonly SlimeCrescent[],
  glints: readonly (readonly [number, number])[]
) {
  const filled = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => {
      const px = x + 0.5
      const py = y + 0.5
      let field = 0
      for (const l of lobes) {
        const dx = (px - l.cx) / l.rx
        const dy = (py - l.cy) / l.ry
        field += l.weight / (dx * dx + dy * dy + 0.14)
      }
      if (field >= 1) return true
      return droplets.some((d) => ((px - d.cx) / d.rx) ** 2 + ((py - d.cy) / d.ry) ** 2 <= 1)
    })
  )

  const grid: string[][] = filled.map((row, y) =>
    row.map((on, x) => {
      if (!on) return '.'
      const border = x === 0 || x === w - 1 || y === 0 || y === h - 1 ||
        !filled[y - 1][x] || !filled[y + 1][x] || !filled[y][x - 1] || !filled[y][x + 1]
      return border ? 'd' : 'm'
    })
  )

  // Subtle viscous lower-lip thickness on interior bottom edges.
  for (let y = Math.floor(h * 0.55); y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (grid[y][x] === 'm' && grid[y + 1][x] === 'd' && filled[y - 1][x]) {
        grid[y][x] = 'd'
      }
    }
  }

  for (const c of highlights) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (grid[y][x] !== 'm') continue
        const px = x + 0.5
        const py = y + 0.5
        const outer = ((px - c.cx) / c.rx) ** 2 + ((py - c.cy) / c.ry) ** 2
        const inner = ((px - c.cutCx) / c.cutRx) ** 2 + ((py - c.cutCy) / c.cutRy) ** 2
        if (outer <= 1 && inner >= 1) grid[y][x] = 'h'
      }
    }
  }

  for (const [gx, gy] of glints) {
    if (gx >= 0 && gx < w && gy >= 0 && gy < h && grid[gy][gx] !== '.' && grid[gy][gx] !== 'd') {
      grid[gy][gx] = 'w'
    }
  }

  return {
    size: { w, h },
    legend: SLIME_LEGEND,
    frames: { default: grid.map((r) => r.join('')) }
  } as const satisfies SpriteSet<'default'>
}

export const SLIME_SPLAT_L = buildSlimeSplat(
  76, 60,
  [
    { cx: 36, cy: 29, rx: 14, ry: 12, weight: 0.72 },
    { cx: 20, cy: 21, rx: 10, ry: 8, weight: 0.55 },
    { cx: 52, cy: 22, rx: 11, ry: 8, weight: 0.58 },
    { cx: 25, cy: 40, rx: 9, ry: 9, weight: 0.52 },
    { cx: 49, cy: 39, rx: 10, ry: 8, weight: 0.54 },
    { cx: 14, cy: 33, rx: 6, ry: 5, weight: 0.34 },
    { cx: 61, cy: 31, rx: 7, ry: 5, weight: 0.36 }
  ],
  [
    { cx: 8, cy: 13, rx: 3.2, ry: 2.8 },
    { cx: 66, cy: 12, rx: 2.8, ry: 2.6 },
    { cx: 70, cy: 42, rx: 3.0, ry: 2.8 },
    { cx: 10, cy: 49, rx: 2.8, ry: 2.6 },
    { cx: 40, cy: 8, rx: 2.6, ry: 2.5 }
  ],
  [
    { cx: 26, cy: 23, rx: 12, ry: 9, cutCx: 29, cutCy: 26, cutRx: 11, cutRy: 8 },
    { cx: 50, cy: 21, rx: 8, ry: 5, cutCx: 51, cutCy: 23, cutRx: 7, cutRy: 4 }
  ],
  [[20, 17], [21, 17], [19, 18], [46, 17], [47, 17]]
)

export const SLIME_SPLAT_W = buildSlimeSplat(
  68, 46,
  [
    { cx: 33, cy: 22, rx: 16, ry: 10, weight: 0.74 },
    { cx: 17, cy: 18, rx: 11, ry: 8, weight: 0.58 },
    { cx: 50, cy: 25, rx: 11, ry: 8, weight: 0.58 },
    { cx: 28, cy: 31, rx: 9, ry: 7, weight: 0.48 },
    { cx: 43, cy: 15, rx: 7, ry: 6, weight: 0.36 }
  ],
  [
    { cx: 6, cy: 10, rx: 2.8, ry: 2.5 },
    { cx: 61, cy: 13, rx: 3.0, ry: 2.6 },
    { cx: 58, cy: 38, rx: 2.6, ry: 2.4 },
    { cx: 11, cy: 35, rx: 2.6, ry: 2.4 }
  ],
  [
    { cx: 24, cy: 18, rx: 12, ry: 7, cutCx: 27, cutCy: 21, cutRx: 11, cutRy: 6 }
  ],
  [[19, 14], [20, 14], [18, 15]]
)

export const SLIME_SPLAT_M = buildSlimeSplat(
  54, 44,
  [
    { cx: 27, cy: 22, rx: 11, ry: 10, weight: 0.72 },
    { cx: 16, cy: 15, rx: 8, ry: 7, weight: 0.52 },
    { cx: 38, cy: 17, rx: 8, ry: 7, weight: 0.52 },
    { cx: 24, cy: 31, rx: 8, ry: 7, weight: 0.50 }
  ],
  [
    { cx: 7, cy: 9, rx: 2.6, ry: 2.4 },
    { cx: 47, cy: 10, rx: 2.6, ry: 2.4 },
    { cx: 45, cy: 35, rx: 2.7, ry: 2.5 },
    { cx: 9, cy: 36, rx: 2.5, ry: 2.3 }
  ],
  [
    { cx: 21, cy: 17, rx: 9, ry: 6, cutCx: 23, cutCy: 19, cutRx: 8, cutRy: 5 }
  ],
  [[16, 13], [17, 13], [16, 14]]
)

export const SLIME_SPLAT_S = buildSlimeSplat(
  34, 28,
  [
    { cx: 17, cy: 14, rx: 8.5, ry: 7, weight: 0.74 },
    { cx: 10, cy: 10, rx: 5.5, ry: 4.5, weight: 0.48 },
    { cx: 24, cy: 17, rx: 5.5, ry: 4.5, weight: 0.48 }
  ],
  [
    { cx: 4.5, cy: 5.5, rx: 2.1, ry: 2.0 },
    { cx: 29, cy: 7.5, rx: 2.1, ry: 2.0 },
    { cx: 27, cy: 23.5, rx: 2.1, ry: 2.0 }
  ],
  [
    { cx: 13, cy: 10, rx: 6, ry: 4.5, cutCx: 15, cutCy: 12, cutRx: 5.5, cutRy: 4 }
  ],
  [[10, 8], [11, 8]]
)

export const SLIME_BALL = {
  size: { w: 13, h: 9 },
  legend: SLIME_LEGEND,
  frames: { default: [
    '......ddd....', '....ddmmmdd..', '..dmhmwwhmmd.', '...dmhmmmmmd.',
    '.dmmhmmmmhmmd', '..dmmmmmmmmd.', 'dmmd.dmmmdd..', '.dd...ddd....', '.............'
  ] }
} as const satisfies SpriteSet<'default'>

export type PigeonFrame = 'up' | 'level' | 'down'

// 20x15 pigeon with tucked red feet, iridescent neck sheen, twin wing-bars, and unbroken belly in downstroke.
export const PIGEON = {
  size: { w: 20, h: 15 },
  legend: {
    o: 'night0', d: 'guard1', b: 'moon0', i: 'slime0', n: 'night5',
    g: 'marble1', s: 'marble2', l: 'marble3', w: 'marble4', e: 'gold2', r: 'red2'
  },
  anims: { flap: ['up', 'level', 'down', 'level'] },
  frames: {
    up: [
      '..oo................',
      '.obwo...............',
      '.obwbo..............',
      '..obsbo......ooo....',
      '..odbsbo....obnbo...',
      '...odsbo...obiebo...',
      '....odsbo.obndbboo..',
      '.....odsoobigllssso.',
      '...oooodssslsdggso..',
      '.oobdglsgsggdggoo...',
      'obddoooggglggoo.....',
      '.ooo...oorrroo......',
      '.......oooooo.......',
      '....................',
      '....................'
    ],
    level: [
      '....................',
      '....................',
      '.............ooo....',
      '............obnbo...',
      '..oo.......obiebo...',
      '.obwbo....obndbboo..',
      '..odbsbooobigllssso.',
      '...odbsbslssdggso...',
      '....odsssgggdggo....',
      '..oobdglsggggoo.....',
      '.obddoooggoooo......',
      '..ooo...oorrro......',
      '........ooooo.......',
      '....................',
      '....................'
    ],
    down: [
      '....................',
      '....................',
      '.............ooo....',
      '............obnbo...',
      '...........obiebo...',
      '..........obndbboo..',
      '........oobigllssso.',
      '.......olggsdggso...',
      '...oo.olssggdggo....',
      '..obdoolgggggoo.....',
      '.obddoodbsbooo......',
      '.oooo.odbsbrro......',
      '......odbsbo........',
      '......obwbo.........',
      '.......ooo..........'
    ]
  }
} as const satisfies SpriteSet<PigeonFrame> & { anims: { flap: readonly PigeonFrame[] } }

export const PIGEON_SPLAT = {
  size: { w: 18, h: 14 },
  legend: { o: 'guard1', k: 'marble0', s: 'marble2', m: 'marble3', w: 'marble4' },
  frames: {
    default: [
      '....w.............',
      '..............w...',
      '.......ooo........',
      '..w...owwwo.......',
      '...s.owwwwmo..m...',
      '....owwkkwwmo.....',
      '..oowwkokwwwsoo...',
      '.sowwwwwwwwmmwoo..',
      '..oowwwwwwmmoo....',
      '....oowwwsoo......',
      '..m...owwo....w...',
      '......osmo........',
      '.......oo.........',
      '........o.........'
    ]
  }
} as const satisfies SpriteSet<'default'>

export const PIGEON_DROP = {
  size: { w: 4, h: 6 },
  legend: { s: 'marble2', w: 'marble4' },
  frames: {
    default: [
      '.s..',
      '.w..',
      'sws.',
      'swws',
      '.ww.',
      '..s.'
    ]
  }
} as const satisfies SpriteSet<'default'>

export type FeatherFrame = 'tilt0' | 'tilt1'

export const FEATHER = {
  size: { w: 6, h: 4 },
  legend: { o: 'guard1', s: 'marble2', w: 'marble4' },
  anims: { flutter: ['tilt0', 'tilt1'] },
  frames: {
    tilt0: [
      '.oow..',
      'oswws.',
      '.ooos.',
      '....o.'
    ],
    tilt1: [
      '..woo.',
      '.swwso',
      '.sooo.',
      '.o....'
    ]
  }
} as const satisfies SpriteSet<FeatherFrame> & { anims: { flutter: readonly FeatherFrame[] } }

export type FlyFrame = 'buzz0' | 'buzz1'

// 11x9 side-view swarm fly facing right: dark oval body, bright red eye, translucent swept wing.
export const FLY = {
  size: { w: 11, h: 9 },
  legend: { o: 'night0', d: 'night2', m: 'night4', r: 'red2', s: 'moon0', b: 'moon1', w: 'marble4' },
  anims: { buzz: ['buzz0', 'buzz1'] },
  frames: {
    buzz0: [
      '.sww.......',
      'sbbw.......',
      '.ssbs......',
      '..oosoo....',
      '.odmmdorro.',
      'ooddddoorro',
      '.ooooo.ooo.',
      '..o.o..o...',
      '...........'
    ],
    buzz1: [
      '...........',
      '..sww......',
      '.sbbbs.....',
      '..oosoo....',
      '.odmmdorro.',
      'ooddddoorro',
      '.ooooo.ooo.',
      '...o.o.o...',
      '...........'
    ]
  }
} as const satisfies SpriteSet<FlyFrame> & { anims: { buzz: readonly FlyFrame[] } }

// 36x30 native-scale housefly: two distinct red compound eyes, striped thorax, banded abdomen, veined V/flight wings, 6 bent legs.
const LENS_FLY_W = 36
const LENS_FLY_H = 30

const lensFlyBodyRows = [
  { y: 3, x: 15, str: 'o.oo.o' },
  { y: 4, x: 13, str: 'oooookoooo' },
  { y: 5, x: 12, str: 'orwrokoorwro' },
  { y: 6, x: 12, str: 'orrrrkoorrro' },
  { y: 7, x: 12, str: 'oRRRokooRRRo' },
  { y: 8, x: 13, str: 'ooookkoooo' },
  { y: 9, x: 14, str: 'oooooooo' },
  { y: 10, x: 13, str: 'ookmkkmdoo' },
  { y: 11, x: 12, str: 'ookmhkkmhkoo' },
  { y: 12, x: 12, str: 'odhmhdkdhmho' },
  { y: 13, x: 12, str: 'odhmhdkdhmho' },
  { y: 14, x: 12, str: 'odhmddkdhmho' },
  { y: 15, x: 13, str: 'okmddkddmo' },
  { y: 16, x: 13, str: 'ookdkkkdoo' },
  { y: 17, x: 14, str: 'oooooooo' },
  { y: 18, x: 13, str: 'oodmmkmmko' },
  { y: 19, x: 13, str: 'ookkkkkkko' },
  { y: 20, x: 13, str: 'odmhdkddho' },
  { y: 21, x: 13, str: 'okkkkkkkko' },
  { y: 22, x: 13, str: 'odmhdkddho' },
  { y: 23, x: 13, str: 'ookkkkkkoo' },
  { y: 24, x: 14, str: 'odmdkddo' },
  { y: 25, x: 14, str: 'ookkkkoo' },
  { y: 26, x: 15, str: 'okdkko' },
  { y: 27, x: 16, str: 'oooo' }
] as const

// Landed 35-degree V-delta translucent wings (left wing cols 4..13; mirrored for right wing cols 22..31).
const landedLeftWing = [
  { y: 11, x: 10, str: 'oo' },
  { y: 12, x: 9, str: 'obwo' },
  { y: 13, x: 8, str: 'obwbo' },
  { y: 14, x: 7, str: 'obsbwo' },
  { y: 15, x: 6, str: 'obbsbbo' },
  { y: 16, x: 6, str: 'owbsbbso' },
  { y: 17, x: 5, str: 'obbsbbsso' },
  { y: 18, x: 5, str: 'obbsbwsso' },
  { y: 19, x: 4, str: 'oobbsbbsso' },
  { y: 20, x: 4, str: 'obbssbsbso' },
  { y: 21, x: 4, str: 'obssbbssso' },
  { y: 22, x: 5, str: 'ossbbssho' },
  { y: 23, x: 6, str: 'osbbssho' },
  { y: 24, x: 7, str: 'ossbsho' },
  { y: 25, x: 8, str: 'oossho' },
  { y: 26, x: 9, str: 'oooo' }
] as const

const flightBeat0LeftWing = [
  { y: 6, x: 3, str: 'ooooooo' },
  { y: 7, x: 2, str: 'obbwwwwboo' },
  { y: 8, x: 1, str: 'obwbbsbbbbbo' },
  { y: 9, x: 1, str: 'obwbbssbbbbo' },
  { y: 10, x: 1, str: 'obbssbsbssbo' },
  { y: 11, x: 2, str: 'obbsbssssbo' },
  { y: 12, x: 3, str: 'ossbbssbso' },
  { y: 13, x: 5, str: 'osssbbso' },
  { y: 14, x: 7, str: 'ossssho' },
  { y: 15, x: 9, str: 'oooo' }
] as const

const flightBeat1LeftWing = [
  { y: 11, x: 7, str: 'oooooo' },
  { y: 12, x: 5, str: 'obbwwwboo' },
  { y: 13, x: 3, str: 'obwbbsbbbbo' },
  { y: 14, x: 3, str: 'obssbbssbso' },
  { y: 15, x: 4, str: 'ossbsbbsho' },
  { y: 16, x: 5, str: 'ossbbssho' },
  { y: 17, x: 7, str: 'ossssho' },
  { y: 18, x: 9, str: 'oooo' }
] as const

type LensLegSet = {
  frontLeft: readonly (readonly [number, number, string])[]
  frontRight: readonly (readonly [number, number, string])[]
  midLeft: readonly (readonly [number, number, string])[]
  midRight: readonly (readonly [number, number, string])[]
  rearLeft: readonly (readonly [number, number, string])[]
  rearRight: readonly (readonly [number, number, string])[]
}

const stdFrontL: readonly (readonly [number, number, string])[] = [
  [13, 8, 'o'], [11, 7, 'm'], [10, 6, 'n'], [9, 4, 'm'], [9, 3, 'n'], [8, 2, 'o']
]
const stdFrontR: readonly (readonly [number, number, string])[] = stdFrontL.map(([x, y, c]) => [35 - x, y, c])
const stdMidL: readonly (readonly [number, number, string])[] = [
  [11, 12, 'o'], [9, 11, 'm'], [7, 11, 'n'], [5, 13, 'm'], [4, 14, 'n'], [3, 15, 'o']
]
const stdMidR: readonly (readonly [number, number, string])[] = stdMidL.map(([x, y, c]) => [35 - x, y, c])
const stdRearL: readonly (readonly [number, number, string])[] = [
  [12, 16, 'o'], [10, 18, 'm'], [9, 20, 'n'], [8, 23, 'm'], [7, 25, 'n'], [6, 27, 'o']
]
const stdRearR: readonly (readonly [number, number, string])[] = stdRearL.map(([x, y, c]) => [35 - x, y, c])

const rub0Legs: LensLegSet = {
  frontLeft: [[14, 4, 'm'], [14, 2, 'n'], [15, 1, 'm'], [16, 1, 'n'], [17, 2, 'o']],
  frontRight: [[21, 4, 'm'], [21, 2, 'n'], [20, 1, 'm'], [19, 1, 'n'], [18, 1, 'o']],
  midLeft: stdMidL, midRight: stdMidR, rearLeft: stdRearL, rearRight: stdRearR
}
const rub1Legs: LensLegSet = {
  frontLeft: [[14, 4, 'm'], [14, 2, 'n'], [15, 1, 'm'], [16, 1, 'n'], [17, 1, 'o']],
  frontRight: [[21, 4, 'm'], [21, 2, 'n'], [20, 1, 'm'], [19, 1, 'n'], [18, 2, 'o']],
  midLeft: stdMidL, midRight: stdMidR, rearLeft: stdRearL, rearRight: stdRearR
}
const walk0Legs: LensLegSet = {
  frontLeft: stdFrontL.map(([x, y, c]) => [x, y - 1, c]),
  frontRight: stdFrontR.map(([x, y, c]) => [x, y + 1, c]),
  midLeft: stdMidL.map(([x, y, c]) => [x, y + 1, c]),
  midRight: stdMidR.map(([x, y, c]) => [x, y - 1, c]),
  rearLeft: stdRearL.map(([x, y, c]) => [x, y - 1, c]),
  rearRight: stdRearR.map(([x, y, c]) => [x, y + 1, c])
}
const walk1Legs: LensLegSet = {
  frontLeft: stdFrontL.map(([x, y, c]) => [x, y + 1, c]),
  frontRight: stdFrontR.map(([x, y, c]) => [x, y - 1, c]),
  midLeft: stdMidL.map(([x, y, c]) => [x, y - 1, c]),
  midRight: stdMidR.map(([x, y, c]) => [x, y + 1, c]),
  rearLeft: stdRearL.map(([x, y, c]) => [x, y + 1, c]),
  rearRight: stdRearR.map(([x, y, c]) => [x, y - 1, c])
}
const flightLegs: LensLegSet = {
  frontLeft: [[13, 8, 'o'], [11, 7, 'm'], [10, 6, 'n']],
  frontRight: [[22, 8, 'o'], [24, 7, 'm'], [25, 6, 'n']],
  midLeft: [[11, 13, 'o'], [10, 15, 'm'], [9, 16, 'n']],
  midRight: [[24, 13, 'o'], [25, 15, 'm'], [26, 16, 'n']],
  rearLeft: [[12, 17, 'o'], [11, 20, 'm'], [10, 23, 'n'], [9, 25, 'o']],
  rearRight: [[23, 17, 'o'], [24, 20, 'm'], [25, 23, 'n'], [26, 25, 'o']]
}

function makeLensFlyFrame(leftWing: readonly { y: number; x: number; str: string }[], legs: LensLegSet): string[] {
  const grid = Array.from({ length: LENS_FLY_H }, () => Array<string>(LENS_FLY_W).fill('.'))
  const put = (x: number, y: number, ch: string) => {
    if (x >= 0 && x < LENS_FLY_W && y >= 0 && y < LENS_FLY_H && ch !== '.') grid[y][x] = ch
  }
  for (const seg of [...legs.frontLeft, ...legs.frontRight, ...legs.midLeft, ...legs.midRight, ...legs.rearLeft, ...legs.rearRight]) {
    put(seg[0], seg[1], seg[2])
  }
  for (const { y, x, str } of leftWing) {
    for (let i = 0; i < str.length; i++) {
      put(x + i, y, str[i])
      put(LENS_FLY_W - 1 - (x + i), y, str[i])
    }
  }
  for (const { y, x, str } of lensFlyBodyRows) {
    for (let i = 0; i < str.length; i++) put(x + i, y, str[i])
  }
  return grid.map((r) => r.join(''))
}

export type LensFlyFrame = 'beat0' | 'beat1' | 'rub0' | 'rub1' | 'walk0' | 'walk1'

export const LENS_FLY = {
  size: { w: LENS_FLY_W, h: LENS_FLY_H },
  legend: {
    o: 'night0', k: 'night1', d: 'night2', m: 'night3', n: 'night5', h: 'guard1',
    s: 'moon0', b: 'moon1', w: 'marble4', R: 'red1', r: 'red2'
  },
  anims: {
    flight: ['beat0', 'beat1'],
    groom: ['rub0', 'rub1'],
    walk: ['walk0', 'walk1']
  },
  frames: {
    beat0: makeLensFlyFrame(flightBeat0LeftWing, flightLegs),
    beat1: makeLensFlyFrame(flightBeat1LeftWing, flightLegs),
    rub0: makeLensFlyFrame(landedLeftWing, rub0Legs),
    rub1: makeLensFlyFrame(landedLeftWing, rub1Legs),
    walk0: makeLensFlyFrame(landedLeftWing, walk0Legs),
    walk1: makeLensFlyFrame(landedLeftWing, walk1Legs)
  }
} as const satisfies SpriteSet<LensFlyFrame> & { anims: Readonly<Record<'flight' | 'groom' | 'walk', readonly LensFlyFrame[]>> }

const COIN_LEGEND = { o: 'gold0', k: 'gold1', y: 'gold2', w: 'gold3' } as const satisfies Legend

export type CoinFrame = 'face' | 'turn0' | 'edge' | 'turn1'

// 8 fps spin with an optional 1 px vertical bob over the pickup point.
export const COIN = {
  size: { w: 10, h: 10 },
  legend: COIN_LEGEND,
  anims: { spin: ['face', 'turn0', 'edge', 'turn1'] },
  frames: {
    face: [
      '...oooo...', '..owwwko..', '.owykyyko.', 'owykwwyyko', 'owykkykyko',
      'oyykywyyko', 'oyykwyyyko', '.okyyyko..', '..okkko...', '...ooo....'
    ],
    turn0: [
      '....oo....', '...owko...', '..owyyko..', '..owkyko..', '..owwyko..',
      '..oykyko..', '..oykyko..', '..okyko...', '...oko....', '....o.....'
    ],
    edge: [
      '....oo....', '....wo....', '....wo....', '....wo....', '....yo....',
      '....yo....', '....yo....', '....ko....', '....ko....', '....oo....'
    ],
    turn1: [
      '....oo....', '...okwo...', '..okyywo..', '..okykywo.', '..okywywo.',
      '..okykyyo.', '..okykyyo.', '...okyko..', '....oko...', '.....o....'
    ]
  }
} as const satisfies SpriteSet<CoinFrame> & { anims: { spin: readonly CoinFrame[] } }

export const COIN_HUD = {
  size: { w: 7, h: 7 },
  legend: COIN_LEGEND,
  frames: {
    default: [
      '..ooo..', '.owwyo.', 'owykyko', 'owkwwko', 'oyykyko', '.okkko.', '..ooo..'
    ]
  }
} as const satisfies SpriteSet<'default'>

export const DISTRACTION_ICONS = {
  size: { w: 9, h: 9 },
  legend: {
    o: 'night0', p: 'night5', b: 'moon0', c: 'moon1', s: 'marble2',
    w: 'marble4', r: 'red2', d: 'slime0', m: 'slime1', h: 'slime1', l: 'slime2'
  },
  frames: {
    spider: [
      '.........', '.p.....p.', '..p.o.p..', '.ppopopp.', 'p.opppo.p',
      '..powop..', '.p.oro.p.', 'p...o...p', '.........'
    ],
    slime: [
      '.d.....d.', '..d.ddd..', '..dmwmmd.', '.ddmlmmdd', '.dmlmmmmd',
      '.dmmmmmd.', '..ddmmdd.', '...d..d..', '.d.......'
    ],
    pigeon: [
      '.........', '.....ooo.', '....obro.', '....obsho', '...obpso.',
      'o.osssso.', 'obsssoo..', '.oooo....', '....r.r..'
    ],
    fly: [
      '.o.....o.', 'cwc...cwc', 'occc.ccco', '.oroporo.', '.o.opo.o.',
      '..opppo..', '.o.opo.o.', '...ooo...', '.........'
    ]
  }
} as const satisfies SpriteSet<'spider' | 'slime' | 'pigeon' | 'fly'>

export const DISTRACTION_SPRITES = {
  spider: SPIDER,
  spiderBig: SPIDER_BIG,
  slimeL: SLIME_SPLAT_L,
  slimeW: SLIME_SPLAT_W,
  slimeM: SLIME_SPLAT_M,
  slimeS: SLIME_SPLAT_S,
  slimeBall: SLIME_BALL,
  pigeon: PIGEON,
  pigeonSplat: PIGEON_SPLAT,
  pigeonDrop: PIGEON_DROP,
  feather: FEATHER,
  fly: FLY,
  lensFly: LENS_FLY,
  coin: COIN,
  coinHud: COIN_HUD
} as const satisfies Record<string, SpriteSet>
