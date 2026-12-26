import type { CSSProperties } from 'react'
import { addDays, dayOf, diffDays, monthShort, weekdayIndex, ymd } from '../../model/dates.ts'
import type { DateStr } from '../../model/types.ts'
import { hideTooltip, showTooltip } from '../parts/Tooltip.tsx'
import styles from './Heatmap.module.css'

/**
 * A year in squares: a column for each week, a row for each weekday. With `onPick` the squares
 * are buttons; without it they only show.
 */
export function Heatmap({
  year,
  today,
  cell,
  picked,
  onPick,
}: {
  year: number
  today: DateStr
  cell: (date: DateStr) => { level: number; text: string }
  picked?: DateStr
  onPick?: (date: DateStr) => void
}) {
  const first = ymd(year, 1, 1)
  const offset = weekdayIndex(first)
  const days = Array.from({ length: diffDays(first, ymd(year + 1, 1, 1)) }, (_, i) => addDays(first, i))
  const column = (i: number) => Math.floor((i + offset) / 7) + 2
  const weeks = column(days.length - 1) - 1

  return (
    <div className={styles.map} style={{ '--weeks': weeks } as CSSProperties}>
      {days.map((date, i) =>
        dayOf(date) === 1 ? (
          <span key={date} className={styles.month} style={{ gridColumn: `${column(i)} / span 3` }} aria-hidden="true">
            {monthShort(date)}
          </span>
        ) : null,
      )}
      {['Mon', 'Wed', 'Fri'].map((name, i) => (
        <span key={name} className={styles.weekday} style={{ gridRow: i * 2 + 3 }} aria-hidden="true">
          {name}
        </span>
      ))}
      {days.map((date, i) => {
        const future = date > today
        const { level, text } = cell(date)
        const label = `${monthShort(date)} ${dayOf(date)}${future ? '' : `: ${text}`}`
        const classes = [styles.day]
        if (future) classes.push(styles.future)
        if (date === today) classes.push(styles.today)
        if (date === picked && date !== today) classes.push(styles.picked)
        const shared = {
          className: classes.join(' '),
          style: { gridColumn: column(i), gridRow: weekdayIndex(date) + 2 },
          'data-level': future ? 0 : level,
          onPointerEnter: (e: { currentTarget: HTMLElement }) => showTooltip(e.currentTarget, label),
          onPointerLeave: hideTooltip,
        }
        return onPick ? (
          <button key={date} type="button" {...shared} aria-label={label} aria-pressed={date === picked} disabled={future} onClick={() => onPick(date)} />
        ) : (
          <i key={date} {...shared} />
        )
      })}
    </div>
  )
}
