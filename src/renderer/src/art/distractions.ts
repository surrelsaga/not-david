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

// Tile the 1 px strand vertically from the top edge to the spider's abdomen as it descends.
export const SPIDER_STRAND = {
  size: { w: 1, h: 6 },
  legend: { l: 'moon1', m: 'moon0' },
  frames: { default: ['l', 'm', 'm', 'l', 'm', 'm'] }
} as const satisfies SpriteSet<'default'>

// PAL has no green. Use the amber ramp until a slime ramp is available.
const SLIME_LEGEND = { o: 'night0', d: 'gold0', m: 'gold1', h: 'gold2', w: 'gold3' } as const satisfies Legend

// Repeat the strip at y=0 in screen coordinates and spawn drips under the low lobes.
export const SLIME_EDGE = {
  size: { w: 32, h: 9 },
  legend: SLIME_LEGEND,
  frames: {
    default: [
      'mmmmmhhhhmmmmmmmmhhhhhhmmmmmmmmm',
      'mhhhwmmmmmmmmmhhhwmmmmmmmmhhhmmm',
      'mmmmmhhmmmmmmmhhmmmmmmmmhhmmmmmm',
      'mmdmmmmmmmddddmmmmmmdddmmmmmmmmm',
      'doooodmmdddoodmmmmmddooodmmmmddd',
      '.....odddoo..oddmmddo...oddmoo..',
      '......ooo.....odmdoo.....ooo....',
      '...............odo..............',
      '................o...............'
    ]
  }
} as const satisfies SpriteSet<'default'>

export type SlimeDripFrame = 'bead' | 'stretch' | 'detach' | 'fall'

// 8 fps once per drip. Keep its anchor fixed through detach, then accelerate it downward from fall.
export const SLIME_DRIP = {
  size: { w: 8, h: 14 },
  legend: SLIME_LEGEND,
  anims: { drip: ['bead', 'stretch', 'detach', 'fall'] },
  frames: {
    bead: [
      '..oddo..', '..ohmo..', '.ohmmdo.', '.owhmdo.', '..oddo..', '...oo...',
      '........', '........', '........', '........', '........', '........', '........', '........'
    ],
    stretch: [
      '..oddo..', '..ohmo..', '...mo...', '...mo...', '...ho...', '..ohmo..', '..owdo..',
      '.ohmmdo.', '.ohmmdo.', '..oddo..', '...oo...', '........', '........', '........'
    ],
    detach: [
      '...oo...', '...d....', '........', '........', '...o....', '...ho...', '..ohmo..',
      '..ohmo..', '..owmdo.', '.ohmmdo.', '..odddo.', '...ooo..', '........', '........'
    ],
    fall: [
      '........', '........', '........', '........', '........', '........', '........',
      '...o....', '..oho...', '..owmo..', '.ohmmdo.', '.ohmddo.', '..oddo..', '...oo...'
    ]
  }
} as const satisfies SpriteSet<SlimeDripFrame> & { anims: { drip: readonly SlimeDripFrame[] } }

export type PigeonFrame = 'land0' | 'land1' | 'stand' | 'bob'

// Land at 8 fps, then bob at 3 fps. Arc in from above and perch with row 13 on the statue crown.
export const PIGEON = {
  size: { w: 18, h: 14 },
  legend: { o: 'night0', d: 'guard1', b: 'moon0', n: 'night5', g: 'marble1', s: 'marble2', w: 'marble4', e: 'gold2', r: 'red2' },
  anims: { land: ['land0', 'land1', 'stand'], stand: ['stand', 'bob'] },
  frames: {
    land0: [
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
      '.........ro.ro....',
      '..........ro.ro...'
    ],
    land1: [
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
      '.........ro.ro....',
      '........rro.rro...'
    ],
    stand: [
      '..................',
      '..................',
      '...........ooo....',
      '..........obebo...',
      '..........obdboo..',
      '.........obbdgweo.',
      '.......oobndgsso..',
      '......osggsdgsso..',
      '..oo.ossgggdggo...',
      '.obdoogsggggoo....',
      'obddoooggggoo.....',
      '.ooo...ooooo......',
      '.........ro.ro....',
      '........rro.rro...'
    ],
    bob: [
      '..................',
      '..................',
      '..................',
      '..................',
      '............ooo...',
      '...........obebo..',
      '.......ooo.obdboo.',
      '......osggobndgweo',
      '..oo.ossgggdgssoo.',
      '.obdoogsgggdgso...',
      'obddoooggggoo.....',
      '.ooo...ooooo......',
      '.........ro.ro....',
      '........rro.rro...'
    ]
  }
} as const satisfies SpriteSet<PigeonFrame> & { anims: Readonly<Record<'land' | 'stand', readonly PigeonFrame[]>> }

// Stamp briefly a few pixels below the perch after a head bob.
export const PIGEON_SPLAT = {
  size: { w: 14, h: 9 },
  legend: { o: 'night0', d: 'marble1', s: 'marble2', w: 'marble4' },
  frames: {
    default: [
      '...w..........',
      '..........w...',
      '......oo......',
      '.w...owwo.....',
      '..o.owwsdo.ow.',
      '..owoowwsoo...',
      '..oswwwwsddoo.',
      '.w..osssdddo..',
      '.....oooooo...'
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
    w: 'marble4', r: 'red2', d: 'gold0', m: 'gold1', h: 'gold2', l: 'gold3'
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
  spiderStrand: SPIDER_STRAND,
  slimeEdge: SLIME_EDGE,
  slimeDrip: SLIME_DRIP,
  pigeon: PIGEON,
  pigeonSplat: PIGEON_SPLAT,
  fly: FLY,
  coin: COIN,
  coinHud: COIN_HUD
} as const satisfies Record<string, SpriteSet>
