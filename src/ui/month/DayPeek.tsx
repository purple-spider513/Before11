import { motion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatOverlayTitle } from '../../model/dates.ts'
import type { DateStr } from '../../model/types.ts'
import { closeMonth, openDay } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { Chip } from '../calendar/Chip.tsx'
import { DayColumn } from '../calendar/DayColumn.tsx'
import { TimeGutter } from '../calendar/TimeGutter.tsx'
import { minuteToPx } from '../calendar/geometry.ts'
import { addHost } from '../calendar/hosts.ts'
import { dayMarks } from '../calendar/marks.ts'
import { markDismiss } from '../dismiss.ts'
import { gestureActive, hoverGrid, leaveGrid } from '../drag/controller.ts'
import { leave, quick } from '../motion.ts'
import { IconButton } from '../parts/IconButton.tsx'
import styles from './DayPeek.module.css'

const WIDTH = 380
const FIRST_HOUR = 15

/** One day's hours, growing out of its cell in the month. */
export function DayPeek({ date }: { date: DateStr }) {
  const workItems = useStore((s) => s.workItems)
  const sessions = useStore((s) => s.sessions)
  const courses = useStore((s) => s.courses)
  const marks = dayMarks(date, workItems, sessions, courses)
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const columnsRef = useRef<HTMLDivElement>(null)
  const [place] = useState(() => placeBeside(document.querySelector(`[data-zone="month"][data-date="${date}"]`)))

  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    const columns = columnsRef.current
    if (!scroller || !columns) return
    scroller.scrollTop = minuteToPx(FIRST_HOUR * 60) - 12
    return addHost({ scroller, columns, dates: () => [date] })
  }, [date])

  useEffect(() => {
    const down = (e: PointerEvent) => {
      const target = e.target as Element
      if (gestureActive() || rootRef.current?.contains(target) || target.closest('[data-popover], [data-toast]')) return
      // A press on the to-do list may be the start of a drag into this day.
      if (target.closest('aside')) return
      markDismiss(e)
      closeMonth()
    }
    window.addEventListener('pointerdown', down, true)
    return () => window.removeEventListener('pointerdown', down, true)
  }, [])

  return createPortal(
    <motion.div
      ref={rootRef}
      className={styles.peek}
      role="dialog"
      aria-label={formatOverlayTitle(date)}
      data-zone="peek"
      style={{ width: WIDTH, left: place.left, top: place.top, height: place.height, transformOrigin: place.origin }}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1, transition: quick }}
      exit={{ opacity: 0, scale: 0.95, pointerEvents: 'none', transition: leave }}
    >
      <div className={styles.head}>
        <h2>{formatOverlayTitle(date)}</h2>
        <button type="button" className="btn btn-quiet" onClick={() => openDay(date)}>
          Open day
        </button>
        <IconButton icon="close" label="Close" shortcut="Esc" onClick={closeMonth} />
      </div>
      {marks.length > 0 ? (
        <div className={styles.chips}>
          {marks.map((mark) => (
            <Chip key={mark.id} mark={mark} date={date} />
          ))}
        </div>
      ) : null}
      <div className={styles.scroller} ref={scrollerRef}>
        <div className={styles.plane}>
          <TimeGutter />
          <div
            className={styles.columns}
            ref={columnsRef}
            onPointerMove={(e) => hoverGrid(e.clientX, e.clientY)}
            onPointerLeave={leaveGrid}
          >
            <DayColumn date={date} view="day" colW={WIDTH - 70} />
          </div>
        </div>
      </div>
    </motion.div>,
    document.body,
  )
}

function placeBeside(cell: Element | null): { left: number; top: number; height: number; origin: string } {
  const height = Math.min(620, window.innerHeight - 72)
  if (!cell) return { left: 80, top: 62, height, origin: '50% 50%' }
  const rect = cell.getBoundingClientRect()
  const fits = rect.right + 6 + WIDTH <= window.innerWidth - 10
  const left = fits ? rect.right + 6 : Math.max(10, rect.left - 6 - WIDTH)
  const top = Math.max(62, Math.min(rect.top, window.innerHeight - 10 - height))
  return { left, top, height, origin: `${fits ? 0 : 100}% ${rect.top + rect.height / 2 - top}px` }
}
