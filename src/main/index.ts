import { app, BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { registerIpc } from './ipc'
import { registerUpdateIpc } from './updates'
import { registerReportIpc } from './report'
import { registerFeedbackIpc } from './feedback'
import { buildMenu } from './menu'

// Automated tests and screenshots run with their own profile so they never touch the user's settings
// Settings, saved tools and the restore file live in %APPDATA%/TraceMill (macOS: Application Support,
// Linux: ~/.config) - kept there after the rename to "PCB TraceMill" so nothing is lost.
app.setPath('userData', process.env.TRACEMILL_USER_DATA || join(app.getPath('appData'), 'TraceMill'))

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    title: 'PCB TraceMill',
    backgroundColor: '#0b0f14',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  win.on('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env['ELECTRON_RENDERER_URL']) void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(() => {
  registerIpc()
  registerUpdateIpc()
  registerReportIpc()
  registerFeedbackIpc()
  buildMenu()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
