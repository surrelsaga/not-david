import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 810, // 3x the 480x270 base
    backgroundColor: '#000000',
    title: 'Statue Heist'
  })
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

console.log('Presage API key loaded:', Boolean(import.meta.env.MAIN_VITE_PRESAGE_API_KEY))

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
