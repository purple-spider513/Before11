import { dayOf, weekdayLong, weekdayShort } from '../../model/dates.ts'
import type { DateStr, View } from '../../model/types.ts'
import { openDay } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import styles from './DayHeads.module.css'

export function DayHeads({ dates, view }: { dates: DateStr[]; view: View }) {
  const today = useStore((s) => s.today)
  return dates.map((date) => (
    <button
      key={date}
      type="button"
      className={styles.cell}
      disabled={view === 'day'}
      aria-label={`Open ${weekdayLong(date)} ${dayOf(date)}`}
      aria-current={date === today ? 'date' : undefined}
      onClick={() => openDay(date)}
    >
      <span>{view === 'day' ? weekdayLong(date) : weekdayShort(date)}</span>
      <span className={date === today ? `${styles.num} ${styles.today}` : styles.num}>{dayOf(date)}</span>
    </button>
  ))
}
