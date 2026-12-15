import Phaser from 'phaser'

if (location.hash === '#probe') import('./probe')
else {
  const { Heist, Hud, Result, W, H, SCALE } = await import('./scenes')
  const { Fitting } = await import('./fitting')
  const { Scan } = await import('./scan')
  const { Title } = await import('./title')
  const { Story } = await import('./story')
  const { Settings } = await import('./settings')
  const { Multiplayer } = await import('./multiplayer')
  const { loadAudio } = await import('./audio')
  await (await import('./art/font')).loadFont()
  const directHeist = /(?:^#|[,&])(?:spawn=|tutorial(?:$|[,&]))/.test(location.hash) || import.meta.env.DEV && location.hash.includes('autoplay')
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: document.body,
    width: W * SCALE,
    height: H * SCALE,
    pixelArt: true,
    dom: { createContainer: true },
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 700 } } },
    backgroundColor: '#0e0b1a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    callbacks: { postBoot: loadAudio },
    scene: [directHeist ? Heist : Title, ...(directHeist ? [Title] : [Heist]), Story, Scan, Fitting, Hud, Result, Settings, Multiplayer]
  })
}
