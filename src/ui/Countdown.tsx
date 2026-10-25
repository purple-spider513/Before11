import { formatLeft, untilDeadline } from '../model/deadline.ts'
import { groupUnfinished } from '../model/list.ts'
import { useStore } from '../store/store.ts'
import styles from './Countdown.module.css'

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
