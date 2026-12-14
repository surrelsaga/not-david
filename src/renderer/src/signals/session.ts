import { createFaceState } from './face'
import type { HeadPose, Signals } from './types'

export function createSignalSession() {
  let face = createFaceState()
  let baseline: HeadPose | null = null
  return {
    get face() { return face },
    get baseline() { return baseline },
    setBaseline(pose: HeadPose) { baseline = { ...pose } },
    reset(signals: Pick<Signals, 'ready' | 'source' | 'validationCode' | 'validationHint'>): void {
      face = createFaceState()
      baseline = null
      signals.source = null
      signals.ready = false
      signals.validationCode = 0
      signals.validationHint = ''
    }
  }
}
