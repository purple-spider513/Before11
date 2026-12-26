/**
 * Before11 for the Linux desktop. The window shows the same web build as the website: the newest of
 * the copy packaged in app/ and the one downloaded from the live site, so UI changes reach the desktop
 * app without any porting or reinstalling.
 */
import { BrowserWindow, Menu, app, ipcMain, net, protocol, screen, shell } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { newestWeb, updateWeb } from './web-update.mjs'

const ORIGIN = 'app://before11'
const here = import.meta.dirname
const bundled = path.join(here, 'app')
let webRoot = bundled

// Downloaded pages can use the tracker, so they may only talk to the app itself and the planner's
// database. That keeps tracked history on this computer.
const DATABASE = 'kidljafvczpprawwvvps.supabase.co'
const POLICY = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  `connect-src 'self' https://${DATABASE} wss://${DATABASE}`,
  "object-src 'none'",
].join('; ')

// A fixed origin keeps the sign-in and the offline cache in localStorage across updates.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

async function serve(request) {
  const url = new URL(request.url)
  const host = url.host
  // The website is built to live under /Before11/.
  const pathname = url.pathname.replace(/^\/Before11\//, '/')
  const file = path.join(webRoot, pathname === '/' ? 'index.html' : decodeURIComponent(pathname))
  if (host !== 'before11' || !file.startsWith(webRoot + path.sep)) return new Response(null, { status: 404 })
  const response = await net.fetch(pathToFileURL(file).toString())
  const headers = new Headers(response.headers)
  headers.set('content-security-policy', POLICY)
  return new Response(response.body, { status: response.status, headers })
}

/** Fetches the latest site, waiting a moment for it. A slow download is used at the next start. */
async function pickWeb() {
  const cache = path.join(app.getPath('userData'), 'web')
  const update = updateWeb({ bundled, cache, fetch: (...args) => net.fetch(...args) }).catch((error) =>
    console.error('before11 update:', error.message),
  )
  await Promise.race([update, delay(3000)])
  webRoot = await newestWeb(bundled, cache).catch(() => bundled)
}

const stateFile = () => path.join(app.getPath('userData'), 'window.json')

/** The last window size and position, ignoring a position that is now off every screen. */
function savedWindow() {
  const fallback = { width: 1280, height: 800 }
  try {
    const { x, y, width, height, maximized } = JSON.parse(readFileSync(stateFile(), 'utf8'))
    if (![width, height].every(Number.isFinite)) return fallback
    const visible = screen.getAllDisplays().some(({ workArea: a }) =>
      x >= a.x && y >= a.y && x < a.x + a.width && y < a.y + a.height)
    return { width, height, maximized, ...(visible ? { x, y } : {}) }
  } catch {
    return fallback
  }
}

function openOutside(url) {
  if (/^(https?|mailto):/.test(url)) void shell.openExternal(url)
}

let win = null

function createWindow() {
  const { maximized, ...bounds } = savedWindow()
  win = new BrowserWindow({
    ...bounds,
    minWidth: 1024,
    minHeight: 600,
    title: 'Before11',
    icon: path.join(here, 'build', 'icon.png'),
    backgroundColor: '#0F0F12',
    // The app's own header is the title bar, with the window buttons in it.
    frame: false,
    autoHideMenuBar: true,
    show: false,
    webPreferences: { preload: path.join(here, 'preload.cjs') },
  })
  if (maximized) win.maximize()
  win.once('ready-to-show', () => win.show())
  win.on('close', () => {
    try {
      writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }))
    } catch {
      // Losing the window position is harmless.
    }
  })
  win.on('closed', () => (win = null))
  const reportMaximized = () => win.webContents.send('window:maximized', win.isMaximized())
  win.on('maximize', reportMaximized)
  win.on('unmaximize', reportMaximized)

  // The window only ever shows the app; links open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(`${ORIGIN}/`)) return
    event.preventDefault()
    openOutside(url)
  })

  void win.loadURL(`${ORIGIN}/`)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(async () => {
    protocol.handle('app', serve)
    ipcMain.on('window:minimize', () => win?.minimize())
    ipcMain.on('window:toggle-maximize', () => (win?.isMaximized() ? win.unmaximize() : win?.maximize()))
    ipcMain.on('window:close', () => win?.close())
    ipcMain.handle('window:is-maximized', () => win?.isMaximized() ?? false)
    // Automatic time tracking is optional: the app runs the same without tracker/.
    const tracker = path.join(here, 'tracker', 'ipc.mjs')
    if (existsSync(tracker)) (await import(pathToFileURL(tracker).href)).registerTracker(ipcMain)
    // Hidden until Alt is pressed; it is here for the copy, paste, zoom and quit shortcuts.
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'fileMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }]))
    await pickWeb()
    createWindow()
  })
}
