import { describe, expect, it } from 'vitest'
import { canAfford, DISTRACTION_PRICES, activeDistraction, priceFor } from './distractions.mjs'

describe('distraction shop', () => {
  it('uses the same price at the exact balance and below it', () => {
    expect(DISTRACTION_PRICES).toMatchObject({ pigeon: 2, spider: 3, fly: 4, slime: 3 })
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

  it('displays every effect until expiry', () => {
    for (const kind of ['pigeon', 'spider', 'fly', 'slime'] as const) {
      const effect = { kind, from: 'The Fox', expiresAt: 4000 }
      expect(activeDistraction(effect, 3999)).toBe(effect)
      expect(activeDistraction(effect, 4000)).toBeUndefined()
    }
    expect(activeDistraction(undefined, 1)).toBeUndefined()
  })
})
