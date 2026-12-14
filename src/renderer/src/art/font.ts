const fontUrl = new URL('../assets/font/m5x7.ttf', import.meta.url).href

// m5x7 is a 16px pixel font: keep its on-screen size a multiple of 16 px so it stays crisp.
// Text sits in 480x270 layout units drawn at SCALE 3, so the layout sizes are 16/3 * n.
export const FONT = 'm5x7'

export async function loadFont(): Promise<void> {
  const face = new FontFace(FONT, `url(${fontUrl})`)
  document.fonts.add(await face.load())
}
