import type { DateStr } from '../model/types.ts'

const NONE: Readonly<Record<number, string>> = {}

/**
 * What the desktop app's tracker saw on `date`, keyed by the slot's starting minute.
 * These stay on this computer and are never synced. The web app has no tracker.
 */
export function useTrackedSlots(_date: DateStr): Readonly<Record<number, string>> {
  return NONE
}
