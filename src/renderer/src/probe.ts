// M1 SDK probe: raw view of every face signal we plan to use, plus reaction-delay tests.
// Run with `npm run probe`. Not part of the game.
import { SmartSpectraSDK, faceMetrics, ValidationCode } from '@smartspectra/node-sdk/renderer'
import { decodeMetrics, presage } from '@smartspectra/node-sdk/messages'
import { applyEarBlink, applyFace, createEarBlinkState, createFaceState, eyeOpenness } from './signals/face'

const Expr = presage.smartspectra.ExpressionType
const codeName = Object.fromEntries(Object.entries(ValidationCode).map(([k, v]) => [v, k]))

document.body.innerHTML = `
<style>
  body { color:#e8d9a8; font:13px/1.4 monospace; padding:10px; box-sizing:border-box; overflow:auto }
  #wrap { position:relative; width:640px; height:360px; float:left; margin-right:12px; background:#111 }
  #wrap > * { position:absolute; inset:0; width:100%; height:100% }
  pre { margin:0 } #blink-test { margin-bottom:10px } #log { clear:both; height:260px; overflow:auto; border-top:1px solid #444; margin-top:10px }
</style>
<div id="wrap"><video id="v" autoplay muted playsinline></video><canvas id="c" width="640" height="360"></canvas></div>
<pre id="blink-test"></pre>
<pre id="stats">starting…</pre>
<pre id="log"></pre>`

const video = document.getElementById('v') as HTMLVideoElement
const ctx = (document.getElementById('c') as HTMLCanvasElement).getContext('2d')!
const statsEl = document.getElementById('stats')!
const blinkTestEl = document.getElementById('blink-test')!
const logEl = document.getElementById('log')!

const t0 = performance.now()
const log = (msg: string): void => {
  logEl.textContent = `${((performance.now() - t0) / 1000).toFixed(2)}s  ${msg}\n` + logEl.textContent!.slice(0, 20000)
}

const s = {
  status: 0, code: -1, hint: '', packets: 0, pps: 0, lagMs: NaN,
  blinks: 0, blinkOn: false, talking: false, expr: [] as [string, number][], points: [] as { x: number; y: number }[],
  stable: { blink: false, talk: false, expr: false, lm: false }
}
const gameFace = createFaceState()
const earBlink = createEarBlinkState()
// Reaction tests: press a key the instant you act; we log how long until the SDK reports it.
const pending: Record<string, number | undefined> = {}
const KEYS: Record<string, string> = { b: 'blink', t: 'talk', h: 'HAPPY', n: 'NEUTRAL', s: 'SURPRISE' }
addEventListener('keydown', (e) => {
  if (e.key === '0' && !e.repeat) {
    s.blinks = gameFace.blinkCount = earBlink.blinkCount = 0
    log('blink counters reset')
  }
  const what = KEYS[e.key]
  if (what) { pending[what] = performance.now(); log(`[test] ${what} armed`) }
})
const hit = (what: string): void => {
  const at = pending[what]
  if (at === undefined) return
  log(`[test] ${what} detected after ${Math.round(performance.now() - at)} ms`)
  pending[what] = undefined
}

const sdk = new SmartSpectraSDK({
  apiKey: import.meta.env.RENDERER_VITE_PRESAGE_API_KEY,
  requestedMetrics: [...faceMetrics],
  enableTelemetry: false
})

sdk.on('streamAvailable', (stream) => { video.srcObject = stream })
sdk.on('processingStatus', (st) => { s.status = st; log(`status ${st}`) })
sdk.on('error', (code, msg, retryable) => log(`ERROR ${code} ${msg} retryable=${retryable}`))
sdk.on('validationStatus', (code, _ts, hint) => {
  if (code !== s.code) log(`validation ${code} ${codeName[code] ?? ''} ${hint}`)
  s.code = code; s.hint = hint
})
sdk.on('metrics', (buf) => {
  s.packets++
  const face = decodeMetrics(buf).face
  if (!face) return
  const nowUs = Date.now() * 1000
  let newestUs = 0
  const seen = (ts: unknown): void => { newestUs = Math.max(newestUs, Number(ts ?? 0)) }

  for (const b of face.blinking ?? []) {
    seen(b.timestamp); s.stable.blink = !!b.stable
    console.log(`[blink] ts=${b.timestamp ?? 0} detected=${!!b.detected} stable=${!!b.stable}`)
    if (b.detected && !s.blinkOn) {
      s.blinks++
      log(`sdk raw blink #${s.blinks}`)
      hit('blink')
    }
    s.blinkOn = !!b.detected
  }
  const previousGameBlinks = gameFace.blinkCount
  applyFace(gameFace, face, { w: video.videoWidth || 1280, h: video.videoHeight || 720 })
  for (let count = previousGameBlinks + 1; count <= gameFace.blinkCount; count++) {
    log(`game blink #${count}`)
  }
  for (const entry of face.landmarks ?? []) {
    const previousEarBlinks = earBlink.blinkCount
    applyEarBlink(earBlink, eyeOpenness(entry.value), Number(entry.timestamp ?? NaN))
    if (earBlink.blinkCount > previousEarBlinks) log(`ear blink #${earBlink.blinkCount}`)
  }
  for (const t of face.talking ?? []) {
    seen(t.timestamp); s.stable.talk = !!t.stable
    if (t.detected && !s.talking) { log('talking on'); hit('talk') }
    if (!t.detected && s.talking) log('talking off')
    s.talking = !!t.detected
  }
  const e = face.expression?.at(-1)
  if (e) {
    seen(e.timestamp); s.stable.expr = !!e.stable
    s.expr = (e.scores ?? []).map((x) => [Expr[x.type ?? 0], x.confidence ?? 0] as [string, number]).sort((a, b) => b[1] - a[1])
    const top = s.expr[0]?.[0]
    if (top) hit(top)
  }
  const lm = face.landmarks?.at(-1)
  if (lm) { seen(lm.timestamp); s.stable.lm = !!lm.stable; s.points = (lm.value ?? []).map((p) => ({ x: p.x ?? 0, y: p.y ?? 0 })) }
  if (newestUs) s.lagMs = (nowUs - newestUs) / 1000
})

let lastPackets = 0
setInterval(() => { s.pps = s.packets - lastPackets; lastPackets = s.packets }, 1000)

function draw(): void {
  ctx.clearRect(0, 0, 640, 360)
  const vw = video.videoWidth || 1280, vh = video.videoHeight || 720
  const normalized = s.points.every((p) => p.x <= 1.5 && p.y <= 1.5)
  const sx = normalized ? 640 : 640 / vw, sy = normalized ? 360 : 360 / vh
  ctx.fillStyle = '#5f5'
  for (const p of s.points) ctx.fillRect(p.x * sx - 1, p.y * sy - 1, 2, 2)
  blinkTestEl.textContent = [
    `Blink test   sdk raw ${s.blinks}   game ${gameFace.blinkCount}   ear ${earBlink.blinkCount}`,
    `EAR ${earBlink.openness?.toFixed(3) ?? '-'}   baseline ${earBlink.baseline?.toFixed(3) ?? '-'}`,
    `SDK eyes ${s.blinkOn ? 'CLOSED' : 'open'}   stable=${s.stable.blink}   0 reset counts`
  ].join('\n')
  statsEl.textContent = [
    `status      ${s.status}  (3 = running)`,
    `validation  ${s.code} ${codeName[s.code] ?? ''}`,
    `hint        ${s.hint}`,
    `packets/s   ${s.pps}   lag ${isNaN(s.lagMs) ? '-' : s.lagMs.toFixed(0) + ' ms'} (wall clock - newest sample)`,
    `landmarks   ${s.points.length} pts ${normalized ? '(normalized)' : '(px)'}  stable=${s.stable.lm}`,
    `talking     ${s.talking}  stable=${s.stable.talk}`,
    `expression  stable=${s.stable.expr}`,
    ...s.expr.map(([n, c]) => `  ${n.padEnd(10)} ${c.toFixed(0).padStart(3)} ${'#'.repeat(Math.round(c / 4))}`),
    '',
    'tests: press the key the instant you act → log shows detection delay',
    '  B blink   T talk   H smile   N neutral   S surprise/scream'
  ].join('\n')
  requestAnimationFrame(draw)
}
draw()

sdk.start().then(() => log('started'), (err) => log(`start failed: ${err?.code} ${err?.message}`))
addEventListener('beforeunload', () => sdk.destroy())
