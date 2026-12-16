import type Phaser from 'phaser'
import { ICONS } from './icons'
import { DISTRACTION_ICONS, DISTRACTION_SPRITES } from './distractions'
import { SPRITES, THIEF, THIEF_RECOLOUR, spriteToRGBA, type RecolourMap, type SpriteSet } from './sprites'

export const artKey = (set: string, frame = 'default'): string => `actor-${set}-${frame}`
export const animKey = (set: string, anim: string): string => `actor-${set}:${anim}`

export type Theme = 'hall' | 'egypt'
export type ThemedArtKind =
  | 'loot'
  | 'emptyLoot'
  | 'carriedLoot'
  | 'plinth'
  | 'portraitFrame'
  | 'tallPortrait'

export const THEME_ART: Readonly<Record<Theme, Readonly<Record<ThemedArtKind, string>>>> = {
  hall: {
    loot: 'goldenPainting',
    emptyLoot: 'emptyPainting',
    carriedLoot: 'carriedPainting',
    plinth: 'plinth',
    portraitFrame: 'portraitFrame',
    tallPortrait: 'tallPortrait'
  },
  egypt: {
    loot: 'goldenMask',
    emptyLoot: 'emptyMask',
    carriedLoot: 'carriedMask',
    plinth: 'egyptPlinth',
    portraitFrame: 'egyptPortraitFrame',
    tallPortrait: 'egyptTallPortrait'
  }
}

/** Return the Phaser texture key for a themed exhibit, loot, or frame asset. */
export function themeArt(theme: Theme, kind: ThemedArtKind, frame = 'default'): string {
  return artKey(THEME_ART[theme][kind], frame)
}

function register(scene: Phaser.Scene, name: string, set: SpriteSet & {
  anims?: Readonly<Record<string, readonly string[]>>
}, recolour?: RecolourMap): void {
  for (const [frame, grid] of Object.entries(set.frames)) {
    const key = artKey(name, frame)
    if (scene.textures.exists(key)) continue
    // Pick out the outside edge of the dark suit with a single palette pixel.
    const rim = name === 'thief' ? grid.map((row) => row.replace(/^(\.*)o/, '$1v').replace(/o(\.*)$/, 'v$1')) : grid
    const legend = name === 'thief' ? { ...set.legend, v: 'night5' as const } : set.legend
    const { w, h, data } = spriteToRGBA(rim, legend, recolour)
    const texture = scene.textures.createCanvas(key, w, h)!
    const pixels = texture.context.createImageData(w, h)
    pixels.data.set(data)
    texture.context.putImageData(pixels, 0, 0)
    texture.refresh()
  }
  for (const [anim, frames] of Object.entries(set.anims ?? {})) {
    const key = animKey(name, anim)
    if (!scene.anims.exists(key)) scene.anims.create({
      key,
      frames: frames.map((frame) => ({ key: artKey(name, frame) })),
      frameRate: name === 'checkpoint' ? 5 : anim === 'climb' ? 6 : 9,
      repeat: frames.length === 1 ? 0 : -1
    })
  }
}

export function preloadActors(scene: Phaser.Scene): void {
  for (const [name, set] of Object.entries({ ...SPRITES, icon: ICONS, ...DISTRACTION_SPRITES, distractionIcon: DISTRACTION_ICONS, stoneHead })) register(scene, name, set)
  for (const [look, recolour] of Object.entries(THIEF_RECOLOUR)) register(scene, look, THIEF, recolour)
  registerTallPortrait(scene)
}

const stoneHead = {
  size: { w: 12, h: 15 },
  legend: { d: 'night5', s: 'marble1', m: 'marble2', l: 'marble3', h: 'marble4' },
  frames: { default: [
    '...dddddd...', '..dsllllld..', '.dsmllhhmmd.', '.dsmmllllmd.',
    '.dsdmsmdmmd.', '.dsmmsmmmmd.', '.dsmlsmlmmd.', '.dsmmslmmmd.',
    '.dsmmssmmmd.', '..dsmmmmsd..', '..dsdddmsd..', '...dsmmmd...',
    '...dsmmmd...', '...dsmmmd...', '..dddddddd..'
  ] }
} as const satisfies SpriteSet

// Extend the portrait canvas so it holds all 36 pixels of live face and body.
const portraitExtension = 12
export const portraitHeight = SPRITES.portraitFrame.size.h + portraitExtension
export const portraitPlaqueY = SPRITES.portraitFrame.plaqueSlot.y + portraitExtension

function registerTallPortrait(scene: Phaser.Scene): void {
  const seam = 26
  for (const [name, frame] of [
    ['tallPortrait', SPRITES.portraitFrame],
    ['egyptTallPortrait', SPRITES.egyptPortraitFrame]
  ] as const) {
    const rows = frame.frames.default
    register(scene, name, {
      size: { w: frame.size.w, h: portraitHeight },
      legend: frame.legend,
      frames: {
        default: [...rows.slice(0, seam), ...Array<string>(portraitExtension).fill(rows[seam]), ...rows.slice(seam)]
      }
    })
  }
}
