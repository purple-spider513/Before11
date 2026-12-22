import { AnimatePresence } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatRange } from '../../model/minutes.ts'
import { ENTRY_MAX, SLOT_MINUTES, entryId, slotStart, usedIn } from '../../model/timeLog.ts'
import type { DateStr } from '../../model/types.ts'
import { clearSelection } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { setTypedEntry } from '../../store/timeLog.ts'
import { useTrackedSlots, useTrackedStrip } from '../../store/tracked.ts'
import { IconButton } from '../parts/IconButton.tsx'
import { Popover } from '../parts/Popover.tsx'
import { hideTooltip, showTooltip } from '../parts/Tooltip.tsx'
import { Used } from './TrackStrip.tsx'
import { minuteToPx } from './geometry.ts'
import styles from './LogRail.module.css'

/**
 * The time log where a day is too narrow for a second column: a skinny line down its right edge, so the
 * plan keeps its width. Green and red are tracked time, and a dot means something is written. Pressing a
 * half hour opens it. Only time that has started can be filled in.
 */
export function LogRail({ date }: { date: DateStr }) {
  const entries = useStore((s) => s.timeEntries)
  const isToday = useStore((s) => s.today === date)
  const end = useStore((s) => (date < s.today ? 1440 : slotStart(s.nowMinute) + SLOT_MINUTES))
  const placing = useStore((s) => s.armed !== null)
  const spans = useTrackedStrip(date)
  const tracked = useTrackedSlots(date)
  const [open, setOpen] = useState<number | null>(null)
  const rail = useRef<HTMLDivElement>(null)
  const button = (start: number) => rail.current?.querySelector<HTMLElement>(`[data-start="${start}"]`) ?? null

  const slots = Array.from({ length: end / SLOT_MINUTES }, (_, i) => i * SLOT_MINUTES)

  return (
    <div ref={rail} className={placing ? `${styles.rail} ${styles.placing}` : styles.rail}>
      <div className={styles.track} style={{ height: minuteToPx(end) }} />
      {spans.map((span) => (
        <div
          key={span.start}
          className={`${styles.span} ${styles[span.verdict ?? 'unmarked']}`}
          style={{ top: minuteToPx(span.start), height: minuteToPx(span.end) - minuteToPx(span.start) }}
        />
      ))}
      {slots.map((start) => {
        const typed = entries[entryId(date, start, 'typed')]?.text
        const seen = entries[entryId(date, start, 'tracked')]?.text ?? tracked[start]
        const when = formatRange(start, start + SLOT_MINUTES)
        const classes = [styles.slot]
        if (typed) classes.push(styles.written)
        if (open === start) classes.push(styles.open)
        return (
          <button
            key={start}
            type="button"
            data-start={start}
            // One stop for the keyboard, on the newest half hour. The card steps through the rest.
            tabIndex={isToday && start === end - SLOT_MINUTES ? 0 : -1}
            className={classes.join(' ')}
            style={{ top: minuteToPx(start), height: minuteToPx(start + SLOT_MINUTES) - minuteToPx(start) }}
            aria-label={typed || seen ? `${when}: ${typed ?? `${seen} (tracked)`}` : `Write what you did, ${when}`}
            onPointerEnter={(e) => {
              if (open === null) showTooltip(e.currentTarget, `${when}\n${typed ?? seen ?? 'Write what you did'}`)
            }}
            onPointerLeave={hideTooltip}
            onClick={() => {
              // Otherwise Backspace after writing would delete a block that was still selected.
              clearSelection()
              hideTooltip()
              setOpen(start)
            }}
          />
        )
      })}
      {/* In the body, because the sliding calendar would otherwise trap a fixed panel inside it. */}
      {createPortal(
        <AnimatePresence>
          {open !== null ? (
            <Popover
              key="slot"
              label="Time log"
              width={280}
              anchor={() => button(open)?.getBoundingClientRect() ?? null}
              onDismiss={() => setOpen(null)}
              onKeyDown={(e) => {
                if (e.key !== 'Escape') return
                e.stopPropagation()
                setOpen(null)
                button(open)?.focus({ preventScroll: true })
              }}
            >
              <div className={styles.head}>
                <strong className="nums">{formatRange(open, open + SLOT_MINUTES)}</strong>
                <IconButton
                  icon="left"
                  label="Earlier half hour"
                  disabled={open === 0}
                  onClick={() => setOpen(open - SLOT_MINUTES)}
                />
                <IconButton
                  icon="right"
                  label="Later half hour"
                  disabled={open + SLOT_MINUTES >= end}
                  onClick={() => setOpen(open + SLOT_MINUTES)}
                />
              </div>
              <Entry
                key={open}
                initial={entries[entryId(date, open, 'typed')]?.text ?? ''}
                hint={entries[entryId(date, open, 'tracked')]?.text ?? tracked[open]}
                onSave={(text) => setTypedEntry(date, open, text)}
                onDone={() => setOpen(null)}
              />
              {usedIn(spans, open).length ? <Used date={date} start={open} spans={spans} timed={false} /> : null}
            </Popover>
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
}

/** Saves when it is left in any way but Escape. */
function Entry({
  initial,
  hint,
  onSave,
  onDone,
}: {
  initial: string
  hint: string | undefined
  onSave: (text: string) => void
  onDone: () => void
}) {
  const saved = useRef(initial)
  const draft = useRef(initial)
  const commit = () => {
    if (draft.current === saved.current) return
    saved.current = draft.current
    onSave(draft.current)
  }
  const leave = useRef(commit)
  leave.current = commit
  useEffect(() => () => leave.current(), [])

  return (
    <div className={styles.entry}>
      <input
        autoFocus
        className="field"
        aria-label="What you did"
        placeholder={hint ?? 'What did you do?'}
        defaultValue={initial}
        maxLength={ENTRY_MAX}
        onChange={(e) => (draft.current = e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Escape') draft.current = saved.current
          if (e.key !== 'Enter') return
          e.preventDefault()
          e.stopPropagation()
          commit()
          onDone()
        }}
      />
    </div>
  )
}
