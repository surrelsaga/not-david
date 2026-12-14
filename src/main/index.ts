import { app, BrowserWindow, session } from 'electron'
import { join } from 'node:path'

async function createWindow(): Promise<void> {
  if (app.isPackaged && process.platform === 'darwin' && process.arch === 'arm64' && !process.env.SMARTSPECTRA_CAPI_PATH) {
    // Koffi passes this path to dlopen, which needs the real file and its adjacent dylibs.
    process.env.SMARTSPECTRA_CAPI_PATH = join(
      process.resourcesPath,
      'app.asar.unpacked/node_modules/@smartspectra/node-sdk-darwin-arm64/libsmartspectra_capi.dylib'
    )
  }
  const { bindSmartSpectraIpc } = await import('@smartspectra/node-sdk/main')
  const hash = process.env.PROBE ? 'probe' : (process.env.HASH ?? '') // HASH: dev-only, e.g. spawn=1448,608
  const win = new BrowserWindow({
    width: 1440,
    height: 810, // 3x the 480x270 base
    backgroundColor: '#000000',
    title: 'Statue Heist',
    webPreferences: {
      preload: require.resolve('@smartspectra/node-sdk/preload'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: !hash.includes('autoplay')
    }
  })
  bindSmartSpectraIpc(win)
  if (process.env.ELECTRON_RENDERER_URL) win.webContents.on('console-message', (e) => console.log('[renderer]', e.message))
  // Dev only, so the agent can check visuals without a person at the keyboard:
  //   SHOT=/dir/name  SHOT_MS=3000,6000      -> /dir/name-3000.png, /dir/name-6000.png
  //   KEYS="0:Right:down,1500:Right:up,..."   -> scripted key presses (ms:keyCode:down|up)
  if (process.env.SHOT) for (const ms of (process.env.SHOT_MS ?? '3000').split(',')) {
    setTimeout(async () => require('node:fs').writeFileSync(`${process.env.SHOT}-${ms}.png`, (await win.webContents.capturePage()).toPNG()), Number(ms))
  }
  for (const k of process.env.KEYS?.split(',') ?? []) {
    const [ms, keyCode, dir] = k.split(':')
    setTimeout(() => win.webContents.sendInputEvent({ type: dir === 'up' ? 'keyUp' : 'keyDown', keyCode }), Number(ms))
  }
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(`${process.env.ELECTRON_RENDERER_URL}#${hash}`)
  else win.loadFile(join(__dirname, '../renderer/index.html'), { hash })
}

app.whenReady().then(() => {
  // Camera only, and only for our own page.
  const devUrl = process.env.ELECTRON_RENDERER_URL
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    const url = details?.requestingUrl || wc?.getURL() || ''
    callback(permission === 'media' && (url.startsWith('file://') || (!!devUrl && url.startsWith(devUrl))))
  })
  return createWindow()
})
app.on('window-all-closed', () => app.quit())
