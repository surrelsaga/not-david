import type Phaser from 'phaser'

const key = 'tutorial-done'

export function tutorialDone(scene: Phaser.Scene): boolean {
  return !!scene.registry.get(key) || localStorage.getItem(key) === '1'
}

export function setTutorialDone(scene: Phaser.Scene, done: boolean): void {
  if (done) {
    scene.registry.set(key, true)
    localStorage.setItem(key, '1')
  } else {
    scene.registry.remove(key)
    localStorage.removeItem(key)
  }
}
