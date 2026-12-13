import Phaser from 'phaser'

if (location.hash === '#probe') import('./probe')
else {
  const { Heist, Hud, Result, W, H } = await import('./scenes')
  const { Fitting } = await import('./fitting')
  const { Scan } = await import('./scan')
  const { startSignals } = await import('./signals')
  startSignals()
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: document.body,
    width: W,
    height: H,
    pixelArt: true,
    dom: { createContainer: true },
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 700 } } },
    backgroundColor: '#0e0b1a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [Scan, Fitting, Heist, Hud, Result]
  })
}
