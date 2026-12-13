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
  landmarks?: readonly { value?: readonly Point[] | null }[] | null
}

interface FrameSize {
  w: number
  h: number
}

const EXPRESSION_TYPES = { happy: 5, neutral: 6, surprise: 8 } as const
const EXPRESSION_TIME_CONSTANT_US = 200_000

export function createFaceState() {
  return {
    blinkCount: 0,
    blinkOn: false,
    blinkTimestamp: -Infinity,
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
  for (const blink of face.blinking ?? []) {
    const at = timestamp(blink)
    if (at <= state.blinkTimestamp) continue
    const detected = !!blink.detected
    if (detected && !state.blinkOn) state.blinkCount++
    state.blinkOn = detected
    state.blinkTimestamp = at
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

  const landmarks = face.landmarks ?? []
  for (let i = landmarks.length - 1; i >= 0; i--) {
    const pose = headPose(landmarks[i].value, frame)
    if (pose) {
      state.head = pose
      break
    }
  }
}
