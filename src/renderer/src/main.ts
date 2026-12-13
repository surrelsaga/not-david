import Phaser from 'phaser'

if (location.hash === '#probe') import('./probe')
else {
  const { Heist, Hud, Result, W, H } = await import('./scenes')
  new Phaser.Game({
    type: Phaser.AUTO,
    width: W,
    height: H,
    pixelArt: true,
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 700 } } },
    backgroundColor: '#0e0b1a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [Heist, Hud, Result]
  })
}
