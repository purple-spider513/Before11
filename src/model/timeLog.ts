import type { DateStr, Meta } from './types.ts'

export const SLOT_MINUTES = 30
export const ENTRY_MAX = 200

/** Who wrote an entry. The tracker only writes 'tracked', so it can never overwrite typed text. */
export type EntrySource = 'typed' | 'tracked'

/** What was done in one 30-minute slot. At most one entry per slot and source. */
export interface TimeEntry extends Meta {
  /** `${date}:${start}:${source}`, so two devices writing the same slot share one row. */
  id: string
  date: DateStr
  /** Minutes from midnight, a multiple of 30. */
  start: number
  text: string
  source: EntrySource
}

export function slotStart(minute: number): number {
  return Math.floor(minute / SLOT_MINUTES) * SLOT_MINUTES
}

export function entryId(date: DateStr, start: number, source: EntrySource): string {
  return `${date}:${start}:${source}`
}

export function trimEntry(text: string): string {
  return text.trim().slice(0, ENTRY_MAX)
}

/** The entry a slot shows: typed text wins over tracked. */
export function shownEntry(
  entries: Readonly<Record<string, TimeEntry>>,
  date: DateStr,
  start: number,
): TimeEntry | undefined {
  return entries[entryId(date, start, 'typed')] ?? entries[entryId(date, start, 'tracked')]
}

/** No reminders overnight. */
export const REMIND_FROM = 7 * 60
export const REMIND_TO = 23 * 60

/**
 * The slot to remind about at `minute`, or null. A reminder is due just after a slot
 * ends, when nothing was written for it.
 */
export function slotToRemind(
  entries: Readonly<Record<string, TimeEntry>>,
  date: DateStr,
  minute: number,
): number | null {
  const start = slotStart(minute) - SLOT_MINUTES
  if (minute % SLOT_MINUTES >= 5) return null
  if (start < REMIND_FROM || start >= REMIND_TO) return null
  return shownEntry(entries, date, start) ? null : start
}

/** The videos and apps tracked in the slot starting at `start`, each once, longest first. */
export function usedIn<T extends { id: string; start: number; end: number }>(
  spans: readonly T[],
  start: number,
): (T & { minutes: number })[] {
  const found = new Map<string, T & { minutes: number }>()
  for (const span of spans) {
    const minutes = Math.min(span.end, start + SLOT_MINUTES) - Math.max(span.start, start)
    if (minutes <= 0) continue
    found.set(span.id, { ...span, minutes: minutes + (found.get(span.id)?.minutes ?? 0) })
  }
  return [...found.values()].sort((a, b) => b.minutes - a.minutes)
}

/** Gaps in tracking up to this many minutes don't break a run. */
const RUN_GAP = 2

/** Neighboring time with the same verdict, joined, so switching between good videos stays one stretch. */
export function verdictRuns<V>(
  spans: readonly { start: number; end: number; verdict: V }[],
): { start: number; end: number; verdict: V }[] {
  const out: { start: number; end: number; verdict: V }[] = []
  for (const { start, end, verdict } of spans) {
    const last = out.at(-1)
    if (last && last.verdict === verdict && start - last.end <= RUN_GAP) last.end = end
    else out.push({ start, end, verdict })
  }
  return out
}
