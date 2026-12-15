import { describe, expect, it } from 'vitest'
import { canAfford, DISTRACTION_PRICES, activeDistraction, priceFor } from './distractions.mjs'

describe('distraction shop', () => {
  it('uses the same price at the exact balance and below it', () => {
    expect(DISTRACTION_PRICES).toMatchObject({ pigeon: 3, spider: 5, fly: 8 })
    for (const kind of ['pigeon', 'spider', 'fly', 'slime'] as const) {
      expect(canAfford(DISTRACTION_PRICES[kind] - 1, kind)).toBe(false)
      expect(canAfford(DISTRACTION_PRICES[kind], kind)).toBe(true)
    }
  })

  it('discounts a leader target by one coin', () => {
    for (const kind of ['pigeon', 'spider', 'fly', 'slime'] as const) {
      const base = priceFor(kind, false)
      expect(base).toBe(DISTRACTION_PRICES[kind])
      expect(priceFor(kind, true)).toBe(base - 1)
      expect(canAfford(base - 1, kind, true)).toBe(true)
      expect(canAfford(base - 2, kind, true)).toBe(false)
    }
  })

  it('only displays effects before expiry and respects the fly setting', () => {
    const spider = { kind: 'spider', from: 'The Fox', expiresAt: 4000 } as const
    expect(activeDistraction(spider, 3999, true)).toBe(spider)
    expect(activeDistraction(spider, 4000, true)).toBeUndefined()
    expect(activeDistraction(undefined, 1, true)).toBeUndefined()
    expect(activeDistraction({ ...spider, kind: 'fly' }, 1, false)).toBeUndefined()
  })
})
