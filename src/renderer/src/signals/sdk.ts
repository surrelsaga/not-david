import { SmartSpectraSDK, ValidationCode, faceMetrics } from '@smartspectra/node-sdk/renderer'
import { decodeMetrics } from '@smartspectra/node-sdk/messages'
import { applyFace, createFaceState, headOffset } from './face'
import type { HeadPose, Signals } from './types'

const DEFAULT_FRAME = { w: 1280, h: 720 }
let faceState = createFaceState()
let baseline: HeadPose | null = null
let sdk: SmartSpectraSDK | undefined
let started: Promise<void> | undefined
let stopping: Promise<void> | undefined

export const sdkSignals: Signals = {
  ready: false,
  source: null,
  validationCode: ValidationCode.kOk,
  validationHint: '',
  get blinkCount() { return faceState.blinkCount },
  get talking() { return faceState.talking },
  get expression() { return faceState.expression },
  get head() { return faceState.head },
  get headOffset() { return headOffset(faceState.head, baseline) },
  setBaseline(pose) { baseline = { ...pose } }
}

function clearSession(): void {
  const video = sdkSignals.source as HTMLVideoElement | null
  if (video) {
    video.pause()
    video.srcObject = null
    sdkSignals.source = null
  }
  sdk?.destroy()
  sdk = undefined
  started = undefined
  faceState = createFaceState()
  baseline = null
  sdkSignals.ready = false
  sdkSignals.validationCode = ValidationCode.kOk
  sdkSignals.validationHint = ''
}

async function connect(): Promise<void> {
  const apiKey = import.meta.env.RENDERER_VITE_PRESAGE_API_KEY
  const instance = new SmartSpectraSDK({
    apiKey,
    requestedMetrics: [...faceMetrics],
    enableTelemetry: false
  })
  sdk = instance
  let frame = DEFAULT_FRAME

  instance.on('streamAvailable', (stream) => {
    const video = (sdkSignals.source as HTMLVideoElement | null) ?? document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    sdkSignals.source = video
    void video.play().catch(() => undefined)
    const settings = stream.getVideoTracks()[0]?.getSettings()
    frame = { w: settings?.width || DEFAULT_FRAME.w, h: settings?.height || DEFAULT_FRAME.h }
  })
  instance.on('validationStatus', (code, _timestamp, hint) => {
    sdkSignals.validationCode = code
    sdkSignals.validationHint = code === ValidationCode.kOk ? '' : hint
  })
  instance.on('metrics', (buffer) => {
    const face = decodeMetrics(buffer).face
    if (!face) return
    applyFace(faceState, face, frame)
    sdkSignals.ready = true
  })
  instance.on('error', (code, message) => {
    console.error('[sdk]', code, apiKey ? message.replaceAll(apiKey, '[redacted]') : message)
  })

  await instance.start()
}

export function startSdk(): Promise<void> {
  if (stopping) return stopping.then(startSdk)
  started ??= connect().catch((error: unknown) => {
    clearSession()
    throw error
  })
  return started
}

export function stopSdk(): Promise<void> {
  if (stopping) return stopping
  if (!started) return Promise.resolve()

  stopping = started.catch(() => undefined)
    .then(() => sdk?.stop())
    .finally(() => {
      clearSession()
      stopping = undefined
    })
  return stopping
}
