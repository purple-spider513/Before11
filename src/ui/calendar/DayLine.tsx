import { AnimatePresence } from 'motion/react'
import { Fragment, memo, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatRange } from '../../model/minutes.ts'
import { SLOT_MINUTES, entryId, slotStart, verdictRuns } from '../../model/timeLog.ts'
import type { DateStr } from '../../model/types.ts'
import { clearSelection } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { useTrackedSlots, useTrackedStrip } from '../../store/tracked.ts'
import { hideTooltip, showTooltip } from '../parts/Tooltip.tsx'
import { NoteCard } from './NoteCard.tsx'
import { minuteToPx } from './geometry.ts'
import styles from './DayLine.module.css'

const COLORS = {
  good: 'var(--spent-well)',
  bad: 'var(--spent-badly)',
  unmarked: 'var(--spent-unmarked)',
  noted: 'var(--text-3)',
}

/** Pixels over which one color runs into the next. */
const FADE = 3

/** One gradient for the whole day, so the colors melt into each other and into the gaps. */
function blend(runs: readonly { start: number; end: number; verdict: 'good' | 'bad' | 'noted' | null }[]): string {
  const stops = runs.flatMap(({ start, end, verdict }, i) => {
    const top = minuteToPx(start)
    const bottom = minuteToPx(end)
    const fade = Math.min(FADE, (bottom - top) / 2)
    const color = COLORS[verdict ?? 'unmarked']
    const out = [`${color} ${top + fade}px`, `${color} ${bottom - fade}px`]
    if (runs[i - 1]?.end !== start) out.unshift(`transparent ${top}px`)
    if (runs[i + 1]?.start !== end) out.push(`transparent ${bottom}px`)
    return out
  })
  return `linear-gradient(to bottom, ${stops.join(', ')})`
}

/**
 * How the day has gone so far: its own left border, colored down to the current time. Tracked time
 * is green or red, and other half hours with a note are light gray. Pressing one opens its note.
 * `wide` also spells the half hours out beside the plan.
 */
export const DayLine = memo(function DayLine({ date, wide }: { date: DateStr; wide: boolean }) {
  const entries = useStore((s) => s.timeEntries)
  const isToday = useStore((s) => s.today === date)
  const now = useStore((s) => (s.today === date ? s.nowMinute : 1440))
  const placing = useStore((s) => s.armed !== null)
  const spans = useTrackedStrip(date)
  const tracked = useTrackedSlots(date)
  const runs = useMemo(() => verdictRuns(spans), [spans])
  const [open, setOpen] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const lit = open ?? hover
  // It thins out again where it was, so it has to remember.
  const [lens, setLens] = useState(0)
  if (lit !== null && lit !== lens) setLens(lit)

  const end = Math.min(1440, slotStart(now) + SLOT_MINUTES)
  const starts = Array.from({ length: end / SLOT_MINUTES }, (_, i) => i * SLOT_MINUTES)
  const button = (start: number) => root.current?.querySelector<HTMLElement>(`[data-start="${start}"]`) ?? null
  const noteAt = (start: number) => entries[entryId(date, start, 'typed')]?.text
  const seenAt = (start: number) => entries[entryId(date, start, 'tracked')]?.text ?? tracked[start]
  const span = (from: number, to: number) => ({ top: minuteToPx(from), height: minuteToPx(to) - minuteToPx(from) })

  const noted = starts.filter(noteAt).map((start) => ({ start, end: Math.min(now, start + SLOT_MINUTES), verdict: 'noted' as const }))
  const colors = { height: minuteToPx(now), backgroundImage: [runs, noted].filter((list) => list.length).map(blend).join(', ') }

  return (
    <div ref={root} className={placing ? `${styles.root} ${styles.placing}` : styles.root} data-line-date={date}>
      <div className={styles.line} style={colors} />
      {/* The same line again but thicker, showing only the half hour in hand. */}
      <div
        className={lit === null ? styles.lens : `${styles.lens} ${styles.lit}`}
        style={{ clipPath: `inset(${minuteToPx(lens)}px 0 ${minuteToPx(1440 - lens - SLOT_MINUTES)}px 0 round 2px)` }}
      >
        <div className={styles.line} style={colors} />
      </div>
      {starts.map((start) => {
        const note = noteAt(start)
        const seen = seenAt(start)
        const when = formatRange(start, start + SLOT_MINUTES)
        const actions = {
          onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
            setHover(start)
            if (open === null && !wide) showTooltip(e.currentTarget, `${when}\n${note ?? seen ?? 'Write what you did'}`, true)
          },
          onPointerLeave: () => {
            setHover(null)
            hideTooltip()
          },
          onClick: () => {
            // Otherwise Backspace after writing would delete a block that was still selected.
            clearSelection()
            hideTooltip()
            setOpen(start)
          },
        }
        return (
          <Fragment key={start}>
            <button
              type="button"
              data-start={start}
              // One stop for the keyboard, on the newest half hour. The note has arrows to the rest.
              tabIndex={isToday && start === end - SLOT_MINUTES ? 0 : -1}
              className={styles.slot}
              style={span(start, start + SLOT_MINUTES)}
              aria-label={note || seen ? `${when}: ${note ?? `${seen} (tracked)`}` : `Write what you did, ${when}`}
              onFocus={(e) => {
                if (e.currentTarget.matches(':focus-visible')) setHover(start)
              }}
              onBlur={() => setHover(null)}
              {...actions}
            />
            {wide ? (
              <div
                data-words={start}
                className={`${styles.words} ${note ? '' : styles.seen} ${lit === start ? styles.on : ''}`}
                style={span(start, start + SLOT_MINUTES)}
                aria-hidden="true"
                {...actions}
              >
                {note ?? seen}
              </div>
            ) : null}
          </Fragment>
        )
      })}
      {/* In the body, because the sliding calendar would otherwise trap a fixed panel inside it. */}
      {createPortal(
        <AnimatePresence>
          {open !== null ? (
            <NoteCard
              key="note"
              date={date}
              start={open}
              last={end - SLOT_MINUTES}
              note={noteAt(open) ?? ''}
              spans={spans}
              anchor={() => (wide ? root.current?.querySelector(`[data-words="${open}"]`) : button(open))?.getBoundingClientRect() ?? null}
              onStep={setOpen}
              onClose={(refocus) => {
                setOpen(null)
                setHover(null)
                if (refocus) button(open)?.focus({ preventScroll: true })
              }}
            />
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
})
