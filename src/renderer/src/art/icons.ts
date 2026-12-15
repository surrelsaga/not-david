import type { SpriteSet } from './sprites'

export const ICONS = {
  size: { w: 9, h: 9 },
  legend: { o: 'night0', w: 'marble4', r: 'red2', d: 'red1', b: 'moon1', g: 'gold3', k: 'gold1' },
  frames: {
    gear: [
      '...ggg...', '.g.gkg.g.', '.ggkkkgg.', 'ggk..kggg',
      'gkk...kkg', 'ggk..kggg', '.ggkkkgg.', '.g.gkg.g.', '...ggg...'
    ],
    eye: [
      '.........', '.........', '..ooooo..', '.owwwwwo.',
      'owwoowwwo', '.owwwwwo.', '..ooooo..', '.........', '.........'
    ],
    ear: [
      '...oooo..', '..oggggo.', '.ogkkggwo', '.ogkokgwo',
      '.ogokgwo.', '..okgwwo.', '...ogwo..', '...ogwo..', '....oo...'
    ],
    face: [
      '..ggggg..', '.gooooog.', 'gooooooog', 'gowooowog',
      'gooooooog', 'gowooowog', 'goowwwoog', '.gooooog.', '..ggggg..'
    ],
    closedEye: [
      '.........', '.........', '.........', 'wr.....rw',
      '.wr...rw.', '..wwwww..', '..r.r.r..', '.........', '.........'
    ],
    shutEyes: [
      '.........', '.........', '.........', 'g..g.g..g',
      '.gg...gg.', '.g.g.g.g.', '.........', '.........', '.........'
    ],
    blinkCross: [
      '.........', '.r.....r.', '..r...r..', 'w..r.r..w',
      '.w..r..w.', '..wrwrw..', '..r...r..', '.r.....r.', '.........'
    ],
    suspicion: [
      '.........', '...ggg...', '..g...g..', '.....g...',
      '....g....', '....g....', '.........', '....g....', '.........'
    ],
    speech: [
      '.........', '.ooooooo.', 'owwwwwwwo', 'owowowowo',
      'owwwwwwwo', '.oowoooo.', '..owo....', '..oo.....', '.........'
    ],
    head: [
      '.........', '..b...b..', '.bb...bb.', 'bbbbbbbbb',
      '.bb...bb.', '..b...b..', '.........', '.........', '.........'
    ],
    wrongFace: [
      '..ggggg..', '.goooog..', 'gowowog.r', 'gooooogr.',
      'gowwror..', 'goooorro.', '.gggr.gr.', '...r...r.', '.........'
    ],
    tear: [
      '....o....', '...obo...', '...obo...', '..obwbo..',
      '.obbwbbo.', '.obbbbbo.', '.obbbbbo.', '..ooooo..', '.........'
    ],
    bang: [
      '...ogo...', '...ogo...', '...ogo...', '...ogo...',
      '...ogo...', '...ooo...', '...ogo...', '...ooo...', '.........'
    ],
    helmet: [ // armour sign: a knight's helm, visor down
      '..ooooo..', '.owwwwwo.', 'owwwwwwwo', 'ooooooooo',
      'owwowowwo', 'owwwwwwwo', '.owwbwwo.', '..ooooo..', '.........'
    ],
    heart: [
      '.........', '.oo...oo.', 'owro.ordo', 'orrdorddo',
      'orrdddddo', '.orrrddo.', '..orddo..', '...odo...', '....o....'
    ],
    speed: [
      '....oo...', '...ogo...', '..oggo...', '.ogggo...',
      'ogggggoo.', '.oooggo..', '...ogo...', '..ogo....', '..oo.....'
    ],
    invisibility: [
      '...ooo...', '..obwbo..', '.obwbbbo.', 'obwooobbo',
      'obbo.obbo', 'obbbbbwbo', 'oboobobbo', '.o..o..o.', '.........'
    ],
    devil: [
      '.r.....r.',
      '.rr...rr.',
      '..rrrrr..',
      '.rgorogr.',
      '.rrrrrrr.',
      '.rwooowr.',
      '..dwwwd..',
      '...ddd...',
      '....d....'
    ]
  }
} as const satisfies SpriteSet

export type Icon = keyof typeof ICONS.frames

export function blinkIconAt(ms: number): Icon {
  const phase = ms % 1200
  if (phase < 600) return 'eye'
  if (phase < 800) return 'closedEye'
  return 'blinkCross'
}
