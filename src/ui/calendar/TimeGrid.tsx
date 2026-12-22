import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { visibleDates } from '../../model/range.ts'
import { useStore } from '../../store/store.ts'
import { hoverGrid, leaveGrid } from '../drag/controller.ts'
import { Pager } from '../parts/Pager.tsx'
import { useDirection } from '../parts/useDirection.ts'
import { AllDayCells, allDayHeight } from './AllDay.tsx'
import { DayColumn } from './DayColumn.tsx'
import { DayHeads } from './DayHeads.tsx'
import { TimeGutter } from './TimeGutter.tsx'
import { minuteToPx } from './geometry.ts'
import { addHost, saveScroll, savedScroll } from './hosts.ts'
import styles from './TimeGrid.module.css'

/** Puts the current time about a third of the way down, so tonight is what you see first. */
export function scrollForNow(height: number): number {
  return Math.max(0, minuteToPx(useStore.getState().nowMinute) - height * 0.35)
}

export function TimeGrid() {
  const stored = useStore((s) => s.view)
  // While this grid fades out for the month, it keeps showing the days it had.
  const [view, setView] = useState(stored === 'month' ? 'week' : stored)
  if (stored !== 'month' && stored !== view) setView(stored)
  const liveAnchor = useStore((s) => s.anchor)
  const [anchor, setAnchor] = useState(liveAnchor)
  if (stored !== 'month' && liveAnchor !== anchor) setAnchor(liveAnchor)

  const dates = useMemo(() => visibleDates(view, anchor), [view, anchor])
  const id = `${view} ${dates[0]}`
  const dir = useDirection(view, dates[0])
  const armed = useStore((s) => s.armed !== null)
  const stripHeight = useStore((s) => allDayHeight(dates, s.workItems, s.sessions))
  const scrollerRef = useRef<HTMLDivElement>(null)
  const columnsRef = useRef<HTMLDivElement>(null)
  const datesRef = useRef(dates)
  datesRef.current = dates
  const [width, setWidth] = useState(0)
  const [pad, setPad] = useState(0)

  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    const columns = columnsRef.current
    if (!scroller || !columns) return
    scroller.scrollTop = savedScroll() ?? scrollForNow(scroller.clientHeight)
    const measure = () => {
      // Rounded, so the panel sliding open does not redraw every label on every frame.
      setWidth(Math.round(columns.clientWidth / 70) * 70)
      setPad(scroller.offsetWidth - scroller.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(columns)
    const removeHost = addHost({ scroller, columns, dates: () => datesRef.current })
    return () => {
      observer.disconnect()
      removeHost()
    }
  }, [])

  // The Today button also brings the current time back into view.
  useEffect(() => {
    const toNow = () => {
      const scroller = scrollerRef.current
      scroller?.scrollTo({ top: scrollForNow(scroller.clientHeight), behavior: 'smooth' })
    }
    window.addEventListener('b11:now', toNow)
    return () => window.removeEventListener('b11:now', toNow)
  }, [])

  return (
    <div className={styles.grid}>
      <div className={styles.heads} style={{ paddingRight: pad }}>
        <Pager id={id} dir={dir} className={styles.row}>
          <DayHeads dates={dates} view={view} />
        </Pager>
      </div>
      <div className={styles.strip} style={{ height: stripHeight, marginRight: pad }}>
        <span className={styles.stripLabel}>All day</span>
        <div className={styles.stripCells}>
          <Pager id={id} dir={dir} className={styles.row}>
            <AllDayCells dates={dates} />
          </Pager>
        </div>
      </div>
      <div className={styles.scroller} ref={scrollerRef} onScroll={(e) => saveScroll(e.currentTarget.scrollTop)}>
        <div className={styles.plane}>
          <TimeGutter />
          <div
            className={armed ? `${styles.columns} ${styles.placing}` : styles.columns}
            ref={columnsRef}
            onPointerMove={(e) => hoverGrid(e.clientX, e.clientY)}
            onPointerLeave={leaveGrid}
          >
            <Pager id={id} dir={dir} className={styles.row}>
              {dates.map((date) => (
                <DayColumn key={date} date={date} view={view} colW={width / dates.length} />
              ))}
            </Pager>
          </div>
        </div>
      </div>
    </div>
  )
}
