/** Turns a day's recorded activity into one short line per half-hour slot of the time log. */

export interface Segment {
  /** Start and end, epoch milliseconds. */
  s: number
  e: number
  app: string
  title: string
}

export interface TrackedSlot {
  /** Minutes from local midnight, a multiple of 30. */
  start: number
  text: string
}

const SLOT = 30
const MIN_SLOT_MS = 5 * 60_000
const MIN_LABEL_MS = 2 * 60_000
const MAX_TEXT = 200

const BROWSER = /firefox|chrom|brave|edge|vivaldi|zen browser|librewolf|^web$/i
const BROWSER_SUFFIX = /\s+[—–-]\s+(Mozilla Firefox|Firefox|Google Chrome|Chromium|Brave|Microsoft\u200b? Edge|Vivaldi|Zen Browser|LibreWolf)$/i
const SITES: [RegExp, string][] = [
  [/youtube/i, 'YouTube'],
  [/(\/ X|\bon X: .*)$/, 'X'],
  [/reddit|: r\/\w+$/i, 'Reddit'],
  [/\bdiscord\b/i, 'Discord'],
  [/codeforces/i, 'Codeforces'],
  [/\busaco\b/i, 'USACO'],
]

/** The site in a browser tab, guessed from its title. The address is not visible from outside the browser. */
function siteOf(title: string): string | null {
  const page = title.replace(BROWSER_SUFFIX, '').trim()
  if (!page) return null
  for (const [pattern, name] of SITES) if (pattern.test(page)) return name
  // Most titles end with the site name: "Page - Google Docs", "Page | Khan Academy".
  const last = page.split(/\s+[|·—–-]\s+/).pop() ?? page
  return last.length <= 40 ? last : `${last.slice(0, 39)}…`
}

export type Verdict = 'good' | 'bad'

export interface Activity {
  /** The same video, site or app always has the same id. */
  id: string
  /** Short name for the half-hour summary. */
  name: string
  /** Full name for the strip. */
  label: string
  /** The automatic call. Only YouTube has one: Shorts are bad, the rest is good. */
  verdict: Verdict | null
}

// "[Shorts]" is added to the tab title by desktop/tracker/shorts-tag.user.js. A leading "(3)" counts notifications.
const YOUTUBE = /^(?:\(\d+\)\s*)?(\[Shorts\]\s*)?(?:\(\d+\)\s*)?(?:(.*) - )?YouTube$/

export function activityOf(app: string, title: string): Activity {
  if (!BROWSER.test(app)) return { id: app, name: app, label: app, verdict: null }
  const video = YOUTUBE.exec(title.replace(BROWSER_SUFFIX, '').trim())
  if (video) {
    const name = video[1] ? 'YouTube Shorts' : 'YouTube'
    const label = video[2] ? `${name}: ${video[2]}` : name
    return { id: label, name, label, verdict: video[1] ? 'bad' : 'good' }
  }
  const site = siteOf(title) ?? app
  return { id: site, name: site, label: site, verdict: null }
}

export function labelOf(app: string, title: string): string {
  return activityOf(app, title).name
}

export function parseActivity(text: string): Segment[] {
  const out: Segment[] = []
  for (const line of text.split('\n')) {
    try {
      const v = JSON.parse(line) as Partial<Segment>
      if (typeof v.s === 'number' && typeof v.e === 'number' && v.e > v.s && typeof v.app === 'string')
        out.push({ s: v.s, e: v.e, app: v.app, title: typeof v.title === 'string' ? v.title : '' })
    } catch {
      // A blank or half-written line.
    }
  }
  return out
}

export function trackedSlots(activityText: string): TrackedSlot[] {
  const slots = new Map<number, Map<string, number>>()
  for (const seg of parseActivity(activityText)) {
    const label = labelOf(seg.app, seg.title)
    for (let t = seg.s; t < seg.e; ) {
      const d = new Date(t)
      const start = Math.floor((d.getHours() * 60 + d.getMinutes()) / SLOT) * SLOT
      const end = Math.min(seg.e, new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, start + SLOT).getTime())
      const labels = slots.get(start) ?? new Map<string, number>()
      labels.set(label, (labels.get(label) ?? 0) + (end - t))
      slots.set(start, labels)
      t = end > t ? end : seg.e
    }
  }

  const out: TrackedSlot[] = []
  for (const [start, labels] of [...slots].sort((a, b) => a[0] - b[0])) {
    const total = [...labels.values()].reduce((a, b) => a + b, 0)
    if (total < MIN_SLOT_MS) continue
    const top = [...labels].filter(([, ms]) => ms >= MIN_LABEL_MS).sort((a, b) => b[1] - a[1]).slice(0, 3)
    const text = top.length
      ? top.map(([label, ms]) => `${label} ${Math.round(ms / 60_000)}m`).join(', ')
      : 'Switching between things'
    out.push({ start, text: text.slice(0, MAX_TEXT) })
  }
  return out
}

/** A run of minutes spent mostly on one thing. */
export interface TrackedSpan {
  id: string
  /** Minutes from midnight. `end` is exclusive. */
  start: number
  end: number
  verdict: Verdict | null
  label: string
}

const MIN_MINUTE_MS = 30_000

/** The day minute by minute. A minute goes to whatever took most of it. `marks` are the person's own calls. */
export function trackedSpans(activityText: string, marks: Readonly<Record<string, Verdict>>): TrackedSpan[] {
  const minutes = new Map<number, Map<string, { ms: number; activity: Activity }>>()
  for (const seg of parseActivity(activityText)) {
    const activity = activityOf(seg.app, seg.title)
    for (let t = seg.s; t < seg.e; ) {
      const d = new Date(t)
      const minute = d.getHours() * 60 + d.getMinutes()
      const end = Math.min(seg.e, t - d.getSeconds() * 1000 - d.getMilliseconds() + 60_000)
      const seen = minutes.get(minute) ?? new Map<string, { ms: number; activity: Activity }>()
      seen.set(activity.id, { ms: (seen.get(activity.id)?.ms ?? 0) + (end - t), activity })
      minutes.set(minute, seen)
      t = end
    }
  }

  const out: TrackedSpan[] = []
  for (const [minute, seen] of [...minutes].sort((a, b) => a[0] - b[0])) {
    const all = [...seen.values()]
    if (all.reduce((sum, a) => sum + a.ms, 0) < MIN_MINUTE_MS) continue
    const { id, label, verdict } = all.reduce((a, b) => (b.ms > a.ms ? b : a)).activity
    const last = out.at(-1)
    if (last && last.id === id && last.end === minute) last.end = minute + 1
    else out.push({ id, start: minute, end: minute + 1, verdict: marks[id] ?? verdict, label })
  }
  return out
}
