import { app, BrowserWindow, session } from 'electron'
import { join } from 'node:path'
import { bindSmartSpectraIpc } from '@smartspectra/node-sdk/main'

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 810, // 3x the 480x270 base
    backgroundColor: '#000000',
    title: 'Statue Heist',
    webPreferences: {
      preload: require.resolve('@smartspectra/node-sdk/preload'),
      contextIsolation: true,
      sandbox: true
    }
  })
  bindSmartSpectraIpc(win)
  if (process.env.ELECTRON_RENDERER_URL) win.webContents.on('console-message', (e) => console.log('[renderer]', e.message))
  const hash = process.env.PROBE ? 'probe' : ''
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
  createWindow()
})
app.on('window-all-closed', () => app.quit())
