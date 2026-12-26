import type { Course, Profile, Session, WorkItem } from '../model/types.ts'
import { deviceTz, isDesktopApp } from '../store/device.ts'
import { applyRemoteRemove, applyRemoteUpsert, replaceFetched, replaceHabits } from '../store/remote.ts'
import { useStore } from '../store/store.ts'
import { errorCode, supabase } from './client.ts'
import { isCacheFilled, markCacheFilled, modelFromRemote } from './cache.ts'
import { enqueueWrite } from './write.ts'
import { flush, outboxHas } from './outbox.ts'
import { habitFromDb, profileToDb, timeEntryFromDb } from './rows.ts'
import { applyEntryRemove, applyEntryUpsert, replaceEntries } from '../store/timeLog.ts'

const TABLES = ['courses', 'work_items', 'sessions', 'profiles'] as const
let channelSeq = 0

function offlineError(error: { code?: string | null } | null): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  return !error?.code
}

/**
 * Read on its own, and subscribed on its own channel, so a project that has not run
 * `supabase/time_entries.sql` yet still syncs everything else.
 */
async function refetchEntries(): Promise<void> {
  if (!supabase) return
  const { data, error } = await supabase.from('time_entries').select('*')
  if (error) return
  replaceEntries(((data ?? []) as Record<string, unknown>[]).map(timeEntryFromDb))
}

/** Read on its own for the same reason. Only the desktop app shows habits, so there is no live channel. */
async function refetchHabits(): Promise<void> {
  if (!supabase || !isDesktopApp()) return
  const { data, error } = await supabase.from('habits').select('*')
  if (error) return
  replaceHabits(((data ?? []) as Record<string, unknown>[]).map(habitFromDb))
}

async function refetchAll(uid: string): Promise<void> {
  if (!supabase) return
  const client = supabase
  const [coursesRes, workRes, sessionsRes, profileRes] = await Promise.all([
    client.from('courses').select('*'),
    client.from('work_items').select('*'),
    client.from('sessions').select('*'),
    client.from('profiles').select('*'),
  ])
  const failed = [coursesRes.error, workRes.error, sessionsRes.error, profileRes.error].find(Boolean)
  if (failed) {
    useStore.setState({
      sync: offlineError(failed) ? { state: 'offline' } : { state: 'error', code: failed.code || errorCode(failed) },
    })
    return
  }
  const profileRows = (profileRes.data ?? []) as Record<string, unknown>[]
  const profile = profileRows.length > 0 ? (modelFromRemote('profiles', profileRows[0]) as Profile) : null
  replaceFetched({
    courses: ((coursesRes.data ?? []) as Record<string, unknown>[]).map((row) => modelFromRemote('courses', row) as Course),
    workItems: ((workRes.data ?? []) as Record<string, unknown>[]).map(
      (row) => modelFromRemote('work_items', row) as WorkItem,
    ),
    sessions: ((sessionsRes.data ?? []) as Record<string, unknown>[]).map(
      (row) => modelFromRemote('sessions', row) as Session,
    ),
    profile,
    userId: uid,
  })
  if (!profile && !outboxHas('profiles', uid) && !useStore.getState().profile) {
    const created: Profile = { tz: deviceTz(), createdAt: Date.now() }
    useStore.setState({ profile: created })
    void enqueueWrite({
      upserts: [{ table: 'profiles', id: uid, model: created, row: profileToDb(created, uid) }],
    })
  }
  if (!isCacheFilled()) markCacheFilled()
  const sync = useStore.getState().sync
  if (sync.state !== 'error') useStore.setState({ sync: { state: 'ok' } })
}

function startFallback(
  setPolling: () => void,
  already: () => boolean,
): void {
  if (already()) return
  setPolling()
}

export function startSync(uid: string): () => void {
  if (!supabase) return () => {}
  const client = supabase
  let stopped = false
  let polling = false
  let pollTimer: number | undefined
  let startupTimer: number | undefined

  const refetch = () => {
    void refetchAll(uid)
    void refetchEntries()
    void refetchHabits()
  }

  const beginFallback = () => {
    startFallback(
      () => {
        polling = true
        useStore.setState({ transport: 'polling' })
        pollTimer = window.setInterval(refetch, 10_000)
      },
      () => polling,
    )
  }

  const channel = client.channel(`b11-data-${++channelSeq}`)
  for (const table of TABLES) {
    const onUpsert = (payload: unknown) => {
      if (stopped) return
      const event = payload as { new: Record<string, unknown> }
      const model = modelFromRemote(table, event.new)
      const id = table === 'profiles' ? uid : String((model as { id: string }).id)
      applyRemoteUpsert(table, model, id)
    }
    channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter: `user_id=eq.${uid}` }, onUpsert)
    channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter: `user_id=eq.${uid}` }, onUpsert)
    // Supabase can only filter deletes on tables with full replica identity, and a delete only carries
    // the primary key. So deletes are heard unfiltered. An id this account doesn't have is ignored.
    channel.on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table },
      (payload) => {
        if (stopped) return
        const old = (payload as { old: Record<string, unknown> }).old ?? {}
        if (table === 'profiles') {
          if (old.user_id === uid) applyRemoteRemove(table, uid)
          return
        }
        const id = String(old.id ?? '')
        if (id) applyRemoteRemove(table, id)
      },
    )
  }

  const entries = client.channel(`b11-log-${channelSeq}`)
  const onEntry = (payload: unknown) => {
    if (!stopped) applyEntryUpsert(timeEntryFromDb((payload as { new: Record<string, unknown> }).new))
  }
  const table = 'time_entries'
  entries.on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter: `user_id=eq.${uid}` }, onEntry)
  entries.on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter: `user_id=eq.${uid}` }, onEntry)
  entries.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, (payload) => {
    const id = String((payload as { old: Record<string, unknown> }).old?.id ?? '')
    if (!stopped && id) applyEntryRemove(id)
  })
  entries.subscribe()

  startupTimer = window.setTimeout(beginFallback, 10_000)
  channel.subscribe((status) => {
    if (stopped) return
    if (status === 'SUBSCRIBED') {
      window.clearTimeout(startupTimer)
      if (polling) {
        window.clearInterval(pollTimer)
        polling = false
      }
      useStore.setState({ transport: 'realtime' })
      refetch()
      void flush()
      return
    }
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') beginFallback()
  })

  const onOnline = () => {
    refetch()
    void flush()
  }
  const onOffline = () => {
    useStore.setState({ sync: { state: 'offline' } })
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') refetch()
  }
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  document.addEventListener('visibilitychange', onVisible)
  refetch()

  return () => {
    stopped = true
    window.clearTimeout(startupTimer)
    window.clearInterval(pollTimer)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
    document.removeEventListener('visibilitychange', onVisible)
    void client.removeChannel(channel)
    void client.removeChannel(entries)
  }
}
