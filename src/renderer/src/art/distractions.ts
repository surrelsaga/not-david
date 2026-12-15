import type { Legend, SpriteSet } from './sprites'

export type SpiderFrame = 'walk0' | 'walk1' | 'walk2' | 'walk3'

// 10 fps walk. Drop on the strand, then scuttle across the screen with short pauses.
export const SPIDER = {
  size: { w: 22, h: 12 },
  legend: { o: 'night0', d: 'night2', m: 'night4', h: 'night5', r: 'red2', w: 'gold3' },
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

export const SLIME_SPLAT = {
  size: { w: 32, h: 18 },
  legend: { d: 'slime0', m: 'slime1', h: 'slime2', w: 'marble4' },
  frames: {
    default: [
      '.........................h......',
      '.......m.................mm.....',
      '.......mh...............md......',
      '........md.....hh.....mmd.......',
      '..h.....mmd...hmm....hmmd.......',
      '..mm.....mmm..hmm...hmmm....m...',
      '...dd...hmhmmmhmmmmhmmmmd..hmd..',
      '......dhmhwmmmmmmhhmmmmmddmmd...',
      '..dhmmmmmhmmmmmmhwwhmmmmmddd....',
      'dmmmmhmmmmmmhmmmmmhhmmmmmmddd...',
      '...dmmmmhwwhmmmmmmmmmmmdmmmdddd.',
      '...dmmmmmhhmmmmdmmmmmmdddmmmm...',
      '.dmmmdddmmmmmmmdmmmddd..ddmmdd..',
      '..dmd...dmmmmmdddmmmdd....dmd...',
      '...d.....dddmd..dmmmd......d....',
      '.........dmd.....dmd........md..',
      '.....md...d.......md............',
      '..................d.............'
    ]
  }
} as const satisfies SpriteSet<'default'>

// Trace authored contours through pixel centers to keep the glass splat crisp at any scale.
type Pixel = readonly [number, number]
const slimeWidth = 120
const slimeHeight = 60
const slimePixels = Array.from({ length: slimeHeight }, () => Array<string>(slimeWidth).fill('.'))

function paintSlime(color: string, points: readonly Pixel[]): void {
  for (const [y, row] of slimePixels.entries()) {
    const edges = points.flatMap(([x1, y1], index) => {
      const [x2, y2] = points[(index + 1) % points.length]
      const scan = y + 0.5
      return (y1 > scan) !== (y2 > scan) ? [x1 + (scan - y1) * (x2 - x1) / (y2 - y1)] : []
    }).sort((a, b) => a - b)
    for (let i = 0; i < edges.length; i += 2) {
      row.fill(color, Math.ceil(edges[i] - 0.5), Math.ceil(edges[i + 1] - 0.5))
    }
  }
}

paintSlime('d', [
  [1, 23], [16, 21], [6, 7], [25, 17], [36, 13], [30, 3], [47, 12], [56, 9],
  [60, 0], [67, 9], [82, 10], [99, 3], [92, 14], [102, 19], [119, 13],
  [109, 24], [117, 30], [120, 36], [109, 34], [105, 42], [116, 54], [101, 49],
  [99, 54], [94, 54], [93, 50], [83, 54], [82, 59], [76, 59], [75, 54],
  [64, 56], [57, 56], [46, 53], [44, 58], [39, 58], [38, 53], [27, 50],
  [25, 54], [20, 54], [18, 50], [6, 54], [11, 44], [6, 38], [0, 37], [7, 31]
])
paintSlime('m', [
  [5, 24], [20, 22], [11, 12], [25, 19], [39, 14], [34, 7], [47, 14], [57, 11],
  [61, 4], [66, 11], [82, 12], [94, 7], [89, 15], [102, 21], [114, 16],
  [106, 24], [115, 31], [116, 34], [108, 32], [103, 42], [111, 50], [99, 46],
  [98, 52], [95, 52], [94, 48], [81, 52], [81, 57], [77, 57], [76, 52],
  [63, 54], [58, 54], [45, 51], [43, 56], [40, 56], [39, 51], [26, 48],
  [24, 52], [21, 52], [20, 47], [10, 51], [14, 44], [8, 36], [3, 37], [10, 31]
])
paintSlime('h', [[11, 26], [25, 22], [37, 18], [51, 17], [47, 20], [32, 22], [23, 26], [16, 27]])
paintSlime('w', [[19, 25], [27, 22], [37, 19], [41, 19], [36, 21], [27, 23]])
paintSlime('h', [[65, 17], [76, 15], [92, 18], [99, 23], [95, 23], [88, 20], [75, 18]])
paintSlime('w', [[73, 16], [81, 16], [88, 18], [81, 17]])
paintSlime('h', [[83, 46], [93, 41], [98, 35], [99, 39], [95, 45], [87, 47]])
paintSlime('d', [[16, 37], [23, 30], [35, 29], [38, 33], [33, 41], [22, 42]])
paintSlime('.', [[16, 37], [23, 30], [35, 29], [36, 33], [31, 39], [22, 40]])
paintSlime('d', [[51, 30], [58, 25], [66, 24], [73, 28], [76, 35], [72, 40], [62, 42], [54, 39]])
paintSlime('.', [[51, 30], [58, 25], [66, 24], [73, 28], [74, 34], [70, 38], [62, 40], [55, 37]])
paintSlime('d', [[83, 29], [88, 25], [96, 26], [101, 30], [97, 35], [91, 37], [84, 35]])
paintSlime('.', [[83, 29], [88, 25], [96, 26], [100, 30], [95, 34], [90, 35], [85, 33]])
paintSlime('.', [[40, 42], [45, 38], [49, 42], [46, 46], [42, 46]])

export const SLIME_GLASS = {
  size: { w: slimeWidth, h: slimeHeight },
  legend: SLIME_SPLAT.legend,
  frames: { default: slimePixels.map((row) => row.join('')) }
} satisfies SpriteSet<'default'>

export const SLIME_BALL = {
  size: { w: 13, h: 9 },
  legend: SLIME_SPLAT.legend,
  frames: { default: [
    '......ddd....', '....ddmmmdd..', '..dmhmwwhmmd.', '...dmhmmmmmd.',
    '.dmmhmmmmhmmd', '..dmmmmmmmmd.', 'dmmd.dmmmdd..', '.dd...ddd....', '.............'
  ] }
} as const satisfies SpriteSet<'default'>

export type PigeonFrame = 'up' | 'level' | 'down'

// Wingbeats follow the same silhouette, with feet tucked in flight.
export const PIGEON = {
  size: { w: 18, h: 14 },
  legend: { o: 'night0', d: 'guard1', b: 'moon0', n: 'night5', g: 'marble1', s: 'marble2', w: 'marble4', e: 'gold2', r: 'red2' },
  anims: { flap: ['up', 'level', 'down', 'level'] },
  frames: {
    up: [
      '.oo...............',
      'obbo..............',
      'obwbo.............',
      '.obsbo.....ooo....',
      '.odbsbo...obebo...',
      '..odsbo...obdboo..',
      '...odsbo.obbdgweo.',
      '....odsoobndgsso..',
      '...oodsssgsdgsso..',
      '.oobdgsgsggdggo...',
      'obddooogggggoo....',
      '.ooo...ooooo......',
      '.........oro......',
      '..................'
    ],
    level: [
      '..................',
      '..................',
      '...........ooo....',
      '..........obebo...',
      '.oo.......obdboo..',
      'obboo....obbdgweo.',
      '.odbboooobndgsso..',
      '..odbsbsggsdgsso..',
      '...odsssgggdggo...',
      '..oodgssggggoo....',
      'ooddooogoogoo.....',
      '.ooo....oooo......',
      '.........oro......',
      '..................'
    ],
    down: [
      '..................',
      '..................',
      '...........ooo....',
      '..........obebo...',
      '..........obdboo..',
      '.........obbdgweo.',
      '.......oobndgsso..',
      '......osggsdgsso..',
      '..oo.ossgggdggo...',
      '.obdooosggggoo....',
      'obddoodbsbooo.....',
      '.ooo.odbsbo.......',
      '....odbsbo........',
      '....obboo.........'
    ]
  }
} as const satisfies SpriteSet<PigeonFrame> & { anims: { flap: readonly PigeonFrame[] } }

export const PIGEON_SPLAT = {
  size: { w: 14, h: 11 },
  legend: { o: 'guard1', s: 'marble2', w: 'marble4' },
  frames: {
    default: [
      '...w..........',
      '..........w...',
      '......oo......',
      '.w...owwo.....',
      '..o.owwwso.ow.',
      '..owoowwwoo...',
      '..oswwwwwssoo.',
      '.w..oswwsooo..',
      '.....ooswo....',
      '.......owo....',
      '........o.....'
    ]
  }
} as const satisfies SpriteSet<'default'>

export type FlyFrame = 'buzz0' | 'buzz1'

// 16 fps buzz. Zig-zag around the nose at offsets (-12,-6) → (+8,+3) → (-4,+6) → (+12,-5).
export const FLY = {
  size: { w: 7, h: 7 },
  legend: { o: 'night0', d: 'night5', m: 'moon1', w: 'marble4', r: 'red2' },
  anims: { buzz: ['buzz0', 'buzz1'] },
  frames: {
    buzz0: [
      '.......', '.w...w.', 'mwm.mwm', '.modom.', '..rdr..', '..ooo..', '...o...'
    ],
    buzz1: [
      '.......', '.......', '..odo..', 'wmmdmmw', '.mrdrm.', '..ooo..', '...o...'
    ]
  }
} as const satisfies SpriteSet<FlyFrame> & { anims: { buzz: readonly FlyFrame[] } }

const lensFlyBody = [
  '...................',
  '...................',
  '......o.....o......',
  '.......o...o.......',
  '.......orroo.......',
  '......orrdrrd......',
  '...o..orwrwo..o....',
  '....o.oohhdo.o.....',
  '.oo..oohdddoo..oo..',
  '...oo.ohdddo.oo....',
  '.......oddho.......',
  '.....o.oddho.o.....',
  '....o.oodddoo.o....',
  '...o...oddho...o...',
  '........ooo........'
]

const lensFlyWings = [
  ['...................', '..so.........os....', '.swso.......osws...', 'oswwso.....oswwso..', '.ossmso...osmssso..', '..oomsso.ossmoo....', '....ooms.smoo......'],
  ['...................', '...................', '...................', '...................', '...................', '.osso.......osso...', 'oswwso.....oswwso..', '.ossmso...osmssso..', '..oosmso.osmsoo....', '....ooms.smoo......'],
  ['...................', '...................', '...................', '...................', '...................', '...................', '...................', '...................', '...................', '...oo.........oo...', '..osso.......osso..', '..oswso.....oswso..', '...osso.....osso...', '....oo.......oo....']
]

function lensFlyFrame(wings: readonly string[], hands?: string): string[] {
  return lensFlyBody.map((row, y) => {
    if (y === 4 && hands) return hands
    return [...row].map((pixel, x) => pixel === '.' ? wings[y]?.[x] ?? '.' : pixel).join('')
  })
}

type LensFlyFrame = 'beat0' | 'beat1' | 'rub0' | 'rub1'

export const LENS_FLY = {
  size: { w: 19, h: 15 },
  legend: { ...FLY.legend, h: 'night4', s: 'moon0' },
  anims: { flight: ['beat0', 'beat1'], groom: ['rub0', 'rub1'] },
  frames: {
    beat0: lensFlyFrame(lensFlyWings[0]),
    beat1: lensFlyFrame(lensFlyWings[1]),
    rub0: lensFlyFrame(lensFlyWings[2], '.....o.orroo.o.....'),
    rub1: lensFlyFrame(lensFlyWings[2], '......oorrooo......')
  }
} as const satisfies SpriteSet<LensFlyFrame> & { anims: Readonly<Record<'flight' | 'groom', readonly LensFlyFrame[]>> }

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
    w: 'marble4', r: 'red2', d: 'slime0', m: 'slime0', h: 'slime1', l: 'slime1'
  },
  frames: {
    spider: [
      '.........', '.p.....p.', '..p.o.p..', '.ppopopp.', 'p.opppo.p',
      '..powop..', '.p.oro.p.', 'p...o...p', '.........'
    ],
    slime: [
      '....o....', '...omo...', '...oho...', '..ohmdo..', '..olhmdo.', '.olhmddo.',
      '.ohhmdo..', '..oooo...', '.........'
    ],
    pigeon: [
      '.........', '.....ooo.', '....obro.', '....obsho', '...obpso.',
      'o.osssso.', 'obsssoo..', '.oooo....', '....r.r..'
    ],
    fly: [
      '.........', '.w.....w.', 'owc...cwo', '.occocco.', '..opppo..',
      '..orpro..', '...opo...', '....o....', '.........'
    ]
  }
} as const satisfies SpriteSet<'spider' | 'slime' | 'pigeon' | 'fly'>

export const DISTRACTION_SPRITES = {
  spider: SPIDER,
  slimeSplat: SLIME_SPLAT,
  slimeGlass: SLIME_GLASS,
  slimeBall: SLIME_BALL,
  pigeon: PIGEON,
  pigeonSplat: PIGEON_SPLAT,
  fly: FLY,
  lensFly: LENS_FLY,
  coin: COIN,
  coinHud: COIN_HUD
} as const satisfies Record<string, SpriteSet>
