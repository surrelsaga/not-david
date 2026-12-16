import { app, BrowserWindow, dialog, session } from 'electron'
import { join } from 'node:path'

async function createWindow(): Promise<void> {
  // Packaged: koffi/LoadLibrary need the real file in app.asar.unpacked, not the path inside app.asar.
  const nativeDir = ({ 'darwin-arm64': 'node-sdk-darwin-arm64', 'win32-x64': 'node-sdk-win32-x64' } as Record<string, string>)[`${process.platform}-${process.arch}`]
  if (app.isPackaged && nativeDir && !process.env.SMARTSPECTRA_CAPI_PATH) {
    const dir = join(process.resourcesPath, 'app.asar.unpacked/node_modules/@smartspectra', nativeDir)
    process.env.SMARTSPECTRA_CAPI_PATH = join(dir, process.platform === 'win32' ? 'smartspectra_capi.dll' : 'libsmartspectra_capi.dylib')
    // Windows finds smartspectra.dll, OpenCV and Vulkan beside the shim through PATH.
    if (process.platform === 'win32') process.env.PATH = `${dir};${process.env.PATH ?? ''}`
  }
  // Never fail silently: without this a native load error left a running process with no window.
  let bindSmartSpectraIpc: ((w: BrowserWindow) => void) | undefined
  try {
    ;({ bindSmartSpectraIpc } = await import('@smartspectra/node-sdk/main'))
  } catch (e) {
    dialog.showErrorBox(
      'Not David: face reader failed to load',
      `${e instanceof Error ? e.message : String(e)}\n\nOn Windows, install the Microsoft Visual C++ 2015-2022 Redistributable (x64) and restart the game.`
    )
  }
  const hash = app.isPackaged ? '' : process.env.PROBE ? 'probe' : (process.env.HASH ?? '') // e.g. sim,spawn=216,608
  const screenshot = app.isPackaged ? undefined : process.env.SHOT
  const win = new BrowserWindow({
    width: 1440,
    height: 810, // 3x the 480x270 base
    backgroundColor: '#000000',
    title: 'Not David',
    webPreferences: {
      preload: require.resolve('@smartspectra/node-sdk/preload'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: !hash.includes('autoplay') && !screenshot
    }
  })
  bindSmartSpectraIpc?.(win)
  if (process.env.ELECTRON_RENDERER_URL) win.webContents.on('console-message', (e) => console.log('[renderer]', e.message))
  // Dev only, so the agent can check visuals without a person at the keyboard:
  //   SHOT=/dir/name  SHOT_MS=3000,6000      -> /dir/name-3000.png, /dir/name-6000.png
  //   KEYS="0:Right:down,1500:Right:up,..."   -> scripted key presses (ms:keyCode:down|up)
  if (screenshot) for (const ms of (process.env.SHOT_MS ?? '3000').split(',')) {
    setTimeout(async () => require('node:fs').writeFileSync(`${screenshot}-${ms}.png`, (await win.webContents.capturePage()).toPNG()), Number(ms))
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
}).catch((e) => {
  dialog.showErrorBox('Not David could not start', e instanceof Error ? (e.stack ?? e.message) : String(e))
  app.quit()
})
app.on('window-all-closed', () => app.quit())
