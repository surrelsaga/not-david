import Phaser from 'phaser'

if (location.hash === '#probe') import('./probe')
else {
  const { Heist, Hud, Result, W, H, SCALE } = await import('./scenes')
  const { Fitting } = await import('./fitting')
  const { Scan } = await import('./scan')
  const { Title } = await import('./title')
  const { Story } = await import('./story')
  const { Away } = await import('./away')
  const { Settings } = await import('./settings')
  const { Multiplayer } = await import('./multiplayer')
  const { loadAudio } = await import('./audio')
  await (await import('./art/font')).loadFont()
  const directHeist = /(?:^#|[,&])(?:spawn=|tutorial(?:$|[,&]))/.test(location.hash) || import.meta.env.DEV && (location.hash.includes('autoplay') || /(?:^#|[,&])map=egypt(?:$|[,&])/.test(location.hash))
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
    callbacks: { postBoot: (game) => {
      // ponytail: Keep Phaser's animation loop alive if a frame throws.
      const step = game.step.bind(game)
      let nextLog = 0, suppressed = 0
      game.step = (time, delta) => {
        try { step(time, delta) } catch (error) {
          Object.assign(game.scene, { isProcessing: false })
          if (time < nextLog) { suppressed++; return }
          console.error('[game] Frame failed', error, { suppressed })
          nextLog = time + 1000
          suppressed = 0
        }
      }
      loadAudio(game)
      const keyboard = game.input.keyboard
      if (!keyboard) return
      const updateCapture = (event: FocusEvent) => {
        const focused = event.type === 'focusin' ? event.target : event.relatedTarget
        keyboard.preventDefault = !(focused instanceof HTMLInputElement) && keyboard.captures.length > 0
      }
      document.addEventListener('focusin', updateCapture)
      document.addEventListener('focusout', updateCapture)
      game.events.once('destroy', () => {
        document.removeEventListener('focusin', updateCapture)
        document.removeEventListener('focusout', updateCapture)
      })
    } },
    scene: [directHeist ? Heist : Title, ...(directHeist ? [Title] : [Heist]), Story, Scan, Fitting, Hud, Result, Settings, Away, Multiplayer]
  })
}
