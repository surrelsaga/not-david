import { describe, expect, it } from 'vitest'
import { canAfford, DISTRACTION_PRICES, distractionDuringFreeze } from './distractions.mjs'

describe('distraction shop', () => {
  it('uses the same price at the exact balance and below it', () => {
    expect(DISTRACTION_PRICES).toMatchObject({ pigeon: 3, spider: 5, fly: 8 })
    for (const kind of ['pigeon', 'spider', 'fly', 'slime'] as const) {
      expect(canAfford(DISTRACTION_PRICES[kind] - 1, kind)).toBe(false)
      expect(canAfford(DISTRACTION_PRICES[kind], kind)).toBe(true)
    }
  })

  it('only displays effects during the designated freeze and respects the fly setting', () => {
    const spider = { kind: 'spider', from: 'The Fox', freeze: 1 } as const
    expect(distractionDuringFreeze(spider, 1, true)).toBe(spider)
    expect(distractionDuringFreeze(spider, 2, true)).toBeUndefined()
    expect(distractionDuringFreeze(spider, undefined, true)).toBeUndefined()
    expect(distractionDuringFreeze({ ...spider, kind: 'fly' }, 1, false)).toBeUndefined()
  })
})
