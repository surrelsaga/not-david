import type { Legend, Point, SpriteSet } from './sprites'

export const EGYPT_SPRITE_LEGEND: Legend = {
  o: 'tomb0',   // crisp tomb outline
  d: 'tomb1',   // warm recessed tomb niche backing
  p: 'night0',  // 7x7 plaque slot backing matching PLAQUE_FACES
  s: 'sand0',   // dark sandstone
  t: 'sand1',   // mid sandstone
  u: 'sand2',   // warm sandstone
  v: 'sand3',   // lit sandstone highlight
  w: 'wood1',   // dark bronze / cedar
  g: 'gold0',   // dark gold
  k: 'gold1',   // mid gold
  y: 'gold2',   // bright gold
  Y: 'gold3',   // specular gold
  B: 'beam',    // brightest glint
  b: 'lapis0',  // deep lapis lazuli
  c: 'lapis1',  // bright turquoise/lapis inlay
  r: 'red2'     // carnelian accent
}

// 1. Golden Mask on sandstone plinth (32x26, same size class as GOLDEN_PAINTING)
export const GOLDEN_MASK = {
  size: { w: 32, h: 26 },
  legend: EGYPT_SPRITE_LEGEND,
  frames: {
    default: [
      '.............oooooo.............',
      '............oBYYYYYo............',
      '..........ooYYyrYYkkko..........',
      '........ooYYybbBbbbykkko........',
      '.......oYYybbccccccbbykko.......',
      '......oYYybcyyyyyyyycbykko......',
      '.....oYYybcyyBYYYYyyykcbkko.....',
      '....oYYybcypppoYYopppyycbkko....',
      '....oyybcyypBYpYYpYBpyycbkko....',
      '...oyybcoyybbbbYYbbbbyyocbkko...',
      '...oykbcoyyyyyyBYYyyyyykocbko...',
      '...oykbcoyyyyyyYYkyyyyykocbko...',
      '...ogkbcoyyykkggggkkyyykocbgo...',
      '....ogkbcooyykkkkkkyyykoocbgo...',
      '....ogkbc.ooyyykkyyyko.ocbgo....',
      '.....ogg..okkyboobyko..oggo.....',
      '.....ooo.oyycyybbbyyyo.ooo......',
      '........oybccryybycrbyo.........',
      '.......ooyybbccbybccbgyo........',
      '.....oovvvvvvvvvvvvvvvvvoo......',
      '....ovvvuuuuuuuuuuuuuuutttso....',
      '....ogkkkkkkkkkkkkkkkkkkkggo....',
      '....ouubcyyuuuuuuuuuuyycbuso....',
      '....otttssssssssssssssssssso....',
      '...oouuutttssssssssssssttttso...',
      '...oooooooooooooooooooooooooo...'
    ]
  }
} as const satisfies SpriteSet<'default'>

// 2. Empty mask plinth (32x26, shown when a fake Golden Mask is opened)
export const EMPTY_MASK = {
  size: { w: 32, h: 26 },
  legend: EGYPT_SPRITE_LEGEND,
  frames: {
    default: [
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '...............oo...............',
      '..............oYko..............',
      '...............oo...............',
      '...............ko...............',
      '...............go...............',
      '..............oggo..............',
      '.....oovvvvvvvvvvvvvvvvvoo......',
      '....ovvvuuuuuuuuuuuuuuutttso....',
      '....ogkkkkkkkkkkkkkkkkkkkggo....',
      '....ouubcyyuuuuuuuuuuyycbuso....',
      '....otttssssssssssssssssssso....',
      '...oouuutttssssssssssssttttso...',
      '...oooooooooooooooooooooooooo...'
    ]
  }
} as const satisfies SpriteSet<'default'>

// 3. Carried Golden Mask (10x8, same size as carriedPainting)
export const CARRIED_MASK = {
  size: { w: 10, h: 8 },
  legend: EGYPT_SPRITE_LEGEND,
  frames: {
    default: [
      '..oooooo..',
      '.oYYbcbko.',
      'oYybbbbYko',
      'oybYYYYyko',
      'okbyyyybko',
      'ogbyrrybgo',
      '.oogbbgoo.',
      '...oooo...'
    ]
  }
} as const satisfies SpriteSet<'default'>

// 4. Egyptian pharaoh-style sandstone plinth (28x14, exact same size & plaqueSlot as PLINTH)
export const EGYPT_PLINTH = {
  size: { w: 28, h: 14 },
  legend: EGYPT_SPRITE_LEGEND,
  plaqueSlot: { x: 10, y: 4 } as Point,
  frames: {
    default: [
      '.oooooooooooooooooooooooooo.',
      'ovvvvvvvuuuuuuuuttttttttssso',
      'ouuuuuuuttttttttssssssssssso',
      '.oocbbgyyyyyyyyyyyyykgbbcoo.',
      '.oututboypppppppppyoktutsso.',
      '.oubcbtoypppppppppgokbcbuso.',
      '.oututboypppppppppyoktutsso.',
      '.oubcbtoypppppppppgokbcbuso.',
      '.outstboypppppppppyoktstsso.',
      '.oussssoypppppppppgokssssso.',
      '.otssstboyppppppppgoktsssto.',
      '.ossstugkkkkkkkkkkkggutssso.',
      'ouuuutttttttssssssssttttttso',
      'oooooooooooooooooooooooooooo'
    ]
  }
} as const satisfies SpriteSet<'default'> & { readonly plaqueSlot: Point }

// 5. Egyptian wall-painting shrine frame (26x40, exact same size, face aperture & plaqueSlot as PORTRAIT_FRAME)
export const EGYPT_PORTRAIT_FRAME = {
  size: { w: 26, h: 40 },
  legend: EGYPT_SPRITE_LEGEND,
  plaqueSlot: { x: 9, y: 31 } as Point,
  frames: {
    default: [
      '..oooooooooooooooooooooo..',
      '.ovvvvuuYYYrrYYYuuutttsso.',
      'ovvuukkbbccccccbbkkttsssuo',
      'ouksooggggggggggggggooksuo',
      'oukbowddddddddddddddddkbuo',
      'obcbowddddddddddddddddcbuo',
      'oyryowddddddddddddddddryuo',
      'otksowddddddddddddddddstuo',
      'oukbowddddddddddddddddkbuo',
      'obcbowddddddddddddddddcbuo',
      'oykyowddddddddddddddddkyuo',
      'obcbowddddddddddddddddcbuo',
      'otksowddddddddddddddddstuo',
      'oyryowddddddddddddddddryuo',
      'obcbowddddddddddddddddcbuo',
      'oukbowddddddddddddddddkbuo',
      'otksowddddddddddddddddstuo',
      'obcbowddddddddddddddddcbuo',
      'oyryowddddddddddddddddryuo',
      'oukbowddddddddddddddddkbuo',
      'obcbowddddddddddddddddcbuo',
      'otksowddddddddddddddddstuo',
      'oykyowddddddddddddddddkyuo',
      'obcbowddddddddddddddddcbuo',
      'oukbowddddddddddddddddkbuo',
      'otksowddddddddddddddddstuo',
      'oukbowddddddddddddddddkbuo',
      'obcbowddddddddddddddddcbuo',
      'oukbooooooooooooooooooyggo',
      'ouukkkkkkkkkkkkkkkkkkggsso',
      'okbcooyyyyyyyyyykkogcbkko.',
      '.ouugkoyppppppppppkoggkko.',
      '..ooogoyppppppppppkogooo..',
      '.....ooyppppppppppkoo.....',
      '......oyppppppppppko......',
      '......oyppppppppppko......',
      '......oyppppppppppko......',
      '......oyppppppppppko......',
      '......ogkkkkkkkkkkko......',
      '......oooooooooooooo......'
    ]
  }
} as const satisfies SpriteSet<'default'> & { readonly plaqueSlot: Point }

export const EGYPT_SPRITES = {
  goldenMask: GOLDEN_MASK,
  emptyMask: EMPTY_MASK,
  carriedMask: CARRIED_MASK,
  egyptPlinth: EGYPT_PLINTH,
  egyptPortraitFrame: EGYPT_PORTRAIT_FRAME
} as const
