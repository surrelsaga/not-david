import type Phaser from 'phaser'
import { stopSignals } from '../signals'
import { clearFace } from './texture'

export function endFaceSession(game: Phaser.Game): void {
  clearFace(game)
  void stopSignals().catch((error: unknown) => console.error('[sdk] stop failed', error))
}
