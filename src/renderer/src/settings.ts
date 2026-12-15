import Phaser from 'phaser'
import { drawMuseumFrame } from './art/panel'
import { PAL } from './art/palette'
import { getVolume, isMuted, playSound, setVolume, toggleMute } from './audio'
import { Heist, W, H, SCALE } from './scenes'
import { menuRows, onMenuKey } from './menu'
import { uiText } from './title'
import { fliesEnabled, toggleFlies } from './distraction-view'
import { setTutorialDone } from './tutorial-progress'
import { endFaceSession } from './face/session'
import { startSignals } from './signals'
import { faceChoiceLabel, shareFaceKey } from './multiplayer'

export class Settings extends Phaser.Scene {
  constructor() { super('Settings') }

  create({ from }: { from: 'Title' | 'Heist' }): void {
    this.scene.bringToTop()
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    const heist = from === 'Heist' ? this.scene.get('Heist') as Heist : undefined
    const inMatch = !!heist?.match
    this.add.rectangle(0, 0, W, H, PAL.night0, 0.67).setOrigin(0)
    drawMuseumFrame(this.add.graphics(), 95, 43, 290, 204)
    this.add.text(115, 54, 'Settings', uiText(6, PAL.gold3))

    let replay = false
    const close = () => {
      if (inMatch) {
        heist!.input.keyboard!.resetKeys()
        this.scene.stop()
        return
      }
      if (from === 'Heist' && replay) {
        const returnToMultiplayer = heist?.returnToMultiplayer || heist?.isMpTutorial
        this.scene.stop('Hud')
        this.scene.stop('Heist')
        if (heist?.isMpTutorial) startSignals(() => endFaceSession(this.game))
        this.scene.start('Heist', { map: 'tutorial', returnToMultiplayer })
        return
      }
      if (from === 'Heist') {
        const heist = this.scene.get('Heist') as Heist
        heist.resumeAfterSettings()
        this.scene.resume('Hud')
      }
      this.scene.resume(from)
      this.scene.stop()
    }
    const quitToTitle = () => {
      this.scene.stop('Hud')
      this.scene.stop('Heist')
      this.scene.start('Title')
    }

    const menu = menuRows(this, 111, 99, 258, 24, [
      { label: 'Volume', action: () => changeVolume(10) },
      { label: 'Sound', action: () => { toggleMute(this); refresh() } },
      { label: 'Fly distraction', action: () => { toggleFlies(); refresh() } },
      ...(inMatch ? [
        { label: faceChoiceLabel(this), action: () => {
          const shared = !this.registry.get(shareFaceKey)
          this.registry.set(shareFaceKey, shared)
          if (!shared) heist!.match!.hideFace()
          menu.setLabel(3, faceChoiceLabel(this))
        } },
        { label: 'Leave room', action: () => heist!.exitMatch(true) }
      ] : [
        { label: 'Replay tutorial', action: () => {
          setTutorialDone(this, false)
          for (const key of Object.keys(this.registry.getAll())) {
            if (key.startsWith('coach-seen-')) this.registry.remove(key)
          }
          replay = true
          menu.setLabel(3, 'Replay tutorial  On')
        } },
        ...(from === 'Heist' ? [{ label: 'Quit to title', action: quitToTitle }] : [])
      ]),
      { label: 'Back', tag: 'Esc', action: close }
    ], uiText(3))
    const sliderX = 240, sliderWidth = 84
    this.add.rectangle(sliderX, 99, sliderWidth, 8, PAL.night0).setOrigin(0, 0.5)
      .setStrokeStyle(1, PAL.night5)
    const fill = this.add.rectangle(sliderX + 1, 99, 0, 4, PAL.gold2).setOrigin(0, 0.5)
    const knob = this.add.rectangle(sliderX + 1, 99, 4, 10, PAL.gold3)
    const percent = this.add.text(361, 99, '', uiText(3, PAL.gold3)).setOrigin(1, 0.5)
    const slider = this.add.zone(sliderX - 4, 99, sliderWidth + 8, 20).setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true, draggable: true })
    const refresh = () => {
      const volume = getVolume(this)
      fill.setSize(Math.round((sliderWidth - 2) * volume / 100), 4)
      knob.x = sliderX + 1 + fill.width
      percent.setText(String(volume))
      menu.setLabel(2, fliesEnabled() ? 'Fly distraction  On' : 'Fly distraction  Off')
      menu.setLabel(1, isMuted(this) ? 'Sound  Off' : 'Sound  On')
    }
    const changeVolume = (delta: number) => {
      setVolume(this, getVolume(this) + delta)
      refresh()
      playSound(this, 'ui', 0.22)
    }
    const setFromPointer = (pointer: Phaser.Input.Pointer) => {
      menu.select(0)
      setVolume(this, 100 * (pointer.worldX - sliderX) / sliderWidth)
      refresh()
    }
    slider.on('pointerdown', setFromPointer).on('drag', setFromPointer)
    refresh()

    onMenuKey(this, (key) => {
      if (key === 'escape') close()
      if (key === 'm') { toggleMute(this); refresh() }
      if (key === 'arrowup' || key === 'w') menu.move(-1)
      if (key === 'arrowdown' || key === 's') menu.move(1)
      if (key === 'enter' || key === ' ') menu.activate()
      if (key === 'arrowleft' || key === 'arrowright') {
        if (menu.selected === 0) changeVolume(key === 'arrowleft' ? -10 : 10)
        if (menu.selected === 1) { toggleMute(this); refresh() }
      }
    })
  }
}
