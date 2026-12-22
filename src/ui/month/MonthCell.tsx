import type { CSSProperties } from 'react'
import { dayOf, formatOverlayTitle, monthShort } from '../../model/dates.ts'
import type { DateStr } from '../../model/types.ts'
import { createLinked, openMonth } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { Chip } from '../calendar/Chip.tsx'
import { monthChips } from '../calendar/marks.ts'
import { wasDismiss } from '../dismiss.ts'
import { useDrag } from '../drag/dragStore.ts'
import styles from './MonthCell.module.css'

const ROW = 24
const HEAD = 32

let pressStamp = 0

export function MonthCell({ date, height, inMonth }: { date: DateStr; height: number; inMonth: boolean }) {
  const workItems = useStore((s) => s.workItems)
  const sessions = useStore((s) => s.sessions)
  const courses = useStore((s) => s.courses)
  const isToday = useStore((s) => s.today === date)
  const open = useStore((s) => s.monthOverlayDate === date)
  const over = useDrag((s) => s.over?.zone === 'month' && s.over.date === date)
  const fill = useDrag((s) => s.look?.fill)
  const chips = monthChips(date, workItems, sessions, courses)
  const room = Math.max(0, Math.floor((height - HEAD) / ROW))
  const shown = chips.length <= room ? chips : chips.slice(0, Math.max(0, room - 1))
  const day = dayOf(date)

  function pick() {
    const { armed } = useStore.getState()
    if (armed) createLinked({ workItemId: armed.workItemId, date, start: null, end: null, disarm: true })
    else openMonth(date)
  }

  const classes = [styles.cell]
  if (open) classes.push(styles.open)
  if (over) classes.push(styles.over)
  if (!inMonth) classes.push(styles.outside)

  return (
    <div
      className={classes.join(' ')}
      style={{ '--c': fill } as CSSProperties}
      data-zone="month"
      data-date={date}
      role="button"
      tabIndex={0}
      aria-label={`Open ${formatOverlayTitle(date)}`}
      onPointerDown={(e) => {
        pressStamp = e.timeStamp
      }}
      onClick={() => {
        if (!wasDismiss(pressStamp)) pick()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || e.target !== e.currentTarget) return
        e.stopPropagation()
        pick()
      }}
    >
      <div className={isToday ? `${styles.num} ${styles.today}` : styles.num}>{day === 1 ? `${monthShort(date)} 1` : day}</div>
      {shown.map((mark) => (
        <Chip key={mark.id} mark={mark} date={date} />
      ))}
      {chips.length > shown.length && room > 0 ? <div className={styles.more}>{chips.length - shown.length} more</div> : null}
    </div>
  )
}
