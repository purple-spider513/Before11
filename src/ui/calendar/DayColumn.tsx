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
import { Block } from './Block.tsx'
import { LogLane } from './LogLane.tsx'
import { LogRail } from './LogRail.tsx'
import { TrackStrip } from './TrackStrip.tsx'
import { blockBox, blockHeight, blockWidth, minuteToPx } from './geometry.ts'
import styles from './DayColumn.module.css'

/** The part of the landing spot that falls on this day. It can run past midnight into the next. */
function slotOn(slot: Slot | null, date: DateStr): Slot | null {
  if (!slot) return null
  return slot.date === date || (slot.end > 1440 && addDays(slot.date, 1) === date) ? slot : null
}

function slotSegment(slot: Slot, date: DateStr): Segment {
  const first = slot.date === date
  return {
    sessionId: '',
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

/** From this many pixels a day shows the log as a column of its own, taking this share. */
const WIDE_DAY = 480
const LANE_SHARE = 0.3
/** Extra room blocks leave for the rail, beyond the gap they already have. */
const RAIL_ROOM = 6

export const DayColumn = memo(function DayColumn({ date, view, colW }: { date: DateStr; view: View; colW: number }) {
  const segments = useStore((s) => segmentsForDate(date, s.sessions))
  const sessions = useStore((s) => s.sessions)
  const workItems = useStore((s) => s.workItems)
  const courses = useStore((s) => s.courses)
  const isToday = useStore((s) => s.today === date)
  // A wide day has room for the log beside the plan. Elsewhere it is a thin rail, and every day leaves
  // the same room for it, so blocks are as wide today as on any other day.
  const log = useStore((s) => s.logOpen)
  // Days that haven't started have nothing to log.
  const logged = useStore((s) => s.logOpen && date <= s.today)
  const wide = colW >= WIDE_DAY
  const lane = !log ? null : !wide ? `${RAIL_ROOM}px` : logged ? `${LANE_SHARE * 100}%` : null
  const planW = !log ? colW : !wide ? colW - RAIL_ROOM : logged ? colW * (1 - LANE_SHARE) : colW
  const selectedId = useStore((s) => (s.selection?.date === date ? s.selection.sessionId : null))
  const slot = useDrag((s) => slotOn(s.slot, date))
  const hiddenId = useDrag((s) => (segments.some((segment) => segment.sessionId === s.hiddenId) ? s.hiddenId : null))
  const hiddenDate = useDrag((s) => s.hiddenDate)

  const hidden = segments.filter((segment) => isHidden({ hiddenId, hiddenDate }, segment))
  // Other blocks keep still while one is in the air, and make room once it lands.
  const layout = layoutDay(segments)
  const more = new Map(layout.overflow.map((pair) => [pair.anchorId, pair.hiddenIds]))

  return (
    <div
      className={isToday ? `${styles.col} ${styles.today}` : styles.col}
      data-zone="grid"
      data-date={date}
      style={lane ? ({ '--lane': lane } as React.CSSProperties) : undefined}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) pressEmpty(e, date)
      }}
    >
      <div className={styles.late} style={{ top: minuteToPx(DEADLINE_MINUTE) }} aria-hidden="true" />
      <AnimatePresence initial={false}>
        {segments.map((segment) => {
          const session = sessions[segment.sessionId]
          const isLifted = hidden.includes(segment)
          const place = layout.byId[segment.sessionId]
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
      {logged && wide ? <LogLane date={date} /> : null}
      {logged && wide ? <TrackStrip date={date} /> : null}
      {logged && !wide ? <LogRail date={date} /> : null}
      {slot ? <Ruler segment={slotSegment(slot, date)} /> : null}
      {slot ? <SlotView date={date} slot={slot} segment={slotSegment(slot, date)} /> : null}
      {isToday ? <NowLine /> : null}
    </div>
  )
})

/** The landing spot. The floating copy covers it, so it only shows when placing with a click, where there is no copy. */
function SlotView({ date, slot, segment }: { date: DateStr; slot: Slot; segment: Segment }) {
  const height = blockHeight(segment.top, segment.bottom)
  const placing = useDrag((s) => s.kind === null)
  return (
    <div
      className={placing ? styles.slot : `${styles.slot} ${styles.unseen}`}
      data-slot={date}
      style={{ ...blockBox(0, 1), top: minuteToPx(segment.top), height, '--c': slot.fill } as React.CSSProperties}
    >
      {placing && height >= 18 ? <span className="nums">{formatRange(slot.start, slot.end)}</span> : null}
    </div>
  )
}

/** Lines every 5 minutes around the held block. They fade in while the pointer rests, then mark the finer steps. */
function Ruler({ segment }: { segment: Segment }) {
  const phase = useDrag((s) => (s.fine ? styles.rulerOn : s.hint ? styles.rulerSoon : ''))
  return (
    <div
      className={`${styles.ruler} ${phase}`}
      style={{ '--from': `${minuteToPx(segment.top)}px`, '--to': `${minuteToPx(segment.bottom)}px` } as React.CSSProperties}
      aria-hidden="true"
    />
  )
}

function NowLine() {
  const minute = useStore((s) => s.nowMinute)
  return <div className={styles.now} style={{ transform: `translateY(${minuteToPx(minute) - 1}px)` }} aria-hidden="true" />
}
