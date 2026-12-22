import { AnimatePresence } from 'motion/react'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatRange } from '../../model/minutes.ts'
import { SLOT_MINUTES, slotStart, usedIn } from '../../model/timeLog.ts'
import type { DateStr } from '../../model/types.ts'
import { clearSelection } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { setTrackedVerdict, useTrackedStrip, type TrackedSpan } from '../../store/tracked.ts'
import { Popover } from '../parts/Popover.tsx'
import { minuteToPx } from './geometry.ts'
import styles from './TrackStrip.module.css'

/** Tracked time, minute by minute: green well spent, red not, gray unmarked. Gaps are untracked. */
export function TrackStrip({ date }: { date: DateStr }) {
  const shown = useStore((s) => s.logOpen)
  const placing = useStore((s) => s.armed !== null)
  const spans = useTrackedStrip(date)
  const [open, setOpen] = useState<number | null>(null)
  const anchor = useRef<HTMLButtonElement | null>(null)
  if (!shown || spans.length === 0) return null

  const close = () => setOpen(null)

  return (
    <div className={placing ? `${styles.strip} ${styles.placing}` : styles.strip}>
      {spans.map((span) => (
        <button
          key={span.start}
          type="button"
          className={`${styles.span} ${styles[span.verdict ?? 'unmarked']}`}
          style={{ top: minuteToPx(span.start), height: minuteToPx(span.end) - minuteToPx(span.start) }}
          title={`${formatRange(span.start, span.end)}\n${span.label}`}
          aria-label={`${formatRange(span.start, span.end)}: ${span.label}`}
          onClick={(e) => {
            clearSelection()
            anchor.current = e.currentTarget
            setOpen(slotStart(span.start))
          }}
        />
      ))}
      {/* In the body, because the sliding calendar would otherwise trap a fixed panel inside it. */}
      {createPortal(
        <AnimatePresence>
          {open !== null ? (
            <Popover
              key={open}
              label="Tracked time"
              width={280}
              anchor={() => anchor.current?.getBoundingClientRect() ?? null}
              onDismiss={close}
              onKeyDown={(e) => {
                if (e.key !== 'Escape') return
                e.stopPropagation()
                close()
                anchor.current?.focus()
              }}
            >
              <Used date={date} start={open} spans={spans} />
            </Popover>
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
}

/** What was used in one half hour, each with its own green or red switch. */
export function Used({
  date,
  start,
  spans,
  timed = true,
}: {
  date: DateStr
  start: number
  spans: readonly TrackedSpan[]
  timed?: boolean
}) {
  return (
    <div className={timed ? styles.used : `${styles.used} ${styles.below}`}>
      {timed ? <p className={`${styles.when} nums`}>{formatRange(start, start + SLOT_MINUTES)}</p> : null}
      {usedIn(spans, start).map((item) => (
        <div key={item.id} className={styles.row}>
          <span className={styles.label} title={item.label}>
            {item.label}
          </span>
          <span className={`${styles.minutes} nums`}>{item.minutes}m</span>
          {(['good', 'bad'] as const).map((verdict) => (
            <button
              key={verdict}
              type="button"
              className={`${styles.pick} ${styles[verdict]}`}
              aria-pressed={item.verdict === verdict}
              aria-label={`${verdict === 'good' ? 'Green' : 'Red'}: ${item.label}`}
              onClick={() => setTrackedVerdict(date, item.id, verdict)}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
