import { expect, test } from 'vitest'
import { randomThiefName, THIEF_NAMES } from './thief-name'

test('thief name suggestions are unique and fit in the editable name field', () => {
  expect(THIEF_NAMES).toHaveLength(12)
  expect(new Set(THIEF_NAMES).size).toBe(THIEF_NAMES.length)
  for (const name of THIEF_NAMES) expect(name).toMatch(/^[A-Za-z ]{1,12}$/)
})

test('each random bucket selects its corresponding name', () => {
  THIEF_NAMES.forEach((name, i) => {
    expect(randomThiefName(() => (i + 0.5) / THIEF_NAMES.length)).toBe(name)
  })
  expect(randomThiefName(() => 0)).toBe(THIEF_NAMES[0])
  expect(randomThiefName(() => 1 - Number.EPSILON)).toBe(THIEF_NAMES.at(-1))
})
