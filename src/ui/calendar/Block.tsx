import { motion } from 'motion/react'
import { memo, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { formatDoneDate } from '../../model/dates.ts'
import { withCourse } from '../../model/list.ts'
import { formatRange, formatSpokenRange } from '../../model/minutes.ts'
import { swatch } from '../../model/palette.ts'
import type { Course, DateStr, Session, View, WorkItem } from '../../model/types.ts'
import { openOverflow, selectSession } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { pressBlock } from '../drag/controller.ts'
import { leave, quick } from '../motion.ts'
import { hideTooltip, showIfCut } from '../parts/Tooltip.tsx'
import { blockBox, blockHeight, minuteToPx } from './geometry.ts'
import { addBlock } from './hosts.ts'
import { linkedParts, plainParts } from './labels.ts'
import styles from './Block.module.css'

export const Block = memo(function Block({
  session,
  item,
  course,
  date,
  top,
  bottom,
  continuation,
  col,
  cols,
  width,
  view,
  selected,
  raised,
  hidden,
  moreIds,
}: {
  session: Session
  item: WorkItem | undefined
  course: Course | undefined
  date: DateStr
  top: number
  bottom: number
  /** This is the part of the session after midnight. */
  continuation: boolean
  col: 0 | 1
  cols: 1 | 2
  /** Roughly how wide it is in pixels, to choose what the label says. */
  width: number
  view: View
  selected: boolean
  raised: boolean
  hidden: boolean
  /** Ids of the blocks that did not fit beside this one, separated by spaces. */
  moreIds: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (ref.current) return addBlock(session.id, date, ref.current)
  }, [session.id, date])

  const start = session.start ?? 0
  const end = session.end ?? 0
  const height = blockHeight(top, bottom)
  const label = item ? withCourse(course?.name, item.title) : session.title || 'Busy'
  const size = { start, end, heightPx: height - 2, widthPx: width }
  const rows = item
    ? linkedParts({ course: course?.name ?? '', title: item.title, view, ...size })
    : plainParts({ title: session.title || 'Busy', ...size })

  function tip(): string {
    if (item?.completedAt) {
      return `${label}\n${formatRange(start, end)}\nDone ${formatDoneDate(item.completedAt, useStore.getState().today)}`
    }
    const repeat = session.repeat === 'daily' ? ', every day' : session.repeat === 'weekdays' ? ', weekdays' : ''
    return `${label}\n${formatRange(start, end)}${repeat}`
  }

  const classes = [styles.block]
  if (height < 24) classes.push(styles.short)
  if (selected) classes.push(styles.selected)
  if (raised) classes.push(styles.raised)
  if (hidden) classes.push(styles.hidden)
  if (item?.completedAt) classes.push(styles.done)

  return (
    <motion.div
      ref={ref}
      className={classes.join(' ')}
      data-block=""
      role="button"
      tabIndex={0}
      aria-label={`${label}, ${formatSpokenRange(start, end)}`}
      style={
        {
          ...blockBox(col, cols),
          top: minuteToPx(top),
          height,
          '--c': swatch(course?.color ?? session.color ?? 'slate').fill,
        } as CSSProperties
      }
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1, transition: quick }}
      exit={{ opacity: 0, scale: 0.94, transition: leave }}
      onPointerDown={(e) => {
        e.stopPropagation()
        pressBlock(e, session.id, date, 'body', continuation)
      }}
      onFocus={() => selectSession(session.id, date)}
      onPointerEnter={(e) => showIfCut(e.currentTarget, tip())}
      onPointerLeave={hideTooltip}
    >
      {rows.map((parts, index) => (
        <div key={index} data-line="" className={styles.line}>
          {parts.map((part, partIndex) => (
            <span key={partIndex} style={{ fontWeight: part.weight }}>
              {part.text}
            </span>
          ))}
        </div>
      ))}
      {continuation ? null : <Handle edge="top" id={session.id} date={date} continuation={continuation} />}
      {end > 1440 && !continuation ? null : <Handle edge="bottom" id={session.id} date={date} continuation={continuation} />}
      {moreIds ? (
        <button
          type="button"
          className={styles.more}
          data-overflow={session.id}
          aria-label={`${moreIds.split(' ').length} more at this time`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => openOverflow(date, moreIds.split(' '), session.id)}
        >
          +{moreIds.split(' ').length}
        </button>
      ) : null}
    </motion.div>
  )
})

function Handle({
  edge,
  id,
  date,
  continuation,
}: {
  edge: 'top' | 'bottom'
  id: string
  date: DateStr
  continuation: boolean
}) {
  return (
    <span
      className={edge === 'top' ? styles.handleTop : styles.handleBottom}
      onPointerDown={(e) => {
        e.stopPropagation()
        pressBlock(e, id, date, edge, continuation)
      }}
    />
  )
}
