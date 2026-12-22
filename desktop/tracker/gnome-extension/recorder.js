// Turns "what is focused right now" samples into time segments. No GNOME imports, so it is testable in Node.

export const SAMPLE_SECONDS = 5
export const IDLE_LIMIT_MS = 3 * 60_000
/** A longer silence than this means the computer slept or stalled, so the time in between is not counted. */
const GAP_MS = 4 * SAMPLE_SECONDS * 1000
/** A segment is written at least this often, so a crash loses little. */
const FLUSH_MS = 60_000

const PRIVATE_TITLE = /private browsing|incognito|inprivate/i

export function dateKey(ms) {
  const d = new Date(ms)
  const two = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

/** @param write called with (date, segment) for each finished segment. */
export function createRecorder(write) {
  let open = null

  function flush() {
    if (open && open.e > open.s) write(dateKey(open.s), open)
    open = null
  }

  return {
    flush,
    /** @param focus {app, title}, or null when away or nothing is focused. */
    sample(now, focus) {
      if (open && (now - open.e > GAP_MS || now < open.e)) flush()
      // The time since the last sample belongs to what was focused then.
      if (open) open.e = now
      if (!focus) return flush()
      const title = PRIVATE_TITLE.test(focus.title) ? '' : focus.title.slice(0, 300)
      const changed = open && (open.app !== focus.app || open.title !== title)
      if (changed || (open && (now - open.s >= FLUSH_MS || dateKey(open.s) !== dateKey(now)))) flush()
      open ??= { s: now, e: now, app: focus.app, title }
    },
  }
}
