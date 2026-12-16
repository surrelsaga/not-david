import { expect, test } from 'vitest'
import wing from '../renderer/src/maps/egyptian-wing.json'
import { inRect, levelFromTiled, type Pt } from './heist-rules.mts'

const tile = wing.tilewidth
const column = (p: Pt) => (p.x - tile / 2) / tile
const floor = (p: Pt) => p.y <= 208 ? 2 : p.y <= 416 ? 1 : 0

test('all 99,000 displayed Wing seeds work on both approaches in solo and matches', () => {
  const slots = new Set<number>()
  let maxK = 0, worstSpread = 0, longestWalk = 0, fewestCoins = Infinity
  for (let seed = 1000; seed <= 99999; seed++) {
    const solo = levelFromTiled(wing, seed, undefined, (k) => { maxK = Math.max(maxK, k) })
    const match = levelFromTiled(wing, seed, seed % 4)
    function check(rule: string, valid: boolean): void {
      if (!valid) throw new Error(`Seed ${seed}: ${rule}`)
    }
    const real = solo.painting!
    const end = column(real)
    slots.add(end)
    check('burial chamber loot', floor(real) === 0 && real.y === 576 && [53, 56, 59].includes(end))
    check('two fakes on the descent', solo.fakes!.length === 2
      && solo.fakes!.some((p) => floor(p) === 2 && column(p) > column(solo.spawn) && column(p) < 26)
      && solo.fakes!.some((p) => floor(p) === 1 && column(p) > 5 && column(p) < 26))
    const entries = match.entrances!
    check('four personal exits', entries.length === 4 && match.spawn === entries[seed % 4] && match.exit === match.spawn
      && entries.filter((p) => floor(p) === 2).length === 2 && entries.filter((p) => floor(p) === 1).length === 2
      && floor(solo.spawn) === 2 && floor(solo.exit) === 2)
    // Top entrants descend 13 rows at column 26. Everyone descends 12 rows at column 5.
    const distances = entries.map((p) => (floor(p) === 2 ? 26 - column(p) + 13 + 21 : column(p) - 5) + 12 + end - 5)
    worstSpread = Math.max(worstSpread, Math.max(...distances) / Math.min(...distances) - 1)
    check('fair approaches', worstSpread <= 0.05)
    const coins = match.pickups!.filter((p) => p.kind === 'coin')
    for (const top of [true, false]) {
      const outbound = coins.filter((p) => floor(p) === 0 ? column(p) >= 5 && column(p) < end
        : floor(p) === 2 ? top && column(p) < 26 : column(p) >= 5 && (!top || column(p) <= 26))
      fewestCoins = Math.min(fewestCoins, outbound.length)
      check('coins before loot', outbound.length >= 10)
    }
    const doors = [...entries, solo.spawn, solo.exit]
    const stands = solo.exhibits.filter((p) => p.kind !== 'portrait')
    check('entrance clearance', [...stands, ...solo.pickups!, ...match.pickups!].every((p) =>
      doors.every((door) => Math.hypot(door.x - p.x, door.y - p.y) >= 12 * tile)))
    check('specials', stands.filter((p) => p.kind === 'mummy').length >= 3 && !stands.some((p) => p.kind === 'armour'))
    check('statues and faces', [0, 1, 2].every((f) => stands.some((p) => p.kind === 'statue' && floor(p) === f))
      && solo.exhibits.some((p) => p.face === 'happy') && solo.exhibits.some((p) => p.face === 'surprise')
      && solo.exhibits.filter((p) => p.face === 'neutral').length <= 1)
    for (const [f, left, right] of [[2, 2, 26], [1, 5, 26], [1, 26, 61], [0, 5, end]]) {
      const cover = solo.exhibits.filter((p) => floor(p) === f).map(column)
        .filter((x) => x > left && x < right).sort((a, b) => a - b)
      let last = left
      for (const x of [...cover, right]) {
        longestWalk = Math.max(longestWalk, x - last)
        check('cover', x - last <= 15)
        last = x
      }
    }
    const [heart, speed, invis] = solo.pickups!
    check('pickup floors', solo.pickups!.length === 3 && heart.kind === 'heart' && floor(heart) === 1
      && speed.kind === 'speed' && floor(speed) === 2 && invis.kind === 'invisibility' && floor(invis) === 0
      && column(invis) < 16 && solo.guards.every((g) => solo.pickups!.filter((p) => inRect(g.zone, p)).length <= 1))
    check('same seed and exhibits', solo.seed === seed && match.seed === seed && match.painting!.x === real.x
      && match.painting!.y === real.y && match.exhibits.length === solo.exhibits.length
      && solo.exhibits.every(({ x, y, kind, face }, i) => {
        const other = match.exhibits[i]
        return x === other.x && y === other.y && kind === other.kind && face === other.face
      }))
  }
  expect(slots.size).toBe(3)
  console.log('Wing sweep', { maxK, worstSpread, longestWalk, fewestCoins })
}, 20_000)

test('a stand too close to a middle entrance rerolls the same way for all players', () => {
  const edited = structuredClone(wing)
  const objects = edited.layers.find((layer) => layer.name === 'objects')!.objects!
  objects.find((o) => o.type === 'exhibitSlot')!.x = 58 * tile + tile / 2
  for (const index of [undefined, 0, 1, 2, 3]) {
    const attempts: unknown[] = []
    const level = levelFromTiled(edited, 1000, index, (k, failures) => attempts.push([k, failures]))
    expect(attempts).toEqual([[0, ['entry']], [1, []]])
    expect(level).toEqual({ ...levelFromTiled(edited, 101003, index), seed: 1000 })
  }
})
