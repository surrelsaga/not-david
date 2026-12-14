// The signal source the game uses: the camera (SmartSpectra SDK) by default.
// The keyboard sim is used with #sim or #autoplay (dev), or when no API key is set.
import { sim } from './sim'
import { sdkSignals, startSdk, stopSdk } from './sdk'
import type { Signals } from './types'

const wantSim = /sim|autoplay/.test(location.hash) || !import.meta.env.RENDERER_VITE_PRESAGE_API_KEY
export const usingCamera = !wantSim
export const signals: Signals = usingCamera ? sdkSignals : sim

/** Start the camera if we're using it. Errors are logged; the fitting scene shows "Starting camera…" until data arrives. */
export function startSignals(onCameraEnded: () => void): void {
  if (usingCamera) startSdk(onCameraEnded).catch((e: unknown) => console.error('[sdk] start failed', e))
}
export type { Signals, HeadPose } from './types'

export function stopSignals(): Promise<void> {
  return usingCamera ? stopSdk() : Promise.resolve()
}
