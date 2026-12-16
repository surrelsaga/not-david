import type Phaser from 'phaser'

export type ScanDestination = { next?: 'multiplayer' }

const mainKey = 'tutorial-done'
const multiplayerKey = 'multiplayer-tutorial-done'

export function tutorialDone(scene: Phaser.Scene, multiplayer = false): boolean {
  const key = multiplayer ? multiplayerKey : mainKey
  return !!scene.registry.get(key) || localStorage.getItem(key) === '1'
}

export function setTutorialDone(scene: Phaser.Scene, done: boolean, multiplayer = false): void {
  const key = multiplayer ? multiplayerKey : mainKey
  if (done) {
    scene.registry.set(key, true)
    if (!(import.meta.env.DEV && /sim|autoplay/.test(location.hash))) localStorage.setItem(key, '1')
  } else {
    scene.registry.remove(key)
    localStorage.removeItem(key)
    if (!multiplayer) setTutorialDone(scene, false, true)
  }
}

export function openMultiplayer(scene: Phaser.Scene): void {
  if (tutorialDone(scene, true)) scene.scene.start('Multiplayer', {})
  else scene.scene.start('Heist', { map: 'tutorialMp' })
}
