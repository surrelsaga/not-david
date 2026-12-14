import type { SpriteSet } from './sprites'

export const ICONS = {
  size: { w: 9, h: 9 },
  legend: { o: 'night0', w: 'marble4', r: 'red2', b: 'moon1', g: 'gold3' },
  frames: {
    eye: [
      '.........', '.........', '..ooooo..', '.owwwwwo.',
      'owwoowwwo', '.owwwwwo.', '..ooooo..', '.........', '.........'
    ],
    closedEye: [
      '.........', '.........', '.........', 'wr.....rw',
      '.wr...rw.', '..wwwww..', '..r.r.r..', '.........', '.........'
    ],
    noBlink: [
      '.......rr', '......rr.', '..ooorr..', '.owwrrwo.',
      'owwrrwwwo', '.orrwwwo.', '.rroooo..', 'rr.......', '.........'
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
    ]
  }
} as const satisfies SpriteSet

export type Icon = keyof typeof ICONS.frames
