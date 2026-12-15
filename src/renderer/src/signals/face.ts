import type { HeadPose, Signals } from './types'

interface Timestamped {
  timestamp?: number | { toString(): string } | null
}

interface Detection extends Timestamped {
  detected?: boolean | null
}

interface Expression extends Timestamped {
  scores?: readonly { type?: number | null; confidence?: number | null }[] | null
}

interface Point {
  x?: number | null
  y?: number | null
}

interface FacePacket {
  blinking?: readonly Detection[] | null
  talking?: readonly Detection[] | null
  expression?: readonly Expression[] | null
  landmarks?: readonly (Timestamped & { value?: readonly Point[] | null })[] | null
}

interface FrameSize {
  w: number
  h: number
}

const EXPRESSION_TYPES = { happy: 5, neutral: 6, surprise: 8 } as const
const EXPRESSION_TIME_CONSTANT_US = 200_000
const EYES = [
  [33, 160, 158, 133, 153, 144],
  [362, 385, 387, 263, 373, 380]
] as const
const EAR_BASELINE_ALPHA = 0.02
const EAR_MAX_CLOSURE_US = 400_000
const BLINK_MERGE_WINDOW_US = 350_000
const BLINK_HISTORY_US = 5_000_000
const EAR_WARMUP_US = 1_000_000
const EAR_WARMUP_OPEN_SAMPLES = 15

function distance(a: Point | undefined, b: Point | undefined): number {
  return Math.hypot((a?.x ?? NaN) - (b?.x ?? NaN), (a?.y ?? NaN) - (b?.y ?? NaN))
}

function eyeRatios(points: readonly Point[] | null | undefined): number[] | null {
  if (!points || points.length < 478) return null
  const ratios = EYES.map(([a, b, c, d, e, f]) =>
    (distance(points[b], points[f]) + distance(points[c], points[e])) / (2 * distance(points[a], points[d])))
  return ratios.every(Number.isFinite) ? ratios : null
}

export function eyeOpenness(points: readonly Point[] | null | undefined): number | null {
  const ratios = eyeRatios(points)
  return ratios ? (ratios[0] + ratios[1]) / 2 : null
}

function trackEyeClosure(eye: { baseline: number; closed: boolean }, openness: number): void {
  if (eye.baseline === 0) {
    eye.baseline = openness
    return
  }
  // Keep each eye's open EAR baseline throughout a closure, however long it lasts.
  eye.closed = openness < (eye.closed ? 0.8 : 0.6) * eye.baseline
  if (!eye.closed) eye.baseline += EAR_BASELINE_ALPHA * (openness - eye.baseline)
}

export function createEarBlinkState() {
  return { blinkCount: 0, closedAt: null as number | null, openness: null as number | null, baseline: null as number | null }
}

export function applyEarBlink(
  state: ReturnType<typeof createEarBlinkState>,
  openness: number | null,
  at: number,
  { closedRatio = 0.6, openRatio = 0.8 } = {}
): number | null {
  state.openness = openness
  if (openness === null || !Number.isFinite(at)) return null

  if (state.baseline === null) {
    if (openness > 0) state.baseline = openness
    return null
  }

  let onset: number | null = null
  if (state.closedAt !== null) {
    if (at - state.closedAt > EAR_MAX_CLOSURE_US) {
      state.baseline = openness
      state.closedAt = null
    } else if (openness > openRatio * state.baseline) {
      onset = state.closedAt
      state.closedAt = null
      state.blinkCount++
    }
  } else if (openness < closedRatio * state.baseline) {
    state.closedAt = at
  }

  if (state.closedAt === null) state.baseline += EAR_BASELINE_ALPHA * (openness - state.baseline)
  return onset
}

export function createFaceState() {
  return {
    blinkCount: 0,
    blinkOn: false,
    blinkEntries: new Map<number, number>(),
    newestBlinkTimestamp: -Infinity,
    countedBlinkOnsets: [] as number[],
    earBlink: createEarBlinkState(),
    eyes: EYES.map(() => ({ baseline: 0, closed: false })),
    bothEyesClosed: false,
    earStartedAt: null as number | null,
    earTimestamp: -Infinity,
    earOpenSamples: 0,
    talking: false,
    talkingTimestamp: -Infinity,
    expression: { happy: 0, neutral: 100, surprise: 0 },
    expressionTimestamp: -Infinity,
    head: null as HeadPose | null
  }
}

type FaceState = ReturnType<typeof createFaceState>

function timestamp(entry: Timestamped): number {
  return Number(entry.timestamp ?? 0)
}

function headPose(points: readonly Point[] | null | undefined, frame: FrameSize): HeadPose | null {
  if (!points?.length) return null

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const point of points) {
    const x = point.x ?? 0
    const y = point.y ?? 0
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }

  const normalized = maxX <= 1.5 && maxY <= 1.5
  const w = normalized ? 1 : frame.w
  const h = normalized ? 1 : frame.h
  const clamp = (v: number): number => Math.max(0, Math.min(1, v))
  return {
    x: clamp((minX + maxX) / (2 * w)),
    y: clamp((minY + maxY) / (2 * h)),
    size: clamp((maxX - minX) / w)
  }
}

export function headOffset(head: HeadPose | null, baseline: HeadPose | null): number {
  if (!head || !baseline || baseline.size <= 0) return 0
  return Math.hypot(head.x - baseline.x, head.y - baseline.y) / baseline.size
}

export function applyFace(state: FaceState, face: FacePacket, frame: FrameSize): void {
  const onsets: number[] = []
  const previousNewestBlink = state.newestBlinkTimestamp
  for (const blink of face.blinking ?? []) {
    const at = timestamp(blink)
    if (!Number.isFinite(at) || at < state.newestBlinkTimestamp - BLINK_HISTORY_US) continue
    state.newestBlinkTimestamp = Math.max(state.newestBlinkTimestamp, at)
    const detected = !!blink.detected
    const flag = detected ? 2 : 1
    const seen = state.blinkEntries.get(at) ?? 0
    if (seen & flag) continue
    state.blinkEntries.set(at, seen | flag)
    if (detected && !state.blinkOn) onsets.push(at)
    state.blinkOn = detected
  }
  if (state.newestBlinkTimestamp > previousNewestBlink) {
    const cutoff = state.newestBlinkTimestamp - BLINK_HISTORY_US
    for (const at of state.blinkEntries.keys()) {
      if (at < cutoff) state.blinkEntries.delete(at)
    }
  }

  const landmarks = face.landmarks ?? []
  for (const entry of landmarks) {
    if (entry.timestamp == null) continue
    const at = timestamp(entry)
    if (!Number.isFinite(at) || at <= state.earTimestamp) continue
    const ratios = eyeRatios(entry.value)
    if (!ratios) continue
    state.eyes.forEach((eye, i) => trackEyeClosure(eye, ratios[i]))
    state.bothEyesClosed = state.eyes.every((eye) => eye.closed)
    const openness = (ratios[0] + ratios[1]) / 2

    state.earStartedAt ??= at
    state.earTimestamp = at
    const onset = applyEarBlink(state.earBlink, openness, at)
    if (onset !== null &&
        onset - state.earStartedAt >= EAR_WARMUP_US &&
        state.earOpenSamples >= EAR_WARMUP_OPEN_SAMPLES) {
      onsets.push(onset)
    }
    if (state.earBlink.closedAt === null && state.earBlink.baseline !== null) {
      state.earOpenSamples = Math.min(state.earOpenSamples + 1, EAR_WARMUP_OPEN_SAMPLES)
    }
  }

  onsets.sort((a, b) => a - b)
  for (const at of onsets) {
    // EAR can confirm an earlier blink after the SDK has reported a later one.
    const cutoff = Math.max(at, ...state.countedBlinkOnsets) - BLINK_HISTORY_US
    if (at < cutoff || state.countedBlinkOnsets.some((onset) => Math.abs(at - onset) <= BLINK_MERGE_WINDOW_US)) continue
    state.blinkCount++
    state.countedBlinkOnsets = state.countedBlinkOnsets.filter((onset) => onset >= cutoff)
    state.countedBlinkOnsets.push(at)
  }

  const talk = face.talking?.at(-1)
  if (talk && timestamp(talk) > state.talkingTimestamp) {
    state.talking = !!talk.detected
    state.talkingTimestamp = timestamp(talk)
  }

  const expression = face.expression?.at(-1)
  if (expression && timestamp(expression) > state.expressionTimestamp) {
    const at = timestamp(expression)
    const alpha = -Math.expm1(-(at - state.expressionTimestamp) / EXPRESSION_TIME_CONSTANT_US)
    for (const name of Object.keys(EXPRESSION_TYPES) as (keyof Signals['expression'])[]) {
      const score = expression.scores?.find((entry) => entry.type === EXPRESSION_TYPES[name])
      const current = state.expression[name]
      state.expression[name] = current + alpha * ((score?.confidence ?? 0) - current)
    }
    state.expressionTimestamp = at
  }

  for (let i = landmarks.length - 1; i >= 0; i--) {
    const pose = headPose(landmarks[i].value, frame)
    if (pose) {
      state.head = pose
      break
    }
  }
}
