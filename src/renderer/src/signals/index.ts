// The signal source the game uses: the camera (SmartSpectra SDK) by default.
// The keyboard sim is used with #sim or #autoplay (dev), or when no API key is set.
import { sim } from './sim'
import { cameraFailure, sdkSignals, startSdk, stopSdk, type CameraEnd } from './sdk'
import { faceLost } from './messages'
import type { Signals } from './types'

const wantSim = /sim|autoplay/.test(location.hash) || !import.meta.env.RENDERER_VITE_PRESAGE_API_KEY
export const usingCamera = !wantSim
export const signals: Signals = usingCamera ? sdkSignals : sim

const retryDelays = [1000, 2000, 4000, 5000]
const slowCamera = 'Camera too slow to read your face.\nAdd some light, then press SPACE.'
const retryingNetwork = "Can't reach the face service.\nRetrying…"
const networkError = "Can't reach the face service.\nCheck your connection, then press SPACE."
export const camera = { message: '', interruptions: 0 }
// Explicit sim sessions can rehearse a camera loss with V.
const testCamera = import.meta.env.DEV && /(?:^#|[,&])sim(?:$|[,&])/.test(location.hash)
export const cameraAway = () => (usingCamera || testCamera)
  && (!!camera.message || faceLost(signals))
let active = false
let generation = 0
let retryTimer: number | undefined
let failures = 0

function startAttempt(id: number): void {
  if (id !== generation) return
  let failed = false
  const ended = (reason: CameraEnd) => {
    if (id !== generation || failed) return
    failed = true
    camera.interruptions++
    const stopped = stopSdk().catch((error: unknown) => console.warn('[sdk] stop failed:', error))
    failures++
    if (reason === 'slow' || reason === 'network' || (reason === 'retryNetwork' && failures >= 3)) {
      camera.message = reason === 'slow' ? slowCamera : networkError
      return
    }
    const delay = retryDelays[Math.min(failures - 1, retryDelays.length - 1)]
    camera.message = reason === 'retryNetwork' ? retryingNetwork
      : failures < 3 ? 'Camera stopped. Restarting…' : 'Camera unavailable.\nClose other apps using the camera.'
    retryTimer = window.setTimeout(async () => {
      await stopped
      if (id === generation) startAttempt(++generation)
    }, delay)
  }
  void startSdk(ended, () => {
    if (id !== generation || failed) return
    failures = 0
    camera.message = ''
  }).catch((error: unknown) => {
    if (id !== generation || failed) return
    console.warn('[sdk] start failed:', error instanceof Error ? error.name : 'unknown error')
    ended(cameraFailure(error && typeof error === 'object' ? error : {}))
  })
}

export function restartCamera(): void {
  if (!active || (camera.message !== slowCamera && camera.message !== networkError)) return
  camera.message = ''
  failures = 0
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
  failures = 0
  camera.message = ''
  return usingCamera ? stopSdk() : Promise.resolve()
}

window.addEventListener('pagehide', () => {
  void stopSignals().catch((error: unknown) => console.warn('[sdk] stop failed:', error))
})
