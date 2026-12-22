import { entryId, trimEntry, type EntrySource, type TimeEntry } from '../model/timeLog.ts'
import type { DateStr } from '../model/types.ts'
import { putModel, removeModels } from '../supabase/cache.ts'
import { holdWrites, outboxHas, type Change } from '../supabase/outbox.ts'
import { timeEntryToDb } from '../supabase/rows.ts'
import { enqueueWrite, scheduleWrite } from '../supabase/write.ts'
import { deviceId } from './device.ts'
import { useStore } from './store.ts'

function write(date: DateStr, start: number, source: EntrySource, raw: string): void {
  const state = useStore.getState()
  const userId = state.user?.id
  if (!userId) return
  const id = entryId(date, start, source)
  const existing = state.timeEntries[id]
  const text = trimEntry(raw)
  if (text === (existing?.text ?? '')) return
  const next = { ...state.timeEntries }
  let change: Change
  if (!text) {
    delete next[id]
    change = { deletes: [{ table: 'time_entries', ids: [id] }] }
  } else {
    const entry: TimeEntry = {
      id,
      date,
      start,
      source,
      text,
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      updatedBy: deviceId(),
    }
    next[id] = entry
    change = { upserts: [{ table: 'time_entries', id, model: entry, row: timeEntryToDb(entry, userId) }] }
  }
  holdWrites(change)
  useStore.setState({ timeEntries: next })
  scheduleWrite(() => enqueueWrite(change))
}

/** What the person typed for a slot. Empty text removes it. */
export function setTypedEntry(date: DateStr, start: number, text: string): void {
  write(date, start, 'typed', text)
}

/** What the desktop tracker saw in a slot. Never touches typed text. Empty text removes it. */
export function setTrackedEntry(date: DateStr, start: number, text: string): void {
  write(date, start, 'tracked', text)
}

export function applyEntryUpsert(entry: TimeEntry): void {
  if (outboxHas('time_entries', entry.id)) return
  const { timeEntries } = useStore.getState()
  const current = timeEntries[entry.id]
  if (current && entry.updatedAt <= current.updatedAt) return
  putModel('time_entries', entry.id, entry)
  useStore.setState({ timeEntries: { ...timeEntries, [entry.id]: entry } })
}

export function applyEntryRemove(id: string): void {
  if (outboxHas('time_entries', id)) return
  const { timeEntries } = useStore.getState()
  if (!timeEntries[id]) return
  const next = { ...timeEntries }
  delete next[id]
  removeModels('time_entries', [id])
  useStore.setState({ timeEntries: next })
}

/** Takes a full server read. Entries still waiting to sync are kept as they are here. */
export function replaceEntries(fetched: TimeEntry[]): void {
  const seen = new Set(fetched.map((entry) => entry.id))
  for (const entry of fetched) applyEntryUpsert(entry)
  for (const id of Object.keys(useStore.getState().timeEntries)) {
    if (!seen.has(id)) applyEntryRemove(id)
  }
}
