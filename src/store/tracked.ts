import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import { trackedSlots, trackedSpans, type TrackedSpan, type Verdict } from '../tracker/summarize.ts'
import type { DateStr } from '../model/types.ts'

export type { TrackedSpan }

/** The desktop app's bridge to the files its tracker writes. The web app has none. */
interface Bridge {
  readActivity?: (date: DateStr) => Promise<string>
}

const bridge = () => (window as unknown as { before11Desktop?: Bridge }).before11Desktop

/** The person's own green and red calls. They name videos and apps, so they stay on this computer too. */
const MARKS_KEY = 'b11.tracked.marks'
const REFRESH_MS = 30_000

function savedMarks(): Record<string, Verdict> {
  try {
    return JSON.parse(window.localStorage.getItem(MARKS_KEY) ?? '{}') as Record<string, Verdict>
  } catch {
    return {}
  }
}

const useTracked = create<{ days: Record<DateStr, string>; marks: Record<string, Verdict> }>(() => ({
  days: {},
  marks: typeof window === 'undefined' ? {} : savedMarks(),
}))

function useActivity(date: DateStr): string {
  useEffect(() => {
    const read = bridge()?.readActivity
    if (!read) return
    const load = () =>
      void read(date)
        .then((text) => useTracked.setState((s) => ({ days: { ...s.days, [date]: text } })))
        // An older desktop app without the tracker rejects the call.
        .catch(() => {})
    load()
    const timer = window.setInterval(load, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [date])
  return useTracked((s) => s.days[date] ?? '')
}

/**
 * What the desktop app's tracker saw on `date`, keyed by the slot's starting minute.
 * These stay on this computer and are never synced. The web app has no tracker.
 */
export function useTrackedSlots(date: DateStr): Readonly<Record<number, string>> {
  const text = useActivity(date)
  return useMemo(() => Object.fromEntries(trackedSlots(text).map((slot) => [slot.start, slot.text])), [text])
}

/** `date` minute by minute, for the strip beside the plan. Like the slots, it never leaves this computer. */
export function useTrackedStrip(date: DateStr): readonly TrackedSpan[] {
  const text = useActivity(date)
  const marks = useTracked((s) => s.marks)
  return useMemo(() => trackedSpans(text, marks), [text, marks])
}

/** The person's own call on one video or app. It outranks the automatic label, everywhere that id appears. */
export function setTrackedVerdict(_date: DateStr, id: string, verdict: Verdict): void {
  const marks = { ...useTracked.getState().marks, [id]: verdict }
  useTracked.setState({ marks })
  window.localStorage.setItem(MARKS_KEY, JSON.stringify(marks))
}
