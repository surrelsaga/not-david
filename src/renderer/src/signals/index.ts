// The signal source the game uses: the camera (SmartSpectra SDK) by default.
// The keyboard sim is used with #sim or #autoplay (dev), or when no API key is set.
import { sim } from './sim'
import { sdkSignals, startSdk, stopSdk } from './sdk'
import type { Signals } from './types'

const wantSim = /sim|autoplay/.test(location.hash) || !import.meta.env.RENDERER_VITE_PRESAGE_API_KEY
export const usingCamera = !wantSim
export const signals: Signals = usingCamera ? sdkSignals : sim

const retryDelays = [1000, 2000, 4000, 5000]
export const camera = { message: '', interruptions: 0 }
let active = false
let generation = 0
let retryTimer: number | undefined
let failures = 0

function startAttempt(id: number): void {
  if (id !== generation) return
  let failed = false
  const retry = () => {
    if (id !== generation || failed) return
    failed = true
    camera.interruptions++
    const delay = retryDelays[Math.min(failures++, retryDelays.length - 1)]
    camera.message = failures < 3 ? 'Camera stopped. Restarting…' : 'Camera unavailable.\nClose other apps using the camera.'
    void stopSdk().catch((error: unknown) => console.warn('[sdk] stop failed:', error))
    retryTimer = window.setTimeout(() => startAttempt(id), delay)
  }
  void startSdk(retry, () => {
    if (id !== generation || failed) return
    failures = 0
    camera.message = ''
  }).catch((error: unknown) => {
    if (id !== generation || failed) return
    console.warn('[sdk] start failed:', error instanceof Error ? error.name : 'unknown error')
    retry()
  })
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
