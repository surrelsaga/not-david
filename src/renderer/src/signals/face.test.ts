import { describe, expect, it } from 'vitest'
import { applyFace, createFaceState, headOffset } from './face'

const frame = { w: 1280, h: 720 }

describe('applyFace', () => {
  it('counts blink onsets once when packets contain overlapping entries', () => {
    const state = createFaceState()
    const blink = { timestamp: { toString: () => '20' }, detected: true }
    const held = { timestamp: 30, detected: true }
    const opened = { timestamp: 40, detected: false }

    applyFace(state, { blinking: [{ timestamp: 10, detected: false }, blink, held, opened] }, frame)
    expect(state.blinkCount).toBe(1)

    applyFace(state, { blinking: [blink, held, opened, { timestamp: 50, detected: true }] }, frame)
    expect(state.blinkCount).toBe(2)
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
