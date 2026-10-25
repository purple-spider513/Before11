import { groupUnfinished } from '../model/list.ts'
import { useStore } from '../store/store.ts'
import styles from './Countdown.module.css'

export const DEADLINE_MINUTE = 23 * 60
/** Before this minute the night still belongs to yesterday's deadline. */
const MORNING_MINUTE = 5 * 60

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

/** Time left until 11 PM, and how much is still due tonight. */
export function Countdown() {
  const now = useStore((s) => s.nowMinute)
  const tonight = useStore((s) => groupUnfinished(Object.values(s.workItems), s.courses, s.today).tonight.length)
  const left = untilDeadline(now)
  const late = left == null
  const urgent = left != null && left <= 90

  return (
    <div
      className={late ? `${styles.wrap} ${styles.late}` : urgent ? `${styles.wrap} ${styles.urgent}` : styles.wrap}
      role="status"
      aria-live="polite"
    >
      <span className={styles.mark} aria-hidden="true" />
      <span className="nums">{late ? 'Past 11' : <><b>{formatLeft(left)}</b> until 11</>}</span>
      {tonight > 0 ? (
        <span className={styles.due}>
          {tonight} due tonight
        </span>
      ) : null}
    </div>
  )
}
