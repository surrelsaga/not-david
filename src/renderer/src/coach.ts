import type Phaser from 'phaser'
import { PAL, hex } from './art/palette'

export type CoachTarget = { x: number; y: number; width: number; height: number }
export type CoachSide = 'above' | 'below' | 'right'

export const spotlightAlpha = (time: number): number => 0.78 + Math.sin(time / 145) * 0.22

/** Draw a coach mark in HUD coordinates, optionally spotlighting a target. */
export function coach(
  scene: Phaser.Scene, viewport: { width: number; height: number },
  text: string, style: Phaser.Types.GameObjects.Text.TextStyle, step?: string
) {
  const layer = scene.add.container().setDepth(100)
  const g = scene.add.graphics()
  const copy = scene.add.text(0, 0, text, style)
  const labelStyle = { ...style, color: hex(PAL.gold3) }
  const next = scene.add.text(0, 0, 'SPACE', labelStyle).setOrigin(1, 0)
  const tag = step ? scene.add.text(0, 0, step, labelStyle) : undefined
  layer.add([g, copy, next])
  if (tag) layer.add(tag)
  const w = Math.ceil(Math.max(64, copy.width + 12, next.width + (tag?.width ?? 0) + 20))
  const h = Math.ceil(copy.height + next.height) + 8
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
  const { width, height } = viewport

  const drawBubble = (x: number, y: number): void => {
    g.fillStyle(PAL.night3).fillRect(x, y, w, h)
    g.fillStyle(PAL.night1).fillRect(x + 1, y + 1, w - 2, h - 2)
    g.fillStyle(PAL.gold2)
    for (const cornerX of [x, x + w - 2]) {
      g.fillRect(cornerX, y, 2, 2).fillRect(cornerX, y + h - 2, 2, 2)
    }
    const footer = y + h - next.height - 3
    copy.setPosition(x + 6, y + 3)
    next.setPosition(x + w - 6, footer)
    tag?.setPosition(x + 6, footer)
  }

  return {
    destroy: () => layer.destroy(),
    draw(time: number, target?: CoachTarget, side?: CoachSide): void {
      g.clear().fillStyle(PAL.night0, 0.74)
      if (!target) {
        g.fillRect(0, 0, width, height)
        drawBubble(Math.round((width - w) / 2), Math.round((height - h) / 2))
        return
      }
      const left = clamp(Math.floor(target.x) - 3, 0, width)
      const top = clamp(Math.floor(target.y) - 3, 0, height)
      const right = clamp(Math.ceil(target.x + target.width) + 3, 0, width)
      const bottom = clamp(Math.ceil(target.y + target.height) + 3, 0, height)
      const cx = (left + right) / 2
      const cy = (top + bottom) / 2
      const gap = 6
      const toRight = right + gap + w <= width - 6
      const beside = side === 'right' && (toRight || left - gap - w >= 6)
      const above = side === 'above' ? top > h + gap + 5 : bottom + gap + h > height - 5
      const x = beside ? (toRight ? right + gap : left - gap - w)
        : clamp(Math.round(cx - w / 2), 6, width - w - 6)
      const y = beside ? clamp(Math.round(cy - h / 2), 6, height - h - 6)
        : above ? top - gap - h : bottom + gap

      g.fillRect(0, 0, width, top).fillRect(0, bottom, width, height - bottom)
        .fillRect(0, top, left, bottom - top).fillRect(right, top, width - right, bottom - top)
      g.lineStyle(1, PAL.gold3, spotlightAlpha(time)).strokeRect(left + 0.5, top + 0.5, right - left - 1, bottom - top - 1)
      drawBubble(x, y)
      g.fillStyle(PAL.gold2)
      if (beside) {
        const base = toRight ? x : x + w
        const center = clamp(cy, y + 6, y + h - 6)
        g.fillTriangle(base, center - 3, base, center + 3, toRight ? right + 1 : left - 1, cy)
      } else {
        const base = above ? y + h : y
        const center = clamp(cx, x + 6, x + w - 6)
        g.fillTriangle(center - 3, base, center + 3, base, cx, above ? top - 1 : bottom + 1)
      }
    }
  }
}
