import { expect, test } from 'vitest'
import hall from '../renderer/src/maps/grand-hall.json'
import { HALL_LAYOUT_RULES, inRect, levelFromTiled, TUNE, type Pt } from './heist-rules.mts'

const TILE = hall.tilewidth
const floor = (point: Pt): number => point.y >= 500 ? 0 : point.y >= 300 ? 1 : 2

// Distances follow the east ladder up from F1, the west ladder up from F2,
// then the climb across the F3 steps. The balcony's underside is a dead end.
function distance(point: Pt): number {
  const eastLadder = 58 * TILE + TILE / 2
  const westLadder = 5 * TILE + TILE / 2
  if (floor(point) === 0) return point.x
  if (floor(point) === 1) return eastLadder + 192 + eastLadder - point.x
  if (point.y !== (point.x <= 552 ? 208 : point.x < 648 ? 176 : point.x < 744 ? 144 : 112)) return Infinity
  return eastLadder + 192 + eastLadder - westLadder + 208 + point.x - westLadder + 208 - point.y
}

test('all 99,000 displayed Grand Hall seeds produce valid solo and multiplayer layouts', () => {
  const rejected = Object.fromEntries(HALL_LAYOUT_RULES.map((rule) => [rule, 0]))
  let maxK = 0
  const realSlots = new Set<number>()
  const staticLevel = levelFromTiled(hall)
  const recordAttempt: NonNullable<Parameters<typeof levelFromTiled>[3]> = (k, failures) => {
    maxK = Math.max(maxK, k)
    if (k === 0) for (const rule of failures) rejected[rule]++
  }

  for (let seed = 1000; seed <= 99999; seed++) {
    const solo = levelFromTiled(hall, seed, undefined, recordAttempt)
    const match = levelFromTiled(hall, seed, seed % 4)
    function check(rule: string, valid: boolean): void {
      if (!valid) throw new Error(`Seed ${seed}: ${rule}`)
    }

    const real = solo.painting!
    realSlots.add(real.x)
    const end = distance(real)
    const outbound = (point: Pt) => distance(point) < end
    check('painting on the top-floor route', floor(real) === 2 && Number.isFinite(end))
    check('two fakes before the painting, on different floors',
      solo.fakes!.length === 2 && solo.fakes!.every(outbound)
      && solo.fakes!.some((fake) => floor(fake) === 1) && solo.fakes!.some((fake) => floor(fake) === 2))

    const entries = match.entrances!
    const doors = [solo.spawn, solo.exit, ...entries]
    const stands = solo.exhibits.filter(({ kind }) => kind !== 'portrait')
    check('stands and pickups clear of all entrances', [...stands, ...solo.pickups!, ...match.pickups!].every((point) =>
      doors.every((door) => Math.hypot(point.x - door.x, point.y - door.y) >= 12 * TILE)))

    for (const [from, to, y] of [[24, 936, 608], [936, 88, 416], [88, real.x, 208]]) {
      const cover = solo.exhibits.filter((exhibit) => floor(exhibit) === floor({ x: from, y }))
        .map((exhibit) => floor(exhibit) === 2 && !Number.isFinite(distance(exhibit)) ? Infinity : exhibit.x)
        .filter((x) => x > Math.min(from, to) && x < Math.max(from, to))
        .sort((a, b) => from < to ? a - b : b - a)
      let last = from
      for (const x of [...cover, to]) {
        const reach = last === 24 || x === real.x && y === 208 ? TUNE.reach : 0
        check('open walk at most 15 tiles', Math.abs(x - last) <= 15 * TILE + reach)
        last = x
      }
    }

    const mummies = stands.filter(({ kind }) => kind === 'mummy')
    const armour = stands.filter(({ kind }) => kind === 'armour')
    check('specials on the main route with mummy before armour', mummies.length > 0 && armour.length > 0
      && [...mummies, ...armour].every(outbound) && Math.min(...mummies.map(distance)) < Math.min(...armour.map(distance)))
    check('regular statue on every floor', [0, 1, 2].every((f) =>
      stands.some((stand) => stand.kind === 'statue' && floor(stand) === f)))
    const faces = solo.exhibits.map(({ face }) => face)
    check('face variety', faces.includes('happy') && faces.includes('surprise') && faces.filter((face) => face === 'neutral').length <= 1)

    check('four fair match entrances', entries.length === 4 && match.spawn === entries[seed % 4]
      && match.exit === match.spawn && Math.max(...entries.map((entry) => entry.x)) - Math.min(...entries.map((entry) => entry.x))
        <= 0.05 * Math.min(...entries.map((entry) => end - entry.x)))
    check('route coin minimum', match.pickups!.filter((pickup) => pickup.kind === 'coin' && outbound(pickup)).length >= 10)
    check('same shown seed and layout in both modes', solo.seed === seed && match.seed === seed
      && real.x === match.painting!.x && real.y === match.painting!.y
      && solo.exhibits.every((exhibit, i) => Object.keys(exhibit).every((key) =>
        exhibit[key as keyof typeof exhibit] === match.exhibits[i][key as keyof typeof exhibit])))

    check('three separate, reachable pickups', solo.pickups!.length === 3 && solo.pickups!.every(outbound)
      && solo.guards.every((guard) => solo.pickups!.filter((pickup) => inRect(guard.zone, pickup)).length <= 1))
    const [heart, speed, invisibility] = solo.pickups!
    check('pickups precede the intended stretches', heart.kind === 'heart' && floor(heart) === 1
      && speed.kind === 'speed' && speed.y === staticLevel.spawn.y && speed.x < 30 * TILE
      && invisibility.kind === 'invisibility' && invisibility.y === 208 && invisibility.x < 12 * TILE)
  }

  expect(realSlots.size).toBe(3)
  for (const [rule, count] of Object.entries(rejected)) {
    expect(count / 99_000, rule).toBeLessThanOrEqual(0.3)
  }
  console.log('Grand Hall first-attempt rejection rates', Object.fromEntries(
    Object.entries(rejected).map(([rule, count]) => [rule, `${(100 * count / 99_000).toFixed(2)}%`])
  ), 'max k', maxK)
}, 20_000)

test('a failed attempt advances the generator seed and preserves the displayed seed', () => {
  const editedHall = structuredClone(hall)
  const objects = editedHall.layers.find((layer) => layer.name === 'objects')!.objects!
  objects.push({ ...objects.find((object) => object.type === 'exhibitSlot')!, x: 120, y: 608 })
  const attempts: unknown[] = []
  const seed = 1001
  const layout = levelFromTiled(editedHall, seed, 0, (k, failures) => attempts.push([k, failures]))

  expect(attempts).toEqual([[0, ['entry']], [1, []]])
  expect(layout).toEqual({ ...levelFromTiled(editedHall, seed + 100003, 0), seed })
})
