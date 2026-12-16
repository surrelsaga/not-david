import Phaser from 'phaser'
import { artKey } from './art/actors'
import { drawMuseumFrame, drawMuseumPanel } from './art/panel'
import { PAL } from './art/palette'
import { playSound } from './audio'
import { onMenuKey } from './menu'
import { W, H, SCALE } from './scenes'
import { uiText } from './title'

const slides = [
  'Midnight. The Grand Museum\nof Very Serious Art.',
  'Every night the guards count the statues.\nThey never get the same number.',
  'Tonight they hung the Golden Painting.\nPriceless. Also a bit ugly.',
  "You can't fight. You can't run fast.\nBut you have one talent…",
  'You can stand VERY still.',
  "The rules: don't move, don't blink, don't talk.\nAnd make the face on the sign.",
  'Steal the painting. Bring it out.\nGood luck, thief. The guards are already bored.'
]

export class Story extends Phaser.Scene {
  private page = 0
  private age = 0
  private visible = 0
  private card!: Phaser.GameObjects.Container
  private copy!: Phaser.GameObjects.Text
  private animateArt!: (age: number) => void
  private dots!: Phaser.GameObjects.Rectangle[]

  constructor() { super('Story') }

  create(): void {
    this.cameras.main.setOrigin(0).setZoom(SCALE)
    drawMuseumPanel(this.add.graphics(), W, H, 30, 22, 420, 225)
    this.dots = slides.map((_, i) => this.add.rectangle(213 + i * 9, 228, 4, 4, PAL.night5))
    const next = this.add.text(429, 228, 'SPACE  ▸', uiText(3, PAL.gold3)).setOrigin(1, 0.5)
    const skip = this.add.text(51, 228, 'Tab / Esc  Skip', uiText(2, PAL.moon1)).setOrigin(0, 0.5)
    next.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.next())
    skip.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.leave())
    onMenuKey(this, (key) => {
      if (key === 'tab' || key === 'escape') this.leave()
      if (key === ' ' || key === 'enter') this.next()
    })
    this.show(0)
  }

  update(_time: number, delta: number): void {
    this.age += delta
    const progress = Math.min(1, this.age / 250)
    this.card.setAlpha(progress).setX(Math.round(18 * (1 - progress) ** 2))
    this.animateArt(this.age)
    const count = Math.min(slides[this.page].length, Math.floor((this.age - 110) / 19))
    if (count > this.visible) this.reveal(count)
  }

  private reveal(count: number): void {
    this.visible = count
    this.copy.setText(slides[this.page].slice(0, count))
  }

  private leave(): void { this.scene.start('Scan', {}) }

  private next(): void {
    playSound(this, 'ui', 0.22)
    if (this.visible < slides[this.page].length) this.reveal(slides[this.page].length)
    else if (this.page + 1 < slides.length) this.show(this.page + 1)
    else this.leave()
  }

  private show(page: number): void {
    this.card?.destroy()
    this.page = page
    this.age = this.visible = 0
    this.card = this.add.container(18, 0).setAlpha(0)
    this.dots.forEach((dot, i) => dot.setFillStyle(i === page ? PAL.gold3 : PAL.night5))
    const frame = this.add.graphics()
    drawMuseumFrame(frame, 128, 40, 224, 108)
    this.card.add(frame)
    this.drawArt()
    this.copy = this.add.text(240, 161, '', { ...uiText(4), align: 'center' }).setOrigin(0.5, 0)
    this.card.add(this.copy)
  }

  private drawArt(): void {
    const art = this.add.graphics()
    this.card.add(art)
    const sprite = (x: number, y: number, set: string, frame?: string, scale = 2) => {
      const item = this.add.image(x, y, artKey(set, frame)).setScale(scale)
      this.card.add(item)
      return item
    }
    const label = (x: number, y: number, copy: string) => {
      const text = this.add.text(x, y, copy, uiText(4, PAL.gold3)).setOrigin(0.5)
      this.card.add(text)
      return text
    }
    const floor = () => art.fillStyle(PAL.night4).fillRect(151, 128, 178, 2)
    const bob = (time: number) => Math.round(Math.sin(time / 250))
    switch (this.page) {
      case 0: {
        const moon = this.add.graphics().fillStyle(PAL.moon1).fillRect(278, 54, 14, 14)
          .fillRect(281, 51, 8, 20).fillRect(275, 57, 20, 8)
          .fillStyle(PAL.night1).fillRect(285, 50, 11, 9)
        this.card.add(moon)
        art.fillStyle(PAL.night3).fillTriangle(181, 88, 237, 59, 295, 88)
          .fillRect(181, 89, 114, 5).fillRect(177, 123, 121, 6)
        for (const x of [188, 213, 253, 278]) {
          art.fillStyle(PAL.marble1).fillRect(x, 95, 9, 27)
            .fillStyle(PAL.marble2).fillRect(x, 95, 2, 27)
        }
        art.fillStyle(PAL.night2).fillRect(229, 98, 16, 24)
        this.animateArt = (time) => moon.setY(bob(time))
        break
      }
      case 1: {
        floor()
        sprite(209, 96, 'guard', 'stand')
        const count = label(276, 95, '1  2  4…')
        const question = label(236, 65, '?')
        this.animateArt = (time) => {
          count.setText(['1', '1  2', '1  2  4…'][Math.min(2, Math.floor(time / 370))])
          question.setY(65 + bob(time))
        }
        break
      }
      case 2: {
        const painting = sprite(240, 94, 'goldenPainting', undefined, 2)
        const stars = [[202, 81], [274, 108], [281, 70]].map(([x, y]) => label(x, y, '+'))
        this.animateArt = (time) => {
          painting.setY(94 + bob(time))
          stars.forEach((star, i) => star.setAlpha(0.28 + 0.72 * Math.abs(Math.sin(time / 410 + i))))
        }
        break
      }
      case 3:
      case 4: {
        const still = this.page === 4
        if (still) sprite(230, 126, 'plinth')
        const body = sprite(230, still ? 96 : 104, 'thief', 'idle')
        const face = sprite(230, body.y - 23, 'plaqueFaces', 'neutral')
        const hat = sprite(230, body.y - 30, 'beanie')
        if (still) {
          const guard = sprite(320, 98, 'guard', 'walk0').setFlipX(true)
          this.animateArt = (time) => {
            const stone = time >= 540
            body.setTexture(artKey(stone ? 'statue' : 'thief', 'idle'))
            hat.setVisible(!stone)
            face.setTint(stone ? PAL.marble2 : 0xffffff)
            guard.setX(320 - Math.floor(time / 24) % 148)
              .setTexture(artKey('guard', Math.floor(time / 140) % 2 ? 'walk1' : 'walk0'))
          }
        } else {
          floor()
          const hands = this.add.graphics()
          this.card.add(hands)
          const shrug = label(268, 87, '?')
          this.animateArt = (time) => {
            const lift = bob(time)
            body.setY(104 + lift)
            face.setY(81 + lift)
            hat.setY(74 + lift)
            hands.clear().fillStyle(PAL.night5)
              .fillRect(215, 98 + lift, 6, 3).fillRect(239, 98 + lift, 6, 3)
              .fillStyle(PAL.marble2).fillRect(213, 96 + lift, 3, 3).fillRect(244, 96 + lift, 3, 3)
            shrug.setX(268 + lift)
          }
        }
        break
      }
      case 5: {
        const icons = ['eye', 'speech', 'face'].map((icon, i) => sprite(181 + i * 59, 94, 'icon', icon, 4))
        this.animateArt = (time) => icons.forEach((icon, i) => {
          const progress = Phaser.Math.Clamp((time - i * 290) / 200, 0, 1)
          icon.setAlpha(progress).setY(94 + Math.round(7 * (1 - progress)))
        })
        break
      }
      case 6: {
        floor()
        sprite(217, 98, 'guard', 'stand')
        const yawn = label(251, 68, 'z')
        sprite(287, 95, 'goldenPainting')
        this.animateArt = (time) => yawn.setText(time % 1300 < 650 ? 'z' : 'z z').setY(68 + bob(time))
        break
      }
    }
  }
}
