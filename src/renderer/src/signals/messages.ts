import type { Signals } from './types'

const cameraMessages: Partial<Record<number, string>> = {
  1: "Can't see you.",
  2: 'Only one face, please.',
  3: 'Centre your face.',
  5: 'Too dark.',
  6: 'Too bright.',
  10: 'Adjusting camera…',
  11: 'Camera is running slow.\nMore light usually helps.',
  12: 'Hold still.',
  13: 'Move back.',
  14: 'Come closer.',
  15: 'Lower your face in the frame.',
  16: 'Raise your face in the frame.',
  17: 'Look at the screen.'
}

export function validationMessage(code: number): string {
  if (code === 0) return ''
  return cameraMessages[code] ?? 'Adjust your camera and try again.'
}

type FaceStatus = Pick<Signals, 'ready' | 'validationCode' | 'lastFaceAt'>

export function faceLost({ ready, validationCode, lastFaceAt }: FaceStatus, now = performance.now()): boolean {
  // kNoFaceFound can arrive before the first face packet. Warnings can outlive the last one.
  return validationCode === 1 || (ready && lastFaceAt !== undefined && now - lastFaceAt >= 700)
}

export function facePresent(signals: FaceStatus): boolean {
  return signals.ready && !faceLost(signals)
}
