import type { DateStr } from '../model/types.ts'

const NONE: Readonly<Record<number, string>> = {}

/**
 * What the desktop app's tracker saw on `date`, keyed by the slot's starting minute.
 * These stay on this computer and are never synced. The web app has no tracker.
 */
export function useTrackedSlots(_date: DateStr): Readonly<Record<number, string>> {
  return NONE
}

/** A run of tracked minutes with one verdict. `good` is time well spent, `bad` is not, null is unmarked. */
export interface TrackedSpan {
  /** The same video or app always has the same id. */
  id: string
  /** Minutes from midnight. `end` is exclusive. */
  start: number
  end: number
  verdict: 'good' | 'bad' | null
  /** Shown on hover, such as the app or site. */
  label: string
}

const NO_SPANS: readonly TrackedSpan[] = []

/** `date` minute by minute, for the strip beside the plan. Like the slots, it never leaves this computer. */
export function useTrackedStrip(_date: DateStr): readonly TrackedSpan[] {
  return NO_SPANS
}

/** The person's own call on one video or app. It outranks the automatic label, everywhere that id appears. */
export function setTrackedVerdict(_date: DateStr, _id: string, _verdict: 'good' | 'bad'): void {}
