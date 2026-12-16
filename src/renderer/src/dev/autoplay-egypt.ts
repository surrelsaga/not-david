import type { Level } from '../game/rules'
import type { Step } from './autoplay'

// The ladders are in shadow. Wait there for the guard on the next floor.
export function egyptRoute(level: Level): Step[] {
  const mask = level.painting!
  console.log(`[bot] seed ${level.seed}, real mask at ${mask.x},${mask.y}`)
  return [
    { go: 200 }, { wait: true }, { go: 328 }, { wait: true },
    { go: 424 }, { climb: 1, until: 416 }, { wait: true, for: { x: 344, y: 416 } },
    { go: 344 }, { wait: true }, { go: 184, jumps: [-278] }, { wait: true },
    { go: 88 }, { climb: 1, until: 608 }, { wait: true, for: { x: 264, y: 608 } },
    { go: 264 }, { wait: true }, { go: 472, jumps: [296] }, { wait: true },
    { go: 544 }, { wait: true, for: { x: 632, y: 608 } },
    { go: 632 }, { wait: true }, { go: 776, jumps: [636] },
    // Leave enough time to cross the dais and return to the mummy in one pass.
    { wait: true, minAway: 3.2 }, { go: mask.x - 10, jumps: [786] }, { go: 776 }, { wait: true },
    { go: 632, jumps: [-756] }, { wait: true },
    { go: 544 }, { wait: true, for: { x: 472, y: 608 } },
    { go: 472 }, { wait: true }, { go: 264, jumps: [-424] }, { wait: true },
    { go: 88 }, { climb: -1, until: 404 }, { wait: true, for: { x: 184, y: 416 } },
    { go: 184 }, { wait: true }, { go: 344, jumps: [190] }, { wait: true },
    { go: 424 }, { climb: -1, until: 196 }, { wait: true, for: { x: 328, y: 208 } },
    { go: 328 }, { wait: true }, { go: 200 }, { wait: true }, { go: level.exit.x }
  ]
}
