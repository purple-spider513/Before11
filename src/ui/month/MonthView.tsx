import { AnimatePresence } from 'motion/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { monthOf, weekdayShort } from '../../model/dates.ts'
import { visibleDates } from '../../model/range.ts'
import { closeMonth } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { Pager } from '../parts/Pager.tsx'
import { useDirection } from '../parts/useDirection.ts'
import { DayPeek } from './DayPeek.tsx'
import { MonthCell } from './MonthCell.tsx'
import styles from './MonthView.module.css'

export function MonthView() {
  const live = useStore((s) => s.anchor)
  const inMonthView = useStore((s) => s.view === 'month')
  // While it fades out for another view, it keeps showing the month it had.
  const [anchor, setAnchor] = useState(live)
  if (inMonthView && live !== anchor) setAnchor(live)
  const open = useStore((s) => s.monthOverlayDate)
  const dates = useMemo(() => visibleDates('month', anchor), [anchor])
  const month = monthOf(anchor)
  const dir = useDirection('month', dates[0])
  const gridRef = useRef<HTMLDivElement>(null)
  const [cellHeight, setCellHeight] = useState(0)

  useLayoutEffect(() => {
    const el = gridRef.current
    if (!el) return
    const measure = () => setCellHeight(el.clientHeight / 6)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => closeMonth, [])

  return (
    <div className={styles.month}>
      <div className={styles.heads}>
        {dates.slice(0, 7).map((date) => (
          <div key={weekdayShort(date)}>{weekdayShort(date)}</div>
        ))}
      </div>
      <div className={styles.grid} ref={gridRef}>
        <Pager id={dates[0]} dir={dir} className={styles.page}>
          {dates.map((date) => (
            <MonthCell key={date} date={date} height={cellHeight} inMonth={monthOf(date) === month} />
          ))}
        </Pager>
      </div>
      <AnimatePresence>{open ? <DayPeek key={open} date={open} /> : null}</AnimatePresence>
    </div>
  )
}
