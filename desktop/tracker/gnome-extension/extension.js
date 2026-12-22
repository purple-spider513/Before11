import Gio from 'gi://Gio'
import GLib from 'gi://GLib'
import Shell from 'gi://Shell'
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js'

import { IDLE_LIMIT_MS, SAMPLE_SECONDS, createRecorder } from './recorder.js'

/** The app's on/off switch: tracking is on while this file exists. */
const switchFile = () => GLib.build_filenamev([GLib.get_user_config_dir(), 'before11', 'tracking-on'])
const activityDir = () => GLib.build_filenamev([GLib.get_user_data_dir(), 'before11', 'activity'])

/** Bit 8 of the session manager's InhibitedActions: something (usually a video) is keeping the screen awake. */
const INHIBIT_IDLE = 8

function append(date, segment) {
  try {
    const dir = activityDir()
    GLib.mkdir_with_parents(dir, 0o700)
    const file = Gio.File.new_for_path(GLib.build_filenamev([dir, `${date}.jsonl`]))
    const stream = file.append_to(Gio.FileCreateFlags.PRIVATE, null)
    stream.write_all(new TextEncoder().encode(`${JSON.stringify(segment)}\n`), null)
    stream.close(null)
  } catch (e) {
    console.error(`before11-tracker: ${e.message}`)
  }
}

export default class Before11Tracker extends Extension {
  enable() {
    this._recorder = createRecorder(append)
    this._session = new Gio.DBusProxy({
      g_connection: Gio.DBus.session,
      g_name: 'org.gnome.SessionManager',
      g_object_path: '/org/gnome/SessionManager',
      g_interface_name: 'org.gnome.SessionManager',
    })
    this._session.init_async(GLib.PRIORITY_DEFAULT, null, (proxy, result) => {
      try {
        proxy.init_finish(result)
      } catch (e) {
        console.error(`before11-tracker: ${e.message}`)
      }
    })
    this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, SAMPLE_SECONDS, () => {
      this._sample()
      return GLib.SOURCE_CONTINUE
    })
  }

  // Also runs when the screen locks, which ends the current segment there.
  disable() {
    GLib.source_remove(this._timer)
    this._recorder.flush()
    this._recorder = null
    this._session = null
  }

  _sample() {
    const now = Date.now()
    if (!GLib.file_test(switchFile(), GLib.FileTest.EXISTS)) {
      this._recorder.flush()
      return
    }
    this._recorder.sample(now, this._focus())
  }

  _focus() {
    const idle = global.backend.get_core_idle_monitor().get_idletime()
    const inhibited = this._session.get_cached_property('InhibitedActions')?.unpack() ?? 0
    if (idle > IDLE_LIMIT_MS && !(inhibited & INHIBIT_IDLE)) return null
    const window = global.display.focus_window
    if (!window) return null
    const app = Shell.WindowTracker.get_default().get_window_app(window)
    return { app: app?.get_name() ?? window.get_wm_class() ?? 'Unknown', title: window.get_title() ?? '' }
  }
}
