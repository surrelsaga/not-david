import { expect, it, vi } from 'vitest'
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

it.each([SmartSpectraErrorCode.kInputUnavailable, SmartSpectraErrorCode.kProcessingFailed])(
  'requests automatic recovery for SDK error %i', async (code) => {
    const ended = vi.fn()
    on.mockClear()
    try {
      await startSdk(ended, vi.fn())
      on.mock.calls.find(([event]) => event === 'error')![1](code)
      expect(ended).toHaveBeenCalledWith(false)
    } finally {
      await stopSdk()
    }
  }
)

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
    expect(latest).toHaveBeenCalledWith(true)
  } finally {
    await stopSdk()
  }
})

it.each([undefined, ProcessingStatus.kStopping, ProcessingStatus.kError])(
  'requires manual restart for sustained low frame rate with prior status %s', async (prior) => {
    vi.useFakeTimers()
    vi.stubGlobal('window', { addEventListener: vi.fn(), setTimeout, clearTimeout })
    vi.stubGlobal('location', { hash: '' })
    vi.stubEnv('RENDERER_VITE_PRESAGE_API_KEY', 'mock')
    on.mockClear()
    const { startSignals, stopSignals, camera, cameraAway, restartCamera } = await import('./index')
    try {
      startSignals()
      expect(cameraAway()).toBe(false)
      const interruptions = camera.interruptions
      const listener = (name: string) => on.mock.calls.find(([event]) => event === name)![1]
      if (prior !== undefined) {
        listener('processingStatus')(prior)
        expect(vi.getTimerCount()).toBe(1)
      }
      listener('error')(SmartSpectraErrorCode.kSustainedLowFrameRate)
      expect(camera.interruptions).toBe(interruptions + 1)
      listener('processingStatus')(ProcessingStatus.kStopping)
      listener('processingStatus')(ProcessingStatus.kError)
      await vi.advanceTimersByTimeAsync(10000)
      expect(camera.message).toBe('Camera too slow to read your face.\nAdd some light, then press SPACE.')
      expect(cameraAway()).toBe(true)
      expect(vi.getTimerCount()).toBe(0)
      const attempts = () => on.mock.calls.filter(([event]) => event === 'error').length
      expect(attempts()).toBe(1)
      const oldError = listener('error')
      restartCamera()
      oldError(SmartSpectraErrorCode.kSustainedLowFrameRate)
      expect(attempts()).toBe(2)
      expect(cameraAway()).toBe(false)
    } finally {
      await stopSignals()
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
      vi.useRealTimers()
    }
  }
)
