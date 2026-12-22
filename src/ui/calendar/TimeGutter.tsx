import { DEADLINE_MINUTE } from '../../model/deadline.ts'
import { formatGutterHour } from '../../model/minutes.ts'
import { minuteToPx } from './geometry.ts'
import styles from './TimeGutter.module.css'

const HOURS = Array.from({ length: 23 }, (_, index) => index + 1)

export function TimeGutter() {
  return (
    <div className={styles.gutter}>
      {HOURS.map((hour) => (
        <div
          key={hour}
          className={hour * 60 === DEADLINE_MINUTE ? `${styles.hour} ${styles.deadline}` : styles.hour}
          style={{ top: minuteToPx(hour * 60) }}
        >
          {formatGutterHour(hour)}
        </div>
      ))}
    </div>
  )
}
