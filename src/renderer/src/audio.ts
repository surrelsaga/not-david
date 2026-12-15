import type Phaser from 'phaser'

const volumeKey = 'heist-volume'
const muteKey = 'heist-muted'
const defaultVolume = 75

export function loadAudio(game: Phaser.Game): void {
  const saved = localStorage.getItem(volumeKey)
  const volume = saved === null ? defaultVolume : Number(saved)
  const level = Number.isFinite(volume) ? Math.max(0, Math.min(100, volume)) : defaultVolume
  const muted = localStorage.getItem(muteKey) === 'true'
  game.registry.set(volumeKey, level)
  game.registry.set(muteKey, muted)
  game.sound.volume = level / 100
  game.sound.mute = muted
}

function volumeStep(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value / 10) * 10))
}

export function getVolume(scene: Phaser.Scene): number {
  return scene.registry.get(volumeKey) ?? defaultVolume
}

export function isMuted(scene: Phaser.Scene): boolean {
  return scene.registry.get(muteKey) ?? false
}

export function setVolume(scene: Phaser.Scene, value: number): void {
  const volume = volumeStep(value)
  scene.registry.set(volumeKey, volume)
  scene.sound.volume = volume / 100
  localStorage.setItem(volumeKey, String(volume))
}

export function toggleMute(scene: Phaser.Scene): void {
  const muted = !isMuted(scene)
  scene.registry.set(muteKey, muted)
  scene.sound.mute = muted
  localStorage.setItem(muteKey, String(muted))
}

export function playSound(scene: Phaser.Scene, key: string, volume: number, detune = 0): void {
  if (!scene.sound.locked && !isMuted(scene) && scene.cache.audio.exists(key)) {
    scene.sound.play(key, { volume, loop: false, detune })
  }
}
