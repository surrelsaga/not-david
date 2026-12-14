import type Phaser from 'phaser'
import { drawMuseumFrame } from './art/panel'
import { PAL, hex } from './art/palette'

export type CoachTarget = { x: number; y: number; width: number; height: number }
export type CoachSide = 'above' | 'below' | 'right'

/** Draw a coach mark in HUD coordinates, with a clear window onto its target. */
export function coach(
  scene: Phaser.Scene, viewport: { width: number; height: number },
  text: string, style: Phaser.Types.GameObjects.Text.TextStyle, side: CoachSide
) {
  const layer = scene.add.container().setDepth(100)
  const g = scene.add.graphics()
  const copy = scene.add.text(0, 0, text, style)
  const next = scene.add.text(0, 0, 'SPACE', { ...style, color: hex(PAL.gold3) }).setOrigin(1, 1)
  layer.add([g, copy, next])
  const w = Math.max(100, Math.ceil(copy.width) + 24)
  const h = Math.ceil(copy.height + next.height) + 20
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
  const { width, height } = viewport

  return {
    destroy: () => layer.destroy(),
    draw(target: CoachTarget, time: number): void {
      const left = clamp(Math.floor(target.x) - 3, 0, width)
      const top = clamp(Math.floor(target.y) - 3, 0, height)
      const right = clamp(Math.ceil(target.x + target.width) + 3, 0, width)
      const bottom = clamp(Math.ceil(target.y + target.height) + 3, 0, height)
      const cx = (left + right) / 2
      const cy = (top + bottom) / 2
      const gap = 10
      const toRight = right + gap + w <= width - 6
      const beside = side === 'right' && (toRight || left - gap - w >= 6)
      const above = side === 'above' ? top > h + gap + 5 : bottom + gap + h > height - 5
      const x = beside ? (toRight ? right + gap : left - gap - w)
        : clamp(Math.round(cx - w / 2), 6, width - w - 6)
      const y = beside ? clamp(Math.round(cy - h / 2), 6, height - h - 6)
        : above ? top - gap - h : bottom + gap

      g.clear().fillStyle(PAL.night0, 0.74)
        .fillRect(0, 0, width, top).fillRect(0, bottom, width, height - bottom)
        .fillRect(0, top, left, bottom - top).fillRect(right, top, width - right, bottom - top)
      const alpha = 0.78 + Math.sin(time / 145) * 0.22
      g.lineStyle(1, PAL.gold3, alpha).strokeRect(left + 0.5, top + 0.5, right - left - 1, bottom - top - 1)
      drawMuseumFrame(g, x, y, w, h)
      g.fillStyle(PAL.gold2)
      if (beside) {
        const base = toRight ? x : x + w
        const center = clamp(cy, y + 12, y + h - 12)
        g.fillTriangle(base, center - 6, base, center + 6, toRight ? right + 1 : left - 1, cy)
      } else {
        const base = above ? y + h : y
        const center = clamp(cx, x + 12, x + w - 12)
        g.fillTriangle(center - 6, base, center + 6, base, cx, above ? top - 1 : bottom + 1)
      }
      g.fillStyle(PAL.gold3).fillTriangle(x + w - 14, y + h - 15, x + w - 14, y + h - 9, x + w - 9, y + h - 12)
      copy.setPosition(x + 12, y + 7)
      next.setPosition(x + w - 18, y + h - 6)
    }
  }
}
