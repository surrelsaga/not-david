/** Owns the lifetime of each decoded face canvas. */
export class RemoteFaces<Canvas extends { width: number; height: number }> {
  private faces = new Map<string, { canvas: Canvas; receivedAt: number }>()

  constructor(private readonly removeTexture: (id: string) => void) {}

  set(id: string, canvas: Canvas, now: number): void {
    this.faces.set(id, { canvas, receivedAt: now })
  }

  get(id: string, now: number): Canvas | undefined {
    const face = this.faces.get(id)
    if (!face) return
    if (now - face.receivedAt < 2000) return face.canvas
    this.remove(id)
  }

  remove(id: string): void {
    const face = this.faces.get(id)
    if (!face) return
    this.faces.delete(id)
    this.removeTexture(id)
    face.canvas.width = face.canvas.height = 0
  }

  clear(): void {
    for (const id of this.faces.keys()) this.remove(id)
  }
}
