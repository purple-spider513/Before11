import type { CSSProperties } from 'react'
import type { DateStr, Session, WorkItem } from '../../model/types.ts'
import { openDay } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { useDrag } from '../drag/dragStore.ts'
import { hideTooltip, showTooltip } from '../parts/Tooltip.tsx'
import { Chip } from './Chip.tsx'
import { dayMarks, type Mark } from './marks.ts'
import styles from './AllDay.module.css'

const MAX_ROWS = 3

export function allDayHeight(
  dates: DateStr[],
  workItems: Record<string, WorkItem>,
  sessions: Record<string, Session>,
): number {
  const most = Math.max(...dates.map((date) => dayMarks(date, workItems, sessions, {}).length))
  const rows = Math.min(MAX_ROWS, Math.max(1, most))
  return rows * 24 + 5
}

function split(marks: Mark[]): { shown: Mark[]; rest: Mark[] } {
  if (marks.length <= MAX_ROWS) return { shown: marks, rest: [] }
  return { shown: marks.slice(0, MAX_ROWS - 1), rest: marks.slice(MAX_ROWS - 1) }
}

export function AllDayCells({ dates }: { dates: DateStr[] }) {
  const workItems = useStore((s) => s.workItems)
  const sessions = useStore((s) => s.sessions)
  const courses = useStore((s) => s.courses)
  const over = useDrag((s) => (s.over?.zone === 'allday' ? s.over.date : null))
  const fill = useDrag((s) => s.look?.fill)
  return dates.map((date) => {
    const { shown, rest } = split(dayMarks(date, workItems, sessions, courses))
    return (
      <div
        key={date}
        className={over === date ? `${styles.cell} ${styles.over}` : styles.cell}
        style={{ '--c': fill } as CSSProperties}
        data-zone="allday"
        data-date={date}
      >
        {shown.map((mark) => (
          <Chip key={mark.id} mark={mark} date={date} />
        ))}
        {rest.length > 0 ? (
          <button
            type="button"
            className={styles.more}
            onClick={() => openDay(date)}
            onPointerEnter={(e) => showTooltip(e.currentTarget, rest.map((mark) => mark.tip).join('\n'))}
            onPointerLeave={hideTooltip}
          >
            {rest.length} more
          </button>
        ) : null}
      </div>
    )
  })
}
