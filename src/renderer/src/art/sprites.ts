import { PAL, type PalName } from './palette'
import { EGYPT_SPRITES } from './egypt-sprites'

export { CARRIED_MASK, EGYPT_PLINTH, EGYPT_PORTRAIT_FRAME, EGYPT_SPRITES, EMPTY_MASK, GOLDEN_MASK } from './egypt-sprites'

export type SpriteGrid = readonly string[]
export type Legend = Readonly<Record<string, PalName>>
export type RecolourMap = Readonly<Partial<Record<PalName, PalName>>>
export interface Point { readonly x: number; readonly y: number }
export interface Size { readonly w: number; readonly h: number }
export interface RGBAImage { readonly w: number; readonly h: number; readonly data: Uint8ClampedArray }
export interface SpriteSet<F extends string = string> {
  readonly size: Size
  readonly legend: Legend
  readonly frames: Readonly<Record<F, SpriteGrid>>
}
export type ThiefLook = 'thief' | 'statue' | 'portrait'

export function spriteToRGBA(sprite: SpriteGrid, legend: Legend, recolour?: RecolourMap): RGBAImage {
  const h = sprite.length
  const w = h > 0 ? sprite[0].length : 0
  const data = new Uint8ClampedArray(w * h * 4)

  for (let y = 0; y < h; y++) {
    const row = sprite[y]
    if (row.length !== w) {
      throw new Error(`Ragged sprite row ${y}: expected width ${w}, got ${row.length}`)
    }
    for (let x = 0; x < w; x++) {
      const ch = row[x]
      if (ch === '.') continue
      const base = legend[ch]
      if (!base) {
        throw new Error(`Unknown sprite legend char '${ch}' at (${x}, ${y})`)
      }
      const palName = recolour?.[base] ?? base
      const hex = PAL[palName]
      if (hex === undefined) {
        throw new Error(`Unknown PAL colour '${palName}' for char '${ch}'`)
      }
      const idx = (y * w + x) * 4
      data[idx] = (hex >> 16) & 0xff
      data[idx + 1] = (hex >> 8) & 0xff
      data[idx + 2] = hex & 0xff
      data[idx + 3] = 255
    }
  }

  return { w, h, data }
}

// 1. Thief body (12x16, faces right, no head — 16x20 live face sits on top)
export const THIEF_LEGEND: Legend = {
  o: 'night0', // outline & deep crease
  d: 'night1', // suit shadow & shoes
  s: 'guard0', // dark suit base
  m: 'night3', // suit mid-highlight
  h: 'guard1', // top-left catchlight & gloves
  a: 'night4', // belt buckle & clasp accent
  g: 'gold0',  // carried painting dark gold
  k: 'gold1',  // carried painting mid gold
  y: 'gold2',  // carried painting bright gold
  w: 'gold3',  // carried painting highlight
  r: 'red1',   // carried painting dark crimson
  R: 'red2'    // carried painting crimson accent
}

export const THIEF_RECOLOUR: Readonly<Record<'statue' | 'portrait', RecolourMap>> = {
  statue: {
    night0: 'night0',
    night1: 'marble0',
    guard0: 'marble1',
    night3: 'marble2',
    guard1: 'marble3',
    night4: 'marble4'
  },
  portrait: {
    night0: 'night0',
    night1: 'wood0',
    guard0: 'red1',
    night3: 'red2',
    guard1: 'gold1',
    night4: 'gold2'
  }
}

export type ThiefFrame =
  | 'idle'
  | 'walk0' | 'walk1' | 'walk2' | 'walk3'
  | 'climb0' | 'climb1'
  | 'jump'
  | 'carry0' | 'carry1' | 'carry2' | 'carry3'

export const THIEF = {
  size: { w: 12, h: 16 },
  legend: THIEF_LEGEND,
  recolour: THIEF_RECOLOUR,
  anims: {
    idle: ['idle'],
    walk: ['walk0', 'walk1', 'walk2', 'walk3'],
    climb: ['climb0', 'climb1'],
    jump: ['jump'],
    carry: ['carry0', 'carry1', 'carry2', 'carry3']
  },
  frames: {
    idle: [
      '...ohmmso...',
      '.oohmmssdoo.',
      '.ohmosssmso.',
      'ohmosssmsdso',
      'ohmosssdsdso',
      'ohodddaadaho',
      '.oohssssdso.',
      '..ommsmsdo..',
      '..ommsdsdo..',
      '..omsdsdso..',
      '..omsoodso..',
      '..ohso.odso.',
      '..odso.odso.',
      '..oddo.oddo.',
      '..oddo.odmdo',
      '..oooo.ooooo'
    ],
    walk0: [
      '...ohmmso...',
      '..ohmmssdo..',
      '.ohmosssmdo.',
      'ohmosssmsdso',
      'ohmosssdsdso',
      'ohoddaaddhso',
      '.oohsssdsdo.',
      '..omsssdso..',
      '..omsdsdso..',
      '.ohso..odso.',
      '.odso..oddo.',
      'oddo....oddo',
      'oddo....omdo',
      'oooo....oddd',
      '........oooo',
      '.ooo....oooo'
    ],
    walk1: [
      '...ohmmso...',
      '.oohmmssdoo.',
      '.ohmosssmso.',
      '.ohmosmsdso.',
      '.ohmosdsdso.',
      '.ohoddaadoo.',
      '..ohsssdsdo.',
      '..ommsdsdo..',
      '..omsdsdso..',
      '...ohsoodso.',
      '...odsoodso.',
      '...odso.oddo',
      '...oddo.oddo',
      '...oddo.oooo',
      '...omdo.....',
      '...oooo.....'
    ],
    walk2: [
      '...ohmmso...',
      '..ohmmssdo..',
      '.ohmssssmho.',
      'odmosssmsdho',
      'odmosssdsdho',
      '.ooddaaddaho',
      '..ohssssdso.',
      '..omsssdso..',
      '..omsdsdso..',
      '..ohso.odso.',
      '.odso...oddo',
      '.oddo...omdo',
      '.omdo...oddo',
      '.oddd...oooo',
      '.oooo.......',
      '.oooo.......'
    ],
    walk3: [
      '...ohmmso...',
      '.oohmmssdoo.',
      '.ohmosssmso.',
      '.ohmosmsdso.',
      '.ohmosdsdso.',
      '.ohoddaadoo.',
      '..ohsssdsdo.',
      '..ommsdsdo..',
      '..omsdsdso..',
      '..ohsoodso..',
      '..odsooddo..',
      '..oddo.oddo.',
      '..oddo.oooo.',
      '..oddo......',
      '..omdo......',
      '..oooo......'
    ],
    climb0: [
      'ohoohmmso...',
      'ohoommsdoo..',
      'ommmsssdso..',
      '.omssssdsho.',
      '..omsssdsho.',
      '..oddddddoo.',
      '..ohssssdso.',
      '..omsssddso.',
      '..omsdsddso.',
      '.ohso..odso.',
      '.odso..odso.',
      '.oddo..odso.',
      '.oooo..oddo.',
      '.......oddo.',
      '.......oddo.',
      '.......oooo.'
    ],
    climb1: [
      '...ohmmsooho',
      '..oohmsmooho',
      '..ohmsssdmmo',
      '.ohmsssdssmo',
      '.ohmsssdsoo.',
      '.oodddddddo.',
      '..ohssssdso.',
      '..omsssddso.',
      '..omsdsddso.',
      '..ohso..odso',
      '..omso..odso',
      '..omso..oddo',
      '..oddo..oooo',
      '..oddo......',
      '..oddo......',
      '..oooo......'
    ],
    jump: [
      '...ohmmso...',
      '..ohmmssdo..',
      '.ohmssssmhho',
      'ohmosssmsdho',
      'ohmddddaadoo',
      'ooohsssdso..',
      '...ommsmdo..',
      '...omsdsdso.',
      '..ohso.odmdo',
      '.odso..odddo',
      'oddo....oooo',
      'oddo........',
      'oddo........',
      'omdo........',
      'oddo........',
      'oooo........'
    ],
    carry0: [
      '...ohmmso...',
      '..ohmmssdo..',
      '.ohmosoywyyo',
      'ohmosoyrRrko',
      'odmosoyRwRko',
      'ohoddaykkkgo',
      '.oohssoohooo',
      '..omsssdso..',
      '..omsdsdso..',
      '.omso..odso.',
      '.odso..oddo.',
      'oddo....oddo',
      'oddo....omdo',
      'oooo....oddd',
      '........oooo',
      '.ooo....oooo'
    ],
    carry1: [
      '...ohmmso...',
      '.oohmmssdoo.',
      '.ohmooywyyoo',
      '.ohmoyrRrko.',
      '.odmoyRwRko.',
      '.ohodykkkgo.',
      '..ohssoohooo',
      '..ommsdsdo..',
      '..omsdsdso..',
      '...omsoodso.',
      '...odsoodso.',
      '...odso.oddo',
      '...oddo.oddo',
      '...oddo.oooo',
      '...omdo.....',
      '...oooo.....'
    ],
    carry2: [
      '...ohmmso...',
      '..ohmmssdo..',
      '.ohmsoywyyo.',
      'odmosyrRrkoh',
      'odmosyRwRkoh',
      '.ooddykkkgoo',
      '..ohssoohooo',
      '..omsssdso..',
      '..omsdsdso..',
      '..omso.odso.',
      '.odso...oddo',
      '.oddo...omdo',
      '.omdo...oddo',
      '.oddd...oooo',
      '.oooo.......',
      '.oooo.......'
    ],
    carry3: [
      '...ohmmso...',
      '.oohmmssdoo.',
      '.ohmooywyyoo',
      '.ohmoyrRrko.',
      '.odmoyRwRko.',
      '.ohodykkkgo.',
      '..ohssoohooo',
      '..ommsdsdo..',
      '..omsdsdso..',
      '..omsoodso..',
      '..odsooddo..',
      '..oddo.oddo.',
      '..oddo.oooo.',
      '..oddo......',
      '..omdo......',
      '..oooo......'
    ]
  }
} as const satisfies SpriteSet<ThiefFrame> & {
  readonly recolour: typeof THIEF_RECOLOUR
  readonly anims: Readonly<Record<'idle' | 'walk' | 'climb' | 'jump' | 'carry', readonly ThiefFrame[]>>
}

// 2. Thief beanie (16x5, sits on top of the 16x20 live face)
export const BEANIE_LEGEND: Legend = {
  o: 'night0',
  d: 'night1',
  s: 'guard0',
  m: 'night3',
  h: 'guard1',
  a: 'night4'
}

export const BEANIE = {
  size: { w: 16, h: 5 },
  legend: BEANIE_LEGEND,
  frames: {
    default: [
      '...oooooooooo...',
      '.oohhhmmmmssdo..',
      'ohhmmmmssssdddo.',
      'ohahmsmsdsdsdsdo',
      '.oooooooooooooo.'
    ]
  }
} as const satisfies SpriteSet<'default'>

// 3. Guard (14x40, faces right, feet on row 39, lantern position exported per frame)
export const GUARD_LEGEND: Legend = {
  o: 'night0', // outline & boot shadow
  k: 'night1', // uniform deep shadow
  n: 'night3', // cap & coat midtone
  u: 'guard0', // navy uniform base
  v: 'guard1', // uniform highlight
  m: 'moon0',  // top-left cap shine
  f: 'skin',   // face skin
  e: 'wood2',  // warm facial shadow
  w: 'wood0',  // belt, mustache, boot dark
  c: 'marble3',// crisp shirt collar
  g: 'gold0',  // lantern dark brass
  b: 'gold1',  // brass mid
  y: 'gold2',  // brass highlight & buttons
  l: 'gold3',  // lantern warm outer glow
  L: 'beam'    // lantern bright core
}

export type GuardFrame = 'stand' | 'turn' | 'watch' | 'walk0' | 'walk1'

export const GUARD = {
  size: { w: 14, h: 40 },
  legend: GUARD_LEGEND,
  anims: {
    stand: ['stand'],
    turn: ['turn'],
    watch: ['watch'],
    walk: ['walk0', 'walk1']
  },
  lantern: {
    stand: { x: 9, y: 23 },
    turn: { x: 10, y: 19 },
    watch: { x: 12, y: 17 },
    walk0: { x: 10, y: 23 },
    walk1: { x: 10, y: 24 }
  },
  frames: {
    stand: [
      '...oooooooo...',
      '..ommvvuuuko..',
      '..ovvuuukkko..',
      '..ouuyyuukko..',
      '..oooooooooo..',
      '.ovvuuuuooooo.',
      '.ooooooooooooo',
      '..owwffffffo..',
      '..owwffoffffo.',
      '..owwffoffffo.',
      '..oeefffffffoo',
      '..oeeffwwwwfo.',
      '...oeefwwwfo..',
      '...oeeffffo...',
      '....oooooo....',
      '..oovcccvuoo..',
      '.ovvvuccuuuko.',
      '.ovvuuyuuuuko.',
      '.ovvuuuuuuuko.',
      '.ovvuuyuuuuko.',
      '.ovvuuuuuvvbo.',
      '.ouukooovffyo.',
      '.ouuko.oggbgo.',
      '.ouuko.olLlbo.',
      '.ovfyo.olLlbo.',
      '.owwwo.ogbbgo.',
      '..oowwwooooo..',
      '..ouuuukuko...',
      '..ouuukkuko...',
      '..ouuukouko...',
      '..ovuuo.ouko..',
      '..ouuuo.ouko..',
      '..ouuko.ouko..',
      '..ouuko.ouko..',
      '..okkko.okko..',
      '..okkko.okko..',
      '..owwwo.owwo..',
      '..owwwo.owwwo.',
      '..oooo..ooooo.',
      '..oooo..ooooo.'
    ],
    turn: [
      '...oooooooo...',
      '..ommvvuuuko..',
      '..ovvuuukkko..',
      '..ouuyyuukko..',
      '..oooooooooo..',
      '..ovvuuooooooo',
      '..oooooooooooo',
      '..owwfffffo...',
      '..owwfoffoffo.',
      '..owwfoffoffo.',
      '..oeefffffffoo',
      '...oeeffwwwfo.',
      '...oeeffwwfo..',
      '....oeefffo...',
      '....oooooo....',
      '..oovcccvuoo..',
      '.ovvvccuuuuko.',
      '.ovvuuyuuovbo.',
      '.ovvuuuuyoggbo',
      '.ovvuuuuolLlbo',
      '.ovvuuuuolLlbo',
      '.ouukooovgbbgo',
      '.ouukooovoooo.',
      '.ouuko.oowwo..',
      '.ovfyoowwwwwo.',
      '.owwwoouuuuko.',
      '..oowwouuuuko.',
      '..ouuuouuukko.',
      '..ouuukouukko.',
      '..ouuukouukko.',
      '..ovuuo.ouuko.',
      '..ouuuo.ouuko.',
      '..ouuko.ouuko.',
      '..ouuko.ouuko.',
      '..okkko.okkko.',
      '..okkko.okkko.',
      '..owwwo.owwwo.',
      '..owwwo.owwwwo',
      '..oooo..oooooo',
      '..oooo..oooooo'
    ],
    watch: [
      '...oooooooo...',
      '..ommvvuuuko..',
      '..ovvuuukkko..',
      '..ouuyyuukko..',
      '..oooooooooo..',
      '.ovvuuuuooooo.',
      '.ooooooooooooo',
      '..owwffffffo..',
      '..owwffoffffo.',
      '..owwffoffffo.',
      '..oeefffffffoo',
      '..oeeffwwwwfo.',
      '...oeefwwwfo..',
      '...oeeffffo...',
      '....oooooo....',
      '..oovcccvuoo..',
      '.ovvvuccuuugbo',
      '.ovvuuyuuuvlLo',
      '.ovvuuuuuvvlLo',
      '.ovvuuyuuufbgo',
      '.ovvuuuuuvvooo',
      '.ouukoovvko...',
      '.ouuko.ouko...',
      '.ovfyo.ouko...',
      '.owwwoowwwo...',
      '..oowwwoooo...',
      '..ouuuukuko...',
      '..ouuukkuko...',
      '..ouuukouko...',
      '..ovuuo.ouko..',
      '..ouuuo.ouko..',
      '..ouuko.ouko..',
      '..ouuko.ouko..',
      '..ouuko.ouko..',
      '..okkko.okko..',
      '..okkko.okko..',
      '..owwwo.owwo..',
      '..owwwo.owwwo.',
      '..oooo..ooooo.',
      '..oooo..ooooo.'
    ],
    walk0: [
      '...oooooooo...',
      '..ommvvuuuko..',
      '..ovvuuukkko..',
      '..ouuyyuukko..',
      '..oooooooooo..',
      '.ovvuuuuooooo.',
      '.ooooooooooooo',
      '..owwffffffo..',
      '..owwffoffffo.',
      '..owwffoffffo.',
      '..oeefffffffoo',
      '..oeeffwwwwfo.',
      '...oeefwwwfo..',
      '...oeeffffo...',
      '....oooooo....',
      '..oovcccvuoo..',
      '.ovvvuccuuuko.',
      '.ovvuuyuuuuko.',
      '.ovvuuuuuuuko.',
      '.ovvuuyuuuuko.',
      '.ovvuuuuuvvbo.',
      '.ouukoovffbyo.',
      '.ouuko.ogggbgo',
      '.ouuko.oolLlbo',
      '.ovfyo..olLlbo',
      '.owwwo..ogbbgo',
      '..oowwwoooooo.',
      '..ouuuukuko...',
      '..ouuukkuko...',
      '.ovuuo.ouko...',
      '.ouuko..ouko..',
      'ouuko...ouuko.',
      'ouuko....ouko.',
      'okko.....okko.',
      'okko.....okko.',
      'owwo.....owwo.',
      'owwwo....owwwo',
      'ooooo....ooooo',
      'ooooo....ooooo',
      'ooooo....ooooo'
    ],
    walk1: [
      '...oooooooo...',
      '..ommvvuuuko..',
      '..ovvuuukkko..',
      '..ouuyyuukko..',
      '..oooooooooo..',
      '.ovvuuuuooooo.',
      '.ooooooooooooo',
      '..owwffffffo..',
      '..owwffoffffo.',
      '..owwffoffffo.',
      '..oeefffffffoo',
      '..oeeffwwwwfo.',
      '...oeefwwwfo..',
      '...oeeffffo...',
      '....oooooo....',
      '..oovcccvuoo..',
      '.ovvvuccuuuko.',
      '.ovvuuyuuuuko.',
      '.ovvuuuuuuuko.',
      '.ovvuuyuuuuko.',
      '.ovvuuuuuuuko.',
      '.ouukooovvbyo.',
      '.ouuko.ooggbgo',
      '.ovfyo..olLlbo',
      '.owwwo..olLlbo',
      '..oowwwoogbbgo',
      '..ouuuukooooo.',
      '..ouuukkuko...',
      '..ouuukouko...',
      '..ovuuo.ouko..',
      '..ouuuo.ouko..',
      '..ouuko.ouko..',
      '..ouuko.ouko..',
      '..okkko.okko..',
      '..owwwo.okkko.',
      '..owwwo.owwwo.',
      '..oooo..owwwo.',
      '........ooooo.',
      '........ooooo.',
      '........ooooo.'
    ]
  }
} as const satisfies SpriteSet<GuardFrame> & {
  readonly lantern: Readonly<Record<GuardFrame, Point>>
  readonly anims: Readonly<Record<'stand' | 'turn' | 'watch' | 'walk', readonly GuardFrame[]>>
}

// 4. Marble exhibit plinth (28x14, front brass plaque slot at (10, 4) for 7x7 icons)
export const PLINTH_LEGEND: Legend = {
  o: 'night0',
  a: 'marble0',
  b: 'marble1',
  c: 'marble2',
  d: 'marble3',
  e: 'marble4',
  g: 'gold0',
  k: 'gold1',
  y: 'gold2'
}

export const PLINTH = {
  size: { w: 28, h: 14 },
  legend: PLINTH_LEGEND,
  plaqueSlot: { x: 10, y: 4 } as Point,
  frames: {
    default: [
      '.oooooooooooooooooooooooooo.',
      'oeeeeeedddddccccccbbbbbbbbao',
      'odddddccccccbbbbbbbaaaaaaaao',
      '.ooaaabbyyyyyyyyyykgbaaaaao.',
      '.odcbcaoyooooooooookobbaabo.',
      '.oddccboooooooooooogocbaabo.',
      '.odccbaoyooooooooookobbaabo.',
      '.occbbboyoooooooooogocbaabo.',
      '.ocbbaaoooooooooooogobaaabo.',
      '.obbbaaoooooooooooogobaaabo.',
      '.obaaaboyoooooooooogobaaabo.',
      '.oaaaabgkkkkkkkkkkkgoaaaabo.',
      'oddddccccbbbbaaaaabbbbbaaaao',
      'oooooooooooooooooooooooooooo'
    ]
  }
} as const satisfies SpriteSet<'default'> & { readonly plaqueSlot: Point }

// 5. Plaque face icons (7x7 each, gold on dark night0 for instant readability at 3x)
export const PLAQUE_ICON_LEGEND: Legend = {
  o: 'night0',
  g: 'gold1',
  y: 'gold2',
  w: 'gold3'
}

export type PlaqueFace = 'happy' | 'surprise' | 'neutral'

export const PLAQUE_FACES = {
  size: { w: 7, h: 7 },
  legend: PLAQUE_ICON_LEGEND,
  frames: {
    happy: [
      'ooooooo',
      'owooowo',
      'oyoooyo',
      'ooooooo',
      'oyoooyo',
      'ooywyoo',
      'ooooooo'
    ],
    surprise: [
      'ooooooo',
      'owooowo',
      'ooooooo',
      'ooywyoo',
      'ooyoyoo',
      'ooyyyoo',
      'ooooooo'
    ],
    neutral: [
      'ooooooo',
      'ooooooo',
      'oyoooyo',
      'ooooooo',
      'oyyyyyo',
      'ooooooo',
      'ooooooo'
    ]
  }
} as const satisfies SpriteSet<PlaqueFace>

// 6. Portrait frame (26x40, ornate gold frame with empty dark canvas + bottom plaque slot)
export const PORTRAIT_FRAME_LEGEND: Legend = {
  o: 'night0',
  c: 'night1',
  v: 'wood0',
  g: 'gold0',
  k: 'gold1',
  y: 'gold2',
  w: 'gold3'
}

export const PORTRAIT_FRAME = {
  size: { w: 26, h: 40 },
  legend: PORTRAIT_FRAME_LEGEND,
  plaqueSlot: { x: 9, y: 31 } as Point,
  frames: {
    default: [
      '..oooooooooooooooooooooo..',
      '.owwyyyyyyyyyyyyyykkkkkko.',
      'owwykkgggggggggggggggkkgyo',
      'oywkoyvvvvvvvvvvvvvvvokgyo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oywkovccccccccccccccccyggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oywkovccccccccccccccccyggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgovcccccccccccccccckggo',
      'oykgooooooooooooooooooyggo',
      'oyykkkkkkkkkkkkkkkkkkkkggo',
      'oykggooyyyyyyyyyykkogggggo',
      '.ogggkoyooooooooookoggkko.',
      '..ooogoyooooooooookogooo..',
      '.....ooyooooooooookoo.....',
      '......oyooooooooooko......',
      '......oyooooooooooko......',
      '......oyooooooooooko......',
      '......oyooooooooooko......',
      '......ogkkkkkkkkkkko......',
      '......oooooooooooooo......'
    ]
  }
} as const satisfies SpriteSet<'default'> & { readonly plaqueSlot: Point }

// 7. The golden painting (32x26, the goal — brightest asset in the game)
export const GOLDEN_PAINTING_LEGEND: Legend = {
  o: 'night0',
  g: 'gold0',
  k: 'gold1',
  y: 'gold2',
  w: 'gold3',
  B: 'beam',
  d: 'red0',
  r: 'red1',
  R: 'red2'
}

export const GOLDEN_PAINTING = {
  size: { w: 32, h: 26 },
  legend: GOLDEN_PAINTING_LEGEND,
  frames: {
    default: [
      '..ooooooooooooywwooooooooooooo..',
      '.oBwwyyyyyyyyyBwwyyyyyykkkkkkko.',
      'oBwykkggggggggwwwwggggggggkggyyo',
      'oBwkoyyyyyyyyyywwyyyyyyyyyokggyo',
      'owwkoyywwwwBBwwwwBByyyyyykokggyo',
      'owkgooywwBBBBBwwBBBBwyyywkokggyo',
      'oykgooywBBwBBBBBBBwwBwywwkokggyo',
      'oykgooyBBwwBBBBBBBBwBBywkkokggyo',
      'oykgooyBwwBBBwwwBBBwwByykkokggyo',
      'oBkgooywwBBBBwwwBBBBwywBkkokggyo',
      'oykgooywBwBBBBBBBBwBBywRkkokggyo',
      'oykgooyywwBBBBBBBBwwyRRrkkokggyo',
      'oykgooyyywwBBBBBBwwRRRrrkkokggyo',
      'oykgooyyRRRRwwBBwRRRRRrrdkokggyo',
      'oykgooyRRRRRRwwRRRRRrrdddkokggyo',
      'oykgooyRRRwwRRRrrrrrdddddkokggyo',
      'oykgooyRRwwwRRrrrrdddddddkokggyo',
      'oywkooyRRrwwRrrrrddddddrrkokggyo',
      'oykgooyRrrryyyydddddrrrrdkokggyo',
      'oykgooyrrrrrdyywddddrrrddkokggyo',
      'oykgooyrrdddddywyydrrrdddkokggyo',
      'oykgooyrdddddddddddddddddkokggyo',
      'oykkoooooooooooooooooooooookggyo',
      'oyykkkkkkkkkkkkkkkkkkkkkkkggggyo',
      '.oggggggggggggggggggggggggggggo.',
      '..oooooooooooooooooooooooooooo..'
    ]
  }
} as const satisfies SpriteSet<'default'>

// 8. Checkpoint lantern on post (8x26, grounded on row 25)
export const CHECKPOINT_LEGEND: Legend = {
  o: 'night0',
  a: 'night1',
  b: 'night3',
  c: 'night4',
  d: 'night5',
  m: 'moon0',
  M: 'moon1',
  w: 'wood0',
  u: 'wood1',
  v: 'wood2',
  g: 'gold0',
  k: 'gold1',
  y: 'gold2',
  l: 'gold3',
  L: 'beam'
}

export type CheckpointFrame = 'off0' | 'off1' | 'on0' | 'on1'

export const CHECKPOINT = {
  size: { w: 8, h: 26 },
  legend: CHECKPOINT_LEGEND,
  anims: {
    off: ['off0', 'off1'],
    on: ['on0', 'on1']
  },
  light: { x: 4, y: 7 } as Point,
  frames: {
    off0: [
      '...oo...',
      '..occo..',
      '.ocddbo.',
      'ocddddbo',
      '.oMdcdo.',
      '.oMdcbo.',
      '.omddbo.',
      '.odccbo.',
      '.occbao.',
      '.obbbbo.',
      '..obbo..',
      '..oggo..',
      '..ovuo..',
      '..ovuo..',
      '..ovuo..',
      '..ovwo..',
      '..oyko..',
      '..ovuo..',
      '..ovuo..',
      '..ovwo..',
      '..ovwo..',
      '..ouwo..',
      '..ouwo..',
      '.ovuuwo.',
      '.ouwwwo.',
      '.oooooo.'
    ],
    off1: [
      '...oo...',
      '..occo..',
      '.ocddbo.',
      'ocddddbo',
      '.oMdcdo.',
      '.oMddbo.',
      '.omMcbo.',
      '.odccbo.',
      '.occbao.',
      '.obbbbo.',
      '..obbo..',
      '..oggo..',
      '..ovuo..',
      '..ovuo..',
      '..ovuo..',
      '..ovwo..',
      '..oyko..',
      '..ovuo..',
      '..ovuo..',
      '..ovwo..',
      '..ovwo..',
      '..ouwo..',
      '..ouwo..',
      '.ovuuwo.',
      '.ouwwwo.',
      '.oooooo.'
    ],
    on0: [
      '...oo...',
      '..oyko..',
      '.ocddbo.',
      'oyllllko',
      '.oyLLyo.',
      '.olLLlo.',
      '.olLLyo.',
      '.olLLlo.',
      '.oyllko.',
      '.okyggo.',
      '..okgo..',
      '..oyko..',
      '..ovuo..',
      '..ovuo..',
      '..ovuo..',
      '..ovwo..',
      '..oyko..',
      '..ovuo..',
      '..ovuo..',
      '..ovwo..',
      '..ovwo..',
      '..ouwo..',
      '..ouwo..',
      '.ovuuwo.',
      '.ouwwwo.',
      '.oooooo.'
    ],
    on1: [
      '...oo...',
      '..olyo..',
      '.oyllbo.',
      'olLlllyo',
      '.olLLlo.',
      '.olLLyo.',
      '.oyLLlo.',
      '.oyllko.',
      '.oykkgo.',
      '.oggkgo.',
      '..okgo..',
      '..oyko..',
      '..ovuo..',
      '..ovuo..',
      '..ovuo..',
      '..ovwo..',
      '..oyko..',
      '..ovuo..',
      '..ovuo..',
      '..ovwo..',
      '..ovwo..',
      '..ouwo..',
      '..ouwo..',
      '.ovuuwo.',
      '.ouwwwo.',
      '.oooooo.'
    ]
  }
} as const satisfies SpriteSet<CheckpointFrame> & {
  readonly light: Point
  readonly anims: Readonly<Record<'off' | 'on', readonly CheckpointFrame[]>>
}

// 9. Velvet rope post (4x14) & sagging rope segment (16x8)
export const ROPE_POST_LEGEND: Legend = {
  o: 'night0',
  g: 'gold0',
  k: 'gold1',
  y: 'gold2',
  w: 'gold3'
}

export const ROPE_POST = {
  size: { w: 4, h: 14 },
  legend: ROPE_POST_LEGEND,
  frames: {
    default: [
      '.oo.',
      'owyo',
      'oyko',
      '.gk.',
      '.yk.',
      '.yk.',
      '.yk.',
      '.yk.',
      '.yk.',
      '.yk.',
      '.yk.',
      '.gk.',
      'oyko',
      'oooo'
    ]
  }
} as const satisfies SpriteSet<'default'>

export const ROPE_SEGMENT_LEGEND: Legend = {
  o: 'night0',
  g: 'gold0',
  y: 'gold2',
  d: 'red0',
  r: 'red1',
  R: 'red2'
}

export const ROPE_SEGMENT = {
  size: { w: 16, h: 8 },
  legend: ROPE_SEGMENT_LEGEND,
  frames: {
    default: [
      'o..............o',
      'yoo..........ooy',
      'gRro........orRg',
      '.odRro....orRdo.',
      '..oodRroorRdoo..',
      '...ooodRRdooo...',
      '.....oooddoo....',
      '.......oooo.....'
    ]
  }
} as const satisfies SpriteSet<'default'>

// 10. Display case (32x24, sturdy jumpable platform grounded on row 23)
export const DISPLAY_CASE_LEGEND: Legend = {
  o: 'night0',
  c: 'night1',
  v: 'night2',
  m: 'moon0',
  M: 'moon1',
  w: 'wood0',
  u: 'wood1',
  U: 'wood2',
  g: 'gold0',
  k: 'gold1',
  y: 'gold2',
  Y: 'gold3',
  d: 'red0',
  r: 'red1',
  R: 'red2'
}

export const DISPLAY_CASE = {
  size: { w: 32, h: 24 },
  legend: DISPLAY_CASE_LEGEND,
  frames: {
    default: [
      'oooooooooooooooooooooooooooooooo',
      'oYYYyyyyyyyyyykkkkkkkkkkkkkggkko',
      'oykocccMmccccccccccccccccMmcoogo',
      'oykoccMmccccccccccccccccMmccoogo',
      'oykocMmccccccccccccccccMmcccoogo',
      'oykocmccccccccccYccYccMmccccoogo',
      'oykoccccccccccccYkyYccccccccoogo',
      'oykocccccMmcccccyYYyccccccccooko',
      'oykoccccMmcccccckyykccccccccooko',
      'oykocccMmccccccdRRRrdcccccccoogo',
      'oykoccMmcccccccddrrddcccccccoogo',
      'oykoccccccccccccccccccccccccooko',
      'oooooooooooooooooooooooooooooooo',
      'oUUUUUUUUUUUUUUUUUuuuuuuuuuuuwuo',
      'owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo',
      'oUuoowwwwwwwwwwooowwwwwwwwwooUwo',
      'oUuoUuuuuuuuuuwoykouuuuuuuwoowwo',
      'oUuoUuuuUUuuuuwoygouuuuUUuwooUwo',
      'oUuoUuuuuuuuuuwoooouuuuuuuwoowwo',
      'oUuoUuuuuuwwwuwoUUouuuuwwwwooUwo',
      'oUuoowwwwwwwwwwoooowwwwwwwwooUwo',
      'oUuuuuuuuuuuuuuuuuuuuuuuuuuuuUwo',
      'owUUUUUUUUuuuuuuuuuuuuuuuwwwwwwo',
      'oooooooooooooooooooooooooooooooo'
    ]
  }
} as const satisfies SpriteSet<'default'>

// Steel: great helm with visor slit, pauldrons, breastplate, gold belt, gauntlets, greaves.
const ARMOUR_LEGEND: Legend = { o: 'night0', k: 'night2', n: 'guard1', m: 'marble1', s: 'marble2', h: 'marble4', g: 'gold2' }
const COFFIN_LEGEND: Legend = { ...PLINTH_LEGEND, l: 'gold3', m: 'guard1', r: 'red1' }

export const SPECIAL_EXHIBITS = {
  mummy: {
    size: { w: 16, h: 23 },
    legend: COFFIN_LEGEND,
    frames: { default: [
      '......oooo......',
      '.....oymmko.....',
      '....oyyymmyo....',
      '....omyllyko....',
      '....oyolyoko....',
      '....omyllyko....',
      '...oymgyygmyo...',
      '..oymyymymymko..',
      '..omyrryyrrmko..',
      '..oyyyymmyyyko..',
      '..omyklyylkymo..',
      '..oymgyllgymko..',
      '..oykmyymkygko..',
      '..oymkrkrkmyko..',
      '...oymkykmyko...',
      '...oymklkmyko...',
      '...oymgygmyko...',
      '...oymklkmyko...',
      '...oymkykmyko...',
      '....omgrgmyo....',
      '....oykymkyo....',
      '.....oyykko.....',
      '......oooo......'
    ] }
  },
  armour: {
    size: { w: 16, h: 23 }, legend: ARMOUR_LEGEND,
    frames: { default: [
      '.....oooooo.....',
      '....onmsmmno....',
      '....onmhsmno....',
      '....oooooooo....',
      '....onmsmmno....',
      '....oknmmnko....',
      '..oooookkooooo..',
      '.onmsmokkommmno.',
      '.omshhonnossmmo.',
      '.oknmoshsmomnko.',
      '.oknmosmmmomnko.',
      '.onkoosmmmookno.',
      '.omnoknmmnkonmo.',
      '.osmooggggoommo.',
      '.ohmoonmmnoomso.',
      '..oooknmmnkooo..',
      '...oknmoomnko...',
      '...onmsoommno...',
      '...okhsoomsko...',
      '...onmoooomno...',
      '...onmo..omno...',
      '..oonmo..omnoo..',
      '..ooooo..ooooo..'
    ] }
  }
} as const satisfies Record<'mummy' | 'armour', SpriteSet>

export const SPRITES = {
  thief: THIEF,
  carriedPainting: {
    size: { w: 10, h: 8 },
    legend: { o: 'gold0', g: 'gold2', y: 'gold3', w: 'red0', u: 'moon0', s: 'marble3' },
    frames: { default: [
      '.yggggggy.', 'ygwwwwwwgy', 'ggwsswwwgg', 'gguwsuwugg',
      'gguuuswugg', 'ggwwuuuwgg', 'ogwwwwwwgo', '.oggggggo.'
    ] }
  } as SpriteSet,
  beanie: BEANIE,
  guard: GUARD,
  plinth: PLINTH,
  ...SPECIAL_EXHIBITS,
  plaqueFaces: PLAQUE_FACES,
  portraitFrame: PORTRAIT_FRAME,
  goldenPainting: GOLDEN_PAINTING,
  emptyPainting: {
    ...GOLDEN_PAINTING,
    frames: {
      default: GOLDEN_PAINTING.frames.default.map((row, y) =>
        y >= 4 && y <= 21 ? row.slice(0, 6) + '.'.repeat(20) + row.slice(26) : row)
    }
  },
  checkpoint: CHECKPOINT,
  ropePost: ROPE_POST,
  ropeSegment: ROPE_SEGMENT,
  displayCase: DISPLAY_CASE,
  ...EGYPT_SPRITES
} as const
