import type Phaser from 'phaser'
import { canAfford, DISTRACTIONS, priceFor, type Distraction } from '../../shared/distractions.mjs'
import { artKey } from './art/actors'
import { drawMuseumFrame } from './art/panel'
import { hex, PAL } from './art/palette'

export type ShopTarget = { id: string; name: string; busy: boolean; leader: boolean }
export const SHOP_BOARD = { x: 330, y: 23, width: 142, height: 28 }
export const LEADER_STAR = '★'
export const LEADER_STYLE = { fontFamily: 'sans-serif', color: hex(PAL.gold3) }
export const SHOP_PANEL = { x: 116, y: 86, width: 172, height: 133 }
export const SHOP_ROWS = { x: SHOP_PANEL.x + 8, y: 111, width: 156, height: 65 }

export function distractionShop(
  scene: Phaser.Scene, style: Phaser.Types.GameObjects.Text.TextStyle,
  coins: () => number, targets: () => ShopTarget[],
  send: (kind: Distraction, target: ShopTarget) => void,
  onPick: () => void, blocked: () => boolean
) {
  const panel = scene.add.container().setDepth(30).setVisible(false)
  const { x, y, width, height } = SHOP_PANEL
  const frame = scene.add.graphics()
  drawMuseumFrame(frame, x, y, width, height)
  const heading = scene.add.text(x + 9, y + 8, '', { ...style, color: hex(PAL.gold3) })
  const balance = scene.add.text(x + width - 9, y + 8, '', style).setOrigin(1, 0)
  const footer = scene.add.text(x + 9, y + height - 21, '', { ...style, color: hex(PAL.moon1) })
  panel.add([frame, heading, balance, footer])

  let choice: Distraction | undefined
  let selected = 0
  const close = () => panel.setVisible(false)
  const enabled = (i: number) => {
    const target = targets()[i]
    if (choice) return !!target && !target.busy && canAfford(coins(), choice, target.leader)
    return canAfford(coins(), DISTRACTIONS[i], targets().some(({ leader }) => leader))
  }
  const pick = (i: number) => {
    if (!panel.visible || blocked() || !enabled(i)) return
    if (!choice) {
      choice = DISTRACTIONS[i]
      selected = Math.max(0, targets().findIndex((_, i) => enabled(i)))
      onPick()
    } else {
      const target = targets()[i]
      send(choice, target)
      close()
    }
  }

  const rows = DISTRACTIONS.map((_, i) => {
    const top = SHOP_ROWS.y + i * 18
    const box = scene.add.rectangle(SHOP_ROWS.x, top, SHOP_ROWS.width, 16, PAL.night2).setOrigin(0)
      .setInteractive({ useHandCursor: true })
    box.on('pointerover', () => { if (enabled(i)) selected = i })
    box.on('pointerdown', () => pick(i))
    const label = scene.add.text(x + 37, top + 8, '', style).setOrigin(0, 0.5)
    const price = scene.add.text(x + width - 10, top + 8, '', style).setOrigin(1, 0.5)
    const icon = scene.add.image(x + 28, top + 8, artKey('distractionIcon', DISTRACTIONS[i]))
    const shortcut = scene.add.text(x + 12, top + 8, String(i + 1), style).setOrigin(0, 0.5)
    const star = scene.add.text(x + 28, top + 8, LEADER_STAR, { ...style, ...LEADER_STYLE }).setOrigin(0.5)
    panel.add([box, label, price, icon, shortcut, star])
    return { box, label, price, icon, shortcut, star }
  })
  const open = () => {
    if (blocked() || panel.visible) return
    choice = undefined
    selected = Math.max(0, DISTRACTIONS.findIndex((_, i) => enabled(i)))
    panel.setVisible(true)
  }
  const onKey = (event: KeyboardEvent) => {
    if (blocked() || !scene.sys.isActive()) return
    const key = event.key.toLowerCase()
    if (key === 'q' || panel.visible && /^(escape|enter|arrow(up|down|left|right)|[1-4])$/.test(key)) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (event.repeat) return
      if (key === 'q') { if (panel.visible) close(); else open() }
      else if (key === 'escape') close()
      else if (key === 'enter') pick(selected)
      else if (key.startsWith('arrow')) {
        const direction = key === 'arrowup' || key === 'arrowleft' ? -1 : 1
        for (let offset = 1; offset <= rows.length; offset++) {
          const next = (selected + direction * offset + rows.length) % rows.length
          if (enabled(next)) { selected = next; break }
        }
      } else pick(Number(key) - 1)
    }
  }
  window.addEventListener('keydown', onKey, true)
  scene.events.once('shutdown', () => window.removeEventListener('keydown', onKey, true))

  return {
    open, close,
    get isOpen() { return panel.visible },
    update() {
      if (!panel.visible) return
      heading.setText(choice ? 'Pick a thief' : 'Distractions')
      balance.setText(`${coins()} coins`)
      footer.setText(choice && !targets().length ? 'No thieves in the race.'
        : !choice && targets().some(({ leader }) => leader) ? 'Regular / leader price' : 'Arrows / Enter    Esc')
      if (!enabled(selected)) {
        const next = rows.findIndex((_, i) => enabled(i))
        if (next >= 0) selected = next
      }
      const thieves = targets()
      const hasLeader = thieves.some(({ leader }) => leader)
      rows.forEach(({ box, label, price, icon, shortcut, star }, i) => {
        const target = thieves[i]
        const kind = DISTRACTIONS[i]
        const allowed = enabled(i)
        const active = allowed && i === selected
        const visible = !choice || !!target
        const color = hex(active ? PAL.gold3 : allowed ? PAL.marble4 : PAL.marble1)
        box.setVisible(visible).setFillStyle(active ? PAL.night4 : PAL.night2)
        label.setVisible(visible).setX(x + (choice && !target?.leader ? 23 : 37)).setColor(color)
          .setText(choice ? target?.name ?? '' : kind[0].toUpperCase() + kind.slice(1))
        label.setScale(Math.min(1, (choice ? target?.leader ? 74 : 86 : 88) / Math.max(label.width, 1)))
        shortcut.setVisible(visible).setColor(color)
        const base = priceFor(choice ?? kind, false)
        const discount = priceFor(choice ?? kind, true)
        const amount = choice
          ? target?.leader ? `${discount} (${base})` : String(base)
          : hasLeader ? `${base} / ${discount}` : String(base)
        price.setVisible(visible).setColor(color).setText(choice && target?.busy ? 'busy' : amount)
        star.setVisible(!!choice && !!target?.leader)
        icon.setVisible(!choice).setAlpha(allowed ? 1 : 0.4)
      })
    }
  }
}
