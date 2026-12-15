import { describe, expect, it } from 'vitest'
import { applyEarBlink, applyFace, createEarBlinkState, createFaceState, eyeOpenness, headOffset } from './face'

const frame = { w: 1280, h: 720 }

function eyeMesh(leftHeight: number, rightHeight = leftHeight) {
  const mesh = Array.from({ length: 478 }, () => ({ x: 0, y: 0 }))
  for (const [indices, x, height] of [
    [[33, 160, 158, 133, 153, 144], 0, leftHeight],
    [[362, 385, 387, 263, 373, 380], 20, rightHeight]
  ] as const) {
    const [a, b, c, d, e, f] = indices
    mesh[a] = { x, y: 0 }
    mesh[d] = { x: x + 10, y: 0 }
    mesh[b] = { x: x + 3, y: height }
    mesh[c] = { x: x + 7, y: height }
    mesh[e] = { x: x + 7, y: 0 }
    mesh[f] = { x: x + 3, y: 0 }
  }
  return mesh
}

const openEyeSamples = Array.from({ length: 16 }, (_, i) => ({
  timestamp: i * 70_000,
  value: eyeMesh(3)
}))

describe('eyeOpenness', () => {
  it('averages the aspect ratios of open and closed eyes on a 478-point mesh', () => {
    expect(eyeOpenness(eyeMesh(4, 2))).toBeCloseTo(0.3)
    expect(eyeOpenness(eyeMesh(0))).toBe(0)
    expect(eyeOpenness(eyeMesh(3).slice(0, 477))).toBeNull()
  })
})

describe('applyEarBlink', () => {
  it('returns the onset when openness crosses the reopening threshold', () => {
    const state = createEarBlinkState()
    for (const [i, openness] of [0.3, 0.1, 0.11, 0.21].entries()) {
      expect(applyEarBlink(state, openness, i * 50_000)).toBeNull()
    }
    expect(state.blinkCount).toBe(0)
    expect(state.closedAt).toBe(50_000)
    expect(state.baseline).toBe(0.3)

    expect(applyEarBlink(state, 0.3, 250_000)).toBe(50_000)
    expect(state.blinkCount).toBe(1)
    expect(state.closedAt).toBeNull()
  })

  it('ignores a tiny dip and updates the open-eye baseline slowly', () => {
    const state = createEarBlinkState()
    for (const [i, openness] of [0.3, 0.28, 0.3].entries()) applyEarBlink(state, openness, i * 100_000)
    expect(state.blinkCount).toBe(0)
    expect(state.closedAt).toBeNull()
    expect(state.baseline).toBeLessThan(0.3)
    expect(state.baseline).toBeGreaterThan(0.29)
  })

  it('re-anchors a two-second smile-level squint without counting a blink', () => {
    const state = createEarBlinkState()
    applyEarBlink(state, 0.3, 0)
    for (let at = 100_000; at <= 2_100_000; at += 100_000) applyEarBlink(state, 0.15, at)
    expect(state.blinkCount).toBe(0)
    expect(state.closedAt).toBeNull()
    expect(state.baseline).toBe(0.15)
  })

  it('counts a 200 ms blink during a held squint after re-anchoring', () => {
    const state = createEarBlinkState()
    applyEarBlink(state, 0.3, 0)
    applyEarBlink(state, 0.15, 100_000)
    applyEarBlink(state, 0.15, 600_000)
    applyEarBlink(state, 0.05, 700_000)
    expect(applyEarBlink(state, 0.15, 900_000)).toBe(700_000)
    expect(state.blinkCount).toBe(1)
  })

  it.each([[200, 1], [400, 1], [600, 0]])('counts a %d ms dip as %d blink(s)', (durationMs, expected) => {
    const state = createEarBlinkState()
    applyEarBlink(state, 0.3, 0)
    applyEarBlink(state, 0.1, 100_000)
    applyEarBlink(state, 0.3, 100_000 + durationMs * 1000)
    expect(state.blinkCount).toBe(expected)
  })
})

describe('applyFace', () => {
  it('reports both eyes closed through a three-second hold without flickering or counting a landmark blink', () => {
    const state = createFaceState()
    applyFace(state, { landmarks: openEyeSamples }, frame)
    const sample = (timestamp: number, left: number, right = left) =>
      applyFace(state, { landmarks: [{ timestamp, value: eyeMesh(left, right) }] }, frame)

    sample(1_070_000, 0.5, 3)
    expect(state.bothEyesClosed).toBe(false)
    sample(1_100_000, 0.5)
    for (let at = 1_150_000; at <= 4_100_000; at += 50_000) {
      sample(at, at % 100_000 === 0 ? 1.75 : 1.85)
      expect(state.bothEyesClosed).toBe(true)
    }
    sample(4_150_000, 3, 0.5)
    expect(state.bothEyesClosed).toBe(false)
    sample(4_200_000, 3)
    expect(state.blinkCount).toBe(0)
  })

  it('counts one SDK-only blink and ignores exact repeats across packets', () => {
    const state = createFaceState()
    const blink = { timestamp: { toString: () => '20' }, detected: true }
    const held = { timestamp: 30, detected: true }
    const opened = { timestamp: 40, detected: false }

    applyFace(state, { blinking: [{ timestamp: 10, detected: false }, blink, held, opened] }, frame)
    expect(state.blinkCount).toBe(1)

    applyFace(state, { blinking: [{ timestamp: 600_020, detected: true }] }, frame)
    applyFace(state, { blinking: [blink, held, opened] }, frame)
    expect(state.blinkCount).toBe(2)
  })

  it('counts an EAR-only blink after warming up', () => {
    const state = createFaceState()
    applyFace(state, { landmarks: [...openEyeSamples, { timestamp: 1_100_000, value: eyeMesh(1) }] }, frame)
    expect(state.blinkCount).toBe(0)
    applyFace(state, { landmarks: [{ timestamp: 1_300_000, value: eyeMesh(3) }] }, frame)
    expect(state.blinkCount).toBe(1)
  })

  it.each([900_000, 1_300_000])('merges an SDK onset at %d with an EAR onset within 350 ms', (timestamp) => {
    const state = createFaceState()
    applyFace(state, { landmarks: openEyeSamples }, frame)
    applyFace(state, { blinking: [{ timestamp, detected: true }] }, frame)
    applyFace(state, { landmarks: [
      { timestamp: 1_100_000, value: eyeMesh(1) },
      { timestamp: 1_300_000, value: eyeMesh(3) }
    ] }, frame)
    expect(state.blinkCount).toBe(1)
  })

  it('merges a delayed EAR confirmation with its earlier SDK onset', () => {
    const state = createFaceState()
    applyFace(state, {
      blinking: [{ timestamp: 1_100_000, detected: true }],
      landmarks: [...openEyeSamples, { timestamp: 1_100_000, value: eyeMesh(1) }]
    }, frame)
    applyFace(state, { blinking: [
      { timestamp: 1_200_000, detected: false },
      { timestamp: 1_480_000, detected: true }
    ] }, frame)
    applyFace(state, { landmarks: [{ timestamp: 1_500_000, value: eyeMesh(3) }] }, frame)
    expect(state.blinkCount).toBe(2)
  })

  it('counts SDK and EAR blinks 600 ms apart separately', () => {
    const state = createFaceState()
    applyFace(state, {
      blinking: [{ timestamp: 1_700_000, detected: true }],
      landmarks: [
        ...openEyeSamples,
        { timestamp: 1_100_000, value: eyeMesh(1) },
        { timestamp: 1_350_000, value: eyeMesh(3) }
      ]
    }, frame)
    expect(state.blinkCount).toBe(2)
  })

  it.each([900_000, 1_000_000])('accepts a flipped SDK state at a non-newer timestamp (%d)', (timestamp) => {
    const state = createFaceState()
    applyFace(state, { blinking: [{ timestamp: 1_000_000, detected: false }] }, frame)
    applyFace(state, { blinking: [{ timestamp, detected: true }] }, frame)
    expect(state.blinkCount).toBe(1)
  })

  it.each([
    [openEyeSamples.slice(0, 15), 990_000],
    [openEyeSamples.slice(0, 14), 1_100_000]
  ] as const)('suppresses EAR onsets until both warm-up requirements are met', (samples, timestamp) => {
    const state = createFaceState()
    applyFace(state, { landmarks: [
      ...samples,
      { timestamp, value: eyeMesh(1) },
      { timestamp: timestamp + 200_000, value: eyeMesh(3) }
    ] }, frame)
    expect(state.blinkCount).toBe(0)
  })

  it('retains only five seconds of SDK blink entries over a 10,000-entry stream', () => {
    const state = createFaceState()
    for (let i = 0; i < 10_000; i++) {
      applyFace(state, { blinking: [{ timestamp: i * 50_000, detected: false }] }, frame)
      expect(state.blinkEntries.size).toBeLessThanOrEqual(101)
    }
    const cutoff = 9_999 * 50_000 - 5_000_000
    expect(state.blinkEntries.has(cutoff)).toBe(true)
    expect(state.blinkEntries.has(cutoff - 50_000)).toBe(false)
    applyFace(state, { blinking: [{ timestamp: cutoff - 50_000, detected: true }] }, frame)
    expect(state.blinkCount).toBe(0)
  })

  it('updates talking from the latest entry and ignores stale entries', () => {
    const state = createFaceState()
    const quiet = { timestamp: 10, detected: false }
    const talking = { timestamp: 20, detected: true }

    applyFace(state, { talking: [quiet, talking] }, frame)
    expect(state.talking).toBe(true)
    applyFace(state, { talking: [quiet] }, frame)
    expect(state.talking).toBe(true)
    applyFace(state, { talking: [{ timestamp: 30, detected: false }] }, frame)
    expect(state.talking).toBe(false)
  })

  it('smooths each expression score over time and resists an outlier frame', () => {
    const state = createFaceState()
    const neutral = [{ type: 6, confidence: 100 }]
    const happy = [{ type: 5, confidence: 90 }, { type: 6, confidence: 10 }]

    applyFace(state, { expression: [{ timestamp: 0, scores: neutral }] }, frame)
    applyFace(state, { expression: [{ timestamp: 200_000, scores: happy }] }, frame)
    expect(state.expression.happy).toBeCloseTo(90 * (1 - Math.exp(-1)))
    expect(state.expression.neutral).toBeCloseTo(10 + 90 * Math.exp(-1))
    applyFace(state, { expression: [{ timestamp: 1_200_000, scores: happy }] }, frame)
    expect(state.expression.happy).toBeGreaterThan(89)

    const outlier = { timestamp: 1_233_333, scores: [{ type: 8, confidence: 100 }] }
    applyFace(state, { expression: [outlier] }, frame)
    expect(state.expression.happy).toBeGreaterThan(75)
    expect(state.expression.surprise).toBeCloseTo(100 * (1 - Math.exp(-33_333 / 200_000)))
    const smoothed = { ...state.expression }
    applyFace(state, { expression: [outlier] }, frame)
    expect(state.expression).toEqual(smoothed)
  })

  it.each([
    ['pixel', [{ x: 320, y: 90 }, { x: 640, y: 450 }, { x: 400, y: 200 }]],
    ['normalized', [{ x: 0.25, y: 0.125 }, { x: 0.5, y: 0.625 }, { x: 0.3, y: 0.3 }]]
  ])('computes a head pose from %s landmarks', (_units, points) => {
    const state = createFaceState()
    applyFace(state, { landmarks: [{ value: points }, { value: [] }] }, frame)
    expect(state.head).toEqual({ x: 0.375, y: 0.375, size: 0.25 })
  })

  it('preserves the last head pose across blink-only packets and empty landmark entries', () => {
    const state = createFaceState()
    applyFace(state, { landmarks: [{ value: [{ x: 0.25, y: 0.25 }, { x: 0.75, y: 0.75 }] }] }, frame)
    const head = state.head
    expect(head).toEqual({ x: 0.5, y: 0.5, size: 0.5 })

    applyFace(state, { blinking: [{ timestamp: 10, detected: true }] }, frame)
    expect(state.blinkCount).toBe(1)
    expect(state.head).toBe(head)

    applyFace(state, { landmarks: [{ value: [] }] }, frame)
    expect(state.head).toBe(head)
  })
})

describe('headOffset', () => {
  it('measures displacement in baseline face widths', () => {
    const baseline = { x: 0.25, y: 0.5, size: 0.25 }
    const head = { x: 0.375, y: 0.5, size: 0.5 }
    expect(headOffset(head, baseline)).toBe(0.5)
    expect(headOffset(head, null)).toBe(0)
    expect(headOffset(null, baseline)).toBe(0)
    expect(headOffset(head, { ...baseline, size: 0 })).toBe(0)
  })
})
