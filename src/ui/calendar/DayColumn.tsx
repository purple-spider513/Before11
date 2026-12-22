import { AnimatePresence } from 'motion/react'
import { memo } from 'react'
import { addDays } from '../../model/dates.ts'
import { DEADLINE_MINUTE } from '../../model/deadline.ts'
import { segmentsForDate, type Segment } from '../../model/instances.ts'
import { formatRange } from '../../model/minutes.ts'
import { layoutDay } from '../../model/overlap.ts'
import { courseById, type DateStr, type View } from '../../model/types.ts'
import { useStore } from '../../store/store.ts'
import { pressEmpty } from '../drag/controller.ts'
import { useDrag, type DragState, type Slot } from '../drag/dragStore.ts'
import { useFeel } from '../drag/feel.ts'
import { Block } from './Block.tsx'
import { LogLane } from './LogLane.tsx'
import { TrackStrip } from './TrackStrip.tsx'
import { blockBox, blockHeight, blockWidth, minuteToPx } from './geometry.ts'
import styles from './DayColumn.module.css'

const SLOT = ' slot'

/** The part of the landing spot that falls on this day. It can run past midnight into the next. */
function slotOn(slot: Slot | null, date: DateStr): Slot | null {
  if (!slot) return null
  return slot.date === date || (slot.end > 1440 && addDays(slot.date, 1) === date) ? slot : null
}

function slotSegment(slot: Slot, date: DateStr): Segment {
  const first = slot.date === date
  return {
    sessionId: SLOT,
    instanceDate: date,
    top: first ? slot.start : 0,
    bottom: first ? Math.min(slot.end, 1440) : slot.end - 1440,
    isContinuation: !first,
  }
}

function isHidden(drag: Pick<DragState, 'hiddenId' | 'hiddenDate'>, segment: Segment): boolean {
  if (drag.hiddenId !== segment.sessionId) return false
  if (!drag.hiddenDate) return true
  return drag.hiddenDate === (segment.isContinuation ? addDays(segment.instanceDate, -1) : segment.instanceDate)
}

export const DayColumn = memo(function DayColumn({ date, view, colW }: { date: DateStr; view: View; colW: number }) {
  const segments = useStore((s) => segmentsForDate(date, s.sessions))
  const sessions = useStore((s) => s.sessions)
  const workItems = useStore((s) => s.workItems)
  const courses = useStore((s) => s.courses)
  const isToday = useStore((s) => s.today === date)
  // Days that haven't started have nothing to log. A week's columns are narrow, so there only today gets the log.
  const logged = useStore((s) => s.logOpen && (view === 'week' ? date === s.today : date <= s.today))
  const lane = view === 'week' ? 0.5 : 0.4
  const planW = logged ? colW * (1 - lane) : colW
  const selectedId = useStore((s) => (s.selection?.date === date ? s.selection.sessionId : null))
  const slot = useDrag((s) => slotOn(s.slot, date))
  const hiddenId = useDrag((s) => (segments.some((segment) => segment.sessionId === s.hiddenId) ? s.hiddenId : null))
  const hiddenDate = useDrag((s) => s.hiddenDate)
  const lifted = useDrag((s) => s.kind !== null)
  const calm = useFeel((s) => s.feel.calm)

  const hidden = segments.filter((segment) => isHidden({ hiddenId, hiddenDate }, segment))
  // Unless they keep still, while a block is in the air its neighbors close the gap it left and open one where it would land.
  const present = lifted ? segments.filter((segment) => !hidden.includes(segment)) : segments
  const resting = layoutDay(segments)
  const layout = calm ? resting : slot || (lifted && hidden.length) ? layoutDay(slot ? [...present, slotSegment(slot, date)] : present) : resting
  const more = new Map(layout.overflow.map((pair) => [pair.anchorId, pair.hiddenIds.filter((id) => id !== SLOT)]))
  const slotLayout = slot ? layout.byId[SLOT] : undefined

  return (
    <div
      className={isToday ? `${styles.col} ${styles.today}` : styles.col}
      data-zone="grid"
      data-date={date}
      style={logged ? ({ '--lane': `${lane * 100}%` } as React.CSSProperties) : undefined}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) pressEmpty(e, date)
      }}
    >
      <div className={styles.late} style={{ top: minuteToPx(DEADLINE_MINUTE) }} aria-hidden="true" />
      <AnimatePresence initial={false}>
        {segments.map((segment) => {
          const session = sessions[segment.sessionId]
          const isLifted = hidden.includes(segment)
          const place = (isLifted ? resting : layout).byId[segment.sessionId]
          if (!session || !place) return null
          const selected = selectedId === segment.sessionId
          if (place.hidden && !selected && !isLifted) return null
          const cols = place.hidden ? 1 : place.cols
          const item = session.workItemId ? workItems[session.workItemId] : undefined
          return (
            <Block
              key={`${segment.sessionId}${segment.isContinuation ? ' next' : ''}`}
              session={session}
              item={item}
              course={courseById(courses, item?.courseId)}
              date={date}
              top={segment.top}
              bottom={segment.bottom}
              continuation={segment.isContinuation}
              col={place.hidden ? 0 : place.col}
              cols={cols}
              width={blockWidth(planW, cols)}
              view={view}
              selected={selected}
              raised={place.hidden}
              hidden={isLifted}
              moreIds={(more.get(segment.sessionId) ?? []).join(' ')}
            />
          )
        })}
      </AnimatePresence>
      {logged ? <LogLane date={date} /> : null}
      <TrackStrip date={date} />
      {slot ? <SlotView date={date} slot={slot} segment={slotSegment(slot, date)} col={slotLayout?.hidden ? 0 : (slotLayout?.col ?? 0)} cols={slotLayout?.hidden ? 1 : (slotLayout?.cols ?? 1)} /> : null}
      {isToday ? <NowLine /> : null}
    </div>
  )
})

/** The landing spot: an outline in the block's color. */
function SlotView({ date, slot, segment, col, cols }: { date: DateStr; slot: Slot; segment: Segment; col: 0 | 1; cols: 1 | 2 }) {
  const height = blockHeight(segment.top, segment.bottom)
  const outlined = useFeel((s) => s.feel.follow === 'pointer')
  // The floating copy shows the time, except when placing with a click, where there is no copy.
  const labelled = useDrag((s) => s.kind === null)
  return (
    <div
      className={outlined || labelled ? styles.slot : `${styles.slot} ${styles.unseen}`}
      data-slot={date}
      style={{ ...blockBox(col, cols), top: minuteToPx(segment.top), height, '--c': slot.fill } as React.CSSProperties}
    >
      {labelled && height >= 18 ? <span className="nums">{formatRange(slot.start, slot.end)}</span> : null}
    </div>
  )
}

function NowLine() {
  const minute = useStore((s) => s.nowMinute)
  return <div className={styles.now} style={{ transform: `translateY(${minuteToPx(minute) - 1}px)` }} aria-hidden="true" />
}
