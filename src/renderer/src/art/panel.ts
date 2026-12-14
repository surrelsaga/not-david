import type Phaser from 'phaser'
import { PAL } from './palette'

export function drawMuseumPanel(
  g: Phaser.GameObjects.Graphics, width: number, height: number,
  px: number, py: number, pw: number, ph: number
): void {
  // Dark museum stonework backdrop behind the panel.
  g.fillStyle(PAL.night0).fillRect(0, 0, width, height)
  g.fillStyle(PAL.night1)
  for (let row = 0; row < height; row += 16) {
    const shift = (row / 16) % 2 === 0 ? 0 : 16
    for (let col = -shift; col < width; col += 32) {
      g.fillRect(col + 1, row + 1, 30, 14)
    }
  }

  drawMuseumFrame(g, px, py, pw, ph)
}

export function drawMuseumFrame(g: Phaser.GameObjects.Graphics, px: number, py: number, pw: number, ph: number): void {
  g.fillStyle(PAL.night0).fillRect(px - 2, py - 2, pw + 4, ph + 4)
  g.fillStyle(PAL.night3).fillRect(px, py, pw, ph)
  g.fillStyle(PAL.night4).fillRect(px, py, pw, 1)
  g.fillRect(px, py, 1, ph)
  g.fillStyle(PAL.night1).fillRect(px + 2, py + 2, pw - 4, ph - 4)
  g.fillStyle(PAL.night0).fillRect(px + 2, py + ph - 3, pw - 4, 1)
  g.fillRect(px + pw - 3, py + 2, 1, ph - 4)

  // Gold corner studs on main panel.
  for (const [cx, cy] of [
    [px, py],
    [px + pw - 6, py],
    [px, py + ph - 6],
    [px + pw - 6, py + ph - 6]
  ]) {
    g.fillStyle(PAL.gold0).fillRect(cx, cy, 6, 6)
    g.fillStyle(PAL.gold1).fillRect(cx + 1, cy + 1, 4, 4)
    g.fillStyle(PAL.gold2).fillRect(cx + 1, cy + 1, 3, 3)
    g.fillStyle(PAL.gold3).fillRect(cx + 1, cy + 1, 1, 1)
  }
}
