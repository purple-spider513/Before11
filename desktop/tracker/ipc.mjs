// Main-process side of time tracking. Everything here stays on this computer.
import { execFile } from 'node:child_process'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const UUID = 'before11-tracker@before11'
const SOURCE = fileURLToPath(new URL('./gnome-extension/', import.meta.url))

// The same folders GLib gives the extension.
const xdg = (name, fallback) => process.env[name] || join(homedir(), fallback)
const switchFile = () => join(xdg('XDG_CONFIG_HOME', '.config'), 'before11', 'tracking-on')
const activityFile = (date) => join(xdg('XDG_DATA_HOME', '.local/share'), 'before11', 'activity', `${date}.jsonl`)
const extensionDir = () => join(xdg('XDG_DATA_HOME', '.local/share'), 'gnome-shell', 'extensions', UUID)

const missing = (e) => {
  if (e.code === 'ENOENT') return null
  throw e
}

export async function readActivity(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return ''
  return (await readFile(activityFile(date), 'utf8').catch(missing)) ?? ''
}

/** Copies the extension into place. File by file, so it also works from inside a packaged app. */
async function installExtension() {
  await mkdir(extensionDir(), { recursive: true })
  for (const name of await readdir(SOURCE)) {
    await writeFile(join(extensionDir(), name), await readFile(join(SOURCE, name)))
  }
}

/** Adds to or removes from one of GNOME's extension lists. */
async function setListed(key, listed) {
  const { stdout } = await run('gsettings', ['get', 'org.gnome.shell', key])
  const list = [...stdout.matchAll(/'([^']*)'/g)].map((m) => m[1])
  if (list.includes(UUID) === listed) return
  const next = listed ? [...list, UUID] : list.filter((id) => id !== UUID)
  await run('gsettings', ['set', 'org.gnome.shell', key, `[${next.map((id) => `'${id}'`).join(', ')}]`])
}

// The setting works before GNOME has seen the extension, which `gnome-extensions enable` does not.
// GNOME only finds a new extension at the next login, and starts it then.
async function enableExtension() {
  await setListed('enabled-extensions', true)
  await setListed('disabled-extensions', false)
}

export async function getTracking() {
  return (await readFile(switchFile()).catch(missing)) !== null
}

export async function setTracking(on) {
  if (on) {
    await installExtension()
    await enableExtension()
    await mkdir(join(switchFile(), '..'), { recursive: true })
    await writeFile(switchFile(), '')
  } else {
    await rm(switchFile(), { force: true })
  }
  return getTracking()
}

export function registerTracker(ipcMain) {
  ipcMain.handle('tracker:read', (_event, date) => readActivity(String(date)))
  ipcMain.handle('tracker:get', () => getTracking())
  ipcMain.handle('tracker:set', (_event, on) => setTracking(on === true))
  // Picks up a newer extension after an app update.
  getTracking()
    .then((on) => on && installExtension())
    .catch((e) => console.error('before11 tracker:', e.message))
}
