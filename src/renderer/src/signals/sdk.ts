import { SmartSpectraSDK, ProcessingStatus, ValidationCode, faceMetrics } from '@smartspectra/node-sdk/renderer'
import { decodeMetrics } from '@smartspectra/node-sdk/messages'
import { applyFace, headOffset } from './face'
import { createSignalSession } from './session'
import type { Signals } from './types'

const DEFAULT_FRAME = { w: 1280, h: 720 }
const session = createSignalSession()
let sdk: SmartSpectraSDK | undefined
let started: Promise<void> | undefined
let stopping: Promise<void> | undefined
let requested = false

export const sdkSignals: Signals = {
  ready: false,
  source: null,
  validationCode: ValidationCode.kOk,
  validationHint: '',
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

async function connect(onCameraEnded: () => void): Promise<void> {
  const apiKey = import.meta.env.RENDERER_VITE_PRESAGE_API_KEY
  const instance = new SmartSpectraSDK({
    apiKey,
    requestedMetrics: [...faceMetrics],
    enableTelemetry: false
  })
  sdk = instance
  let frame = DEFAULT_FRAME
  let cancelled = false
  const endIfCurrent = () => {
    if (sdk === instance && !stopping) onCameraEnded()
  }

  instance.on('processingStatus', (status) => {
    if (status === ProcessingStatus.kStopping || status === ProcessingStatus.kError) endIfCurrent()
  })

  instance.on('streamAvailable', (stream) => {
    if (stopping) {
      cancelled = true
      instance.destroy()
      sdk = undefined
      return
    }
    const video = (sdkSignals.source as HTMLVideoElement | null) ?? document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    sdkSignals.source = video
    void video.play().catch(() => undefined)
    const track = stream.getVideoTracks()[0]
    track?.addEventListener('ended', endIfCurrent, { once: true })
    const settings = track?.getSettings()
    frame = { w: settings?.width || DEFAULT_FRAME.w, h: settings?.height || DEFAULT_FRAME.h }
  })
  instance.on('validationStatus', (code, _timestamp, hint) => {
    if (stopping) return
    sdkSignals.validationCode = code
    sdkSignals.validationHint = code === ValidationCode.kOk ? '' : hint
  })
  instance.on('metrics', (buffer) => {
    if (stopping) return
    const face = decodeMetrics(buffer).face
    if (!face) return
    applyFace(session.face, face, frame)
    sdkSignals.ready = true
  })
  instance.on('error', (code, message) => {
    console.error('[sdk]', code, apiKey ? message.replaceAll(apiKey, '[redacted]') : message)
  })

  try {
    await instance.start()
  } catch (error) {
    if (!cancelled) throw error
  }
}

export function startSdk(onCameraEnded: () => void): Promise<void> {
  requested = true
  if (stopping) {
    const restart = () => requested ? startSdk(onCameraEnded) : undefined
    return stopping.then(restart, restart)
  }
  started ??= connect(onCameraEnded).catch((error: unknown) => {
    clearSession()
    throw error
  })
  return started
}

export function stopSdk(): Promise<void> {
  requested = false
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
