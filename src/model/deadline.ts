/** 11 PM, the deadline the app is named after, in minutes after midnight. */
export const DEADLINE_MINUTE = 23 * 60
/** Before 5 AM the night still belongs to the previous day's deadline. */
const MORNING_MINUTE = 5 * 60

/** Minutes left until 11 PM, or null once it has passed (until 5 AM). */
export function untilDeadline(now: number): number | null {
  if (now >= DEADLINE_MINUTE || now < MORNING_MINUTE) return null
  return DEADLINE_MINUTE - now
}

export function formatLeft(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}
