import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProcessingStatus, SmartSpectraErrorCode } from '@smartspectra/node-sdk/renderer'
import { startSdk, stopSdk } from './sdk'

const on = vi.hoisted(() => vi.fn())
vi.mock('@smartspectra/node-sdk/renderer', () => ({
  ...require('@smartspectra/node-sdk/renderer'),
  SmartSpectraSDK: class {
    on = on
    async start() {}
    async stop() {}
    destroy() {}
  }
}))

vi.mock('./sim', () => ({ sim: {} }))

it.each([
  [SmartSpectraErrorCode.kInputUnavailable, 'camera'],
  [SmartSpectraErrorCode.kProcessingFailed, 'service'],
  [SmartSpectraErrorCode.kNetworkError, 'service']
])('requests automatic recovery for SDK error %i (%s)', async (code, reason) => {
    const ended = vi.fn()
    on.mockClear()
    try {
      await startSdk(ended, vi.fn())
      on.mock.calls.find(([event]) => event === 'error')![1](code)
      expect(ended).toHaveBeenCalledWith(reason)
    } finally {
      await stopSdk()
    }
})

it('connects only the latest request queued while stopping', async () => {
  await startSdk(vi.fn(), vi.fn())
  const stopping = stopSdk()
  on.mockClear()
  const stale = vi.fn(), latest = vi.fn()
  const first = startSdk(stale, vi.fn())
  const cancelled = stopSdk()
  const second = startSdk(latest, vi.fn())
  try {
    await Promise.all([stopping, first, cancelled, second])
    const errors = on.mock.calls.filter(([event]) => event === 'error')
    expect(errors).toHaveLength(1)
    errors[0][1](SmartSpectraErrorCode.kSustainedLowFrameRate)
    expect(stale).not.toHaveBeenCalled()
    expect(latest).toHaveBeenCalledWith('slow')
  } finally {
    await stopSdk()
  }
})

it('recovers automatically if a terminal status has no error details', async () => {
  vi.useFakeTimers()
  const ended = vi.fn()
  on.mockClear()
  try {
    await startSdk(ended, vi.fn())
    const status = on.mock.calls.find(([event]) => event === 'processingStatus')![1]
    status(ProcessingStatus.kStopping)
    status(ProcessingStatus.kError)
    await vi.runAllTimersAsync()
    expect(ended).toHaveBeenCalledExactlyOnceWith('service')
  } finally {
    await stopSdk()
    vi.useRealTimers()
  }
})

describe('camera recovery', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('window', { addEventListener: vi.fn(), setTimeout, clearTimeout })
    vi.stubGlobal('location', { hash: '' })
    vi.stubEnv('RENDERER_VITE_PRESAGE_API_KEY', 'mock')
    on.mockClear()
  })

  afterEach(async () => {
    await (await import('./index')).stopSignals()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.useRealTimers()
  })

  const attempts = () => on.mock.calls.filter(([event]) => event === 'error').length
  const listener = (name: string) => on.mock.calls.filter(([event]) => event === name).at(-1)![1]

  it.each([true, false])('retries a network end every 500 ms with no cap, retryable=%s', async (retryable) => {
    const { startSignals, camera, cameraAway } = await import('./index')
    startSignals()
    for (let attempt = 1; attempt <= 8; attempt++) {
      listener('error')(SmartSpectraErrorCode.kNetworkError, 'network', retryable)
      listener('processingStatus')(ProcessingStatus.kError)
      expect(camera.message).toBe('Reconnecting to the face service…')
      expect(cameraAway()).toBe(true)
      await vi.advanceTimersByTimeAsync(499)
      expect(attempts()).toBe(attempt)
      await vi.advanceTimersByTimeAsync(1)
      expect(attempts()).toBe(attempt + 1)
    }
  })

  it('clears the reconnect message when processing resumes before a face appears', async () => {
    const { startSignals, camera, signals } = await import('./index')
    startSignals()
    listener('error')(SmartSpectraErrorCode.kNetworkError, 'network', true)
    await vi.advanceTimersByTimeAsync(500)
    listener('processingStatus')(ProcessingStatus.kRunning)
    expect(signals.ready).toBe(false)
    expect(camera.message).toBe('')
  })

  it.each([undefined, ProcessingStatus.kStopping, ProcessingStatus.kError])(
    'waits for SPACE on sustained low frame rate (error 14) with prior status %s', async (prior) => {
      const { startSignals, camera, cameraAway, restartCamera } = await import('./index')
      startSignals()
      expect(cameraAway()).toBe(false)
      const interruptions = camera.interruptions
      if (prior !== undefined) {
        listener('processingStatus')(prior)
        await vi.advanceTimersByTimeAsync(1300)
        expect(camera.message).toBe('')
        expect(camera.interruptions).toBe(interruptions)
      }
      listener('error')(SmartSpectraErrorCode.kSustainedLowFrameRate)
      expect(vi.getTimerCount()).toBe(0)
      expect(camera.interruptions).toBe(interruptions + 1)
      listener('processingStatus')(ProcessingStatus.kStopping)
      listener('processingStatus')(ProcessingStatus.kError)
      await vi.advanceTimersByTimeAsync(10000)
      expect(camera.message).toBe('Camera too slow to read your face.\nAdd some light, then press SPACE.')
      expect(cameraAway()).toBe(true)
      expect(vi.getTimerCount()).toBe(0)
      expect(attempts()).toBe(1)
      const oldError = listener('error')
      restartCamera()
      oldError(SmartSpectraErrorCode.kSustainedLowFrameRate)
      expect(attempts()).toBe(2)
      expect(cameraAway()).toBe(false)
    }
  )
})
