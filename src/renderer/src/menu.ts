import type Phaser from 'phaser'
import { PAL, hex } from './art/palette'
import { playSound } from './audio'

export function onMenuKey(scene: Phaser.Scene, handler: (key: string) => void): void {
  const keyboard = scene.input.keyboard!
  const onKey = (event: KeyboardEvent) => {
    if (!event.repeat && scene.sys.isActive()) handler(event.key.toLowerCase())
  }
  keyboard.on('keydown', onKey)
  scene.events.once('shutdown', () => keyboard.off('keydown', onKey))
}

export function menuRows(
  scene: Phaser.Scene, x: number, y: number, width: number, height: number,
  rows: { label: string; action?: () => void; tag?: string }[],
  style: Phaser.Types.GameObjects.Text.TextStyle
) {
  let selected = rows.findIndex((row) => row.action)
  const views = rows.map((row, i) => {
    const cy = y + i * height
    const box = scene.add.rectangle(x, cy, width, height - 2, PAL.night2).setOrigin(0, 0.5)
    const marker = scene.add.triangle(x + 9, cy, 0, 0, 0, 6, 4, 3, PAL.gold3)
    const label = scene.add.text(x + 19, cy, row.label, style).setOrigin(0, 0.5)
    const tag = scene.add.text(x + width - 8, cy, row.tag ?? '', style).setOrigin(1, 0.5)
    if (row.action) box.setInteractive({ useHandCursor: true })
    box.on('pointerover', () => select(i))
      .on('pointerdown', () => { select(i); activate() })
    return { box, marker, label, tag }
  })
  const refresh = () => views.forEach(({ box, marker, label, tag }, i) => {
    box.setFillStyle(i === selected ? PAL.night3 : PAL.night2)
    marker.setVisible(i === selected)
    label.setColor(hex(i === selected ? PAL.gold3 : rows[i].action ? PAL.marble4 : PAL.marble2))
    tag.setColor(hex(PAL.marble2))
  })
  const select = (i: number, sound = true) => {
    if (i === selected) return
    selected = i
    refresh()
    if (sound) playSound(scene, 'ui', 0.22)
  }
  const activate = () => {
    playSound(scene, 'ui', 0.22)
    rows[selected].action?.()
  }
  refresh()
  return {
    select,
    get selected() { return selected },
    activate,
    move(direction: number) {
      let next = selected
      do { next = (next + direction + rows.length) % rows.length } while (!rows[next].action)
      select(next)
    },
    setAction(i: number, action: () => void) {
      if (rows[i].action) return
      rows[i].action = action
      views[i].box.setInteractive({ useHandCursor: true })
      refresh()
    },
    setLabel(i: number, label: string) { views[i].label.setText(label) },
    setTag(i: number, tag: string) { views[i].tag.setText(tag) }
  }
}
