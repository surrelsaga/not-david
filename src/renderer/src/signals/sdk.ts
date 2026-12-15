import { SmartSpectraSDK, SmartSpectraErrorCode, ProcessingStatus, ValidationCode, faceMetrics } from '@smartspectra/node-sdk/renderer'
import { decodeMetrics } from '@smartspectra/node-sdk/messages'
import { applyFace, headOffset } from './face'
import { createSignalSession } from './session'
import type { Signals } from './types'

const DEFAULT_FRAME = { w: 1280, h: 720 }
const session = createSignalSession()
let sdk: SmartSpectraSDK | undefined
let started: Promise<void> | undefined
let stopping: Promise<void> | undefined
let requestId = 0

export const sdkSignals: Signals = {
  ready: false,
  source: null,
  validationCode: ValidationCode.kOk,
  get blinkCount() { return session.face.blinkCount },
  get eyesClosed() { return session.face.bothEyesClosed },
  get talking() { return session.face.talking },
  get expression() { return session.face.expression },
  get head() { return session.face.head },
  get headOffset() { return headOffset(session.face.head, session.baseline) },
  setBaseline: session.setBaseline
}

function resetSignals(): void {
  const video = sdkSignals.source as HTMLVideoElement | null
  if (video) {
    const stream = video.srcObject as MediaStream | null
    stream?.getTracks().forEach((track) => track.stop())
    video.pause()
    video.srcObject = null
    video.load()
  }
  session.reset(sdkSignals)
}

function clearSession(): void {
  resetSignals()
  sdk?.destroy()
  sdk = undefined
  started = undefined
}

async function connect(onCameraEnded: (manualRestart: boolean) => void, onCameraReady: () => void): Promise<void> {
  const apiKey = import.meta.env.RENDERER_VITE_PRESAGE_API_KEY
  const instance = new SmartSpectraSDK({
    apiKey,
    requestedMetrics: [...faceMetrics],
    enableTelemetry: false
  })
  sdk = instance
  let frame = DEFAULT_FRAME
  const isCurrent = () => sdk === instance && !stopping
  const endIfCurrent = (reason: string) => {
    if (!isCurrent()) return
    console.warn('[sdk] camera ended:', reason)
    onCameraEnded(false)
  }

  instance.on('processingStatus', (status) => {
    if (status === ProcessingStatus.kStopping) endIfCurrent('kStopping')
    if (status === ProcessingStatus.kError) endIfCurrent('kError')
  })

  instance.on('streamAvailable', (stream) => {
    if (!isCurrent()) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }
    const video = (sdkSignals.source as HTMLVideoElement | null) ?? document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    sdkSignals.source = video
    void video.play().catch(() => undefined)
    const track = stream.getVideoTracks()[0]
    track?.addEventListener('ended', () => endIfCurrent('track ended'), { once: true })
    const settings = track?.getSettings()
    frame = { w: settings?.width || DEFAULT_FRAME.w, h: settings?.height || DEFAULT_FRAME.h }
  })
  instance.on('validationStatus', (code) => {
    if (!isCurrent()) return
    sdkSignals.validationCode = code
  })
  instance.on('metrics', (buffer) => {
    if (!isCurrent()) return
    const face = decodeMetrics(buffer).face
    if (!face) return
    applyFace(session.face, face, frame)
    if (!sdkSignals.ready) {
      sdkSignals.ready = true
      onCameraReady()
    }
  })
  instance.on('error', (code) => {
    // The terminal reason can arrive after kStopping. The attempt owner filters stale callbacks.
    if (code === SmartSpectraErrorCode.kSustainedLowFrameRate) {
      onCameraEnded(true)
      return
    }
    if (!isCurrent()) return
    if (code === SmartSpectraErrorCode.kInputUnavailable || code === SmartSpectraErrorCode.kProcessingFailed) {
      endIfCurrent(`SDK error ${code}`)
    } else {
      console.warn('[sdk] error:', code)
    }
  })

  await instance.start()
}

export function startSdk(onCameraEnded: (manualRestart: boolean) => void, onCameraReady: () => void): Promise<void> {
  const id = ++requestId
  if (stopping) {
    const restart = () => id === requestId ? startSdk(onCameraEnded, onCameraReady) : undefined
    return stopping.then(restart, restart)
  }
  started ??= connect(onCameraEnded, onCameraReady).catch((error: unknown) => {
    clearSession()
    throw error
  })
  return started
}

export function stopSdk(): Promise<void> {
  requestId++
  if (stopping) return stopping
  if (!started) return Promise.resolve()

  resetSignals()
  stopping = started.catch(() => undefined)
    .then(() => sdk?.stop())
    .finally(() => {
      clearSession()
      stopping = undefined
    })
  return stopping
}
