// The signal source the game uses: the camera (SmartSpectra SDK) by default.
// The keyboard sim is used with #sim or #autoplay (dev), or when no API key is set.
import { sim } from './sim'
import { cameraEnd, sdkSignals, startSdk, stopSdk, type CameraEnd } from './sdk'
import { faceLost } from './messages'
import type { Signals } from './types'

const wantSim = /sim|autoplay/.test(location.hash) || !import.meta.env.RENDERER_VITE_PRESAGE_API_KEY
export const usingCamera = !wantSim
export const signals: Signals = usingCamera ? sdkSignals : sim

const slowCamera = 'Camera too slow to read your face.\nAdd some light, then press SPACE.'
const retryMessage = { service: 'Reconnecting to the face service…', camera: 'Camera stopped. Restarting…' }
export const camera = { message: '', interruptions: 0 }
// Explicit sim sessions can rehearse a camera loss with V.
const testCamera = import.meta.env.DEV && /(?:^#|[,&])sim(?:$|[,&])/.test(location.hash)
export const cameraAway = () => (usingCamera || testCamera)
  && (!!camera.message || faceLost(signals))
let active = false
let generation = 0
let retryTimer: number | undefined

function startAttempt(id: number): void {
  if (id !== generation) return
  let failed = false
  const ended = (reason: CameraEnd) => {
    if (id !== generation || failed) return
    failed = true
    camera.interruptions++
    const stopped = stopSdk().catch((error: unknown) => console.warn('[sdk] stop failed:', error))
    if (reason === 'slow') { camera.message = slowCamera; return } // the SDK requires a person to act on this one
    camera.message = retryMessage[reason]
    retryTimer = window.setTimeout(async () => {
      await stopped
      if (id === generation) startAttempt(++generation)
    }, 500)
  }
  void startSdk(ended, () => {
    if (id !== generation || failed) return
    camera.message = ''
  }).catch((error: unknown) => {
    if (id !== generation || failed) return
    console.warn('[sdk] start failed:', error instanceof Error ? error.name : 'unknown error')
    ended(cameraEnd((error as { code?: unknown } | undefined)?.code))
  })
}

export function restartCamera(): void {
  if (!active || camera.message !== slowCamera) return
  camera.message = ''
  startAttempt(++generation)
}

export function startSignals(): void {
  if (!usingCamera || active) return
  active = true
  startAttempt(++generation)
}
export type { Signals, HeadPose } from './types'

export function stopSignals(): Promise<void> {
  active = false
  generation++
  window.clearTimeout(retryTimer)
  camera.message = ''
  return usingCamera ? stopSdk() : Promise.resolve()
}

window.addEventListener('pagehide', () => {
  void stopSignals().catch((error: unknown) => console.warn('[sdk] stop failed:', error))
})
