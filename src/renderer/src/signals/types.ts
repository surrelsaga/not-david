// The contract between signal sources (keyboard sim, SmartSpectra SDK) and the game.
// The game reads only `Signals`. Owned by the lead; workers build against it, don't change it.
import type { Face } from '../game/rules'

/** Where the face sits in the camera frame, normalized 0..1 by frame width/height. */
export interface HeadPose { x: number; y: number; size: number } // size = face width / frame width

export interface Signals {
  ready: boolean // receiving face data (sim: always true)
  lastFaceAt?: number // performance.now() of the latest SDK face packet, omitted by the sim
  validationCode: number // 0 = face OK; SDK ValidationCode otherwise
  validationHint?: string // Legacy session.reset still clears this field.
  blinkCount: number // increments once per blink onset
  eyesClosed: boolean // both eyes are shut, including during a long hold
  talking: boolean
  headOffset: number // 0..1+, distance of `head` from the calibrated baseline (0 when no baseline)
  head: HeadPose | null // latest pose, null when no face
  expression: Record<Face, number> // 0..100, smoothed
  /** Live picture the face head is cropped from (same frame the SDK sees, not mirrored); null until the camera runs.
   *  Sim: a drawn stand-in face. `head` is normalized to this picture's size. Kept in memory only, never saved. */
  source: HTMLVideoElement | HTMLCanvasElement | null
  /** Set by the calibration scene; headOffset is measured from it. */
  setBaseline(pose: HeadPose): void
}
