import Phaser from 'phaser'

class BootScene extends Phaser.Scene {
  create(): void {
    this.add.text(240, 135, 'STATUE HEIST', { fontFamily: 'monospace', fontSize: '16px', color: '#e8d9a8' }).setOrigin(0.5)
  }
}

if (location.hash === '#probe') import('./probe')
else new Phaser.Game({
  type: Phaser.AUTO,
  width: 480,
  height: 270,
  pixelArt: true,
  backgroundColor: '#0b0d14',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene]
})
