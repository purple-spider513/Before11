import { formatRange } from '../../model/minutes.ts'
import type { DateStr } from '../../model/types.ts'
import { useStore } from '../../store/store.ts'
import { useTrackedStrip } from '../../store/tracked.ts'
import { minuteToPx } from './geometry.ts'
import styles from './TrackStrip.module.css'

/** Tracked time, minute by minute: green well spent, red not, gray unmarked. Gaps are untracked. */
export function TrackStrip({ date }: { date: DateStr }) {
  const open = useStore((s) => s.logOpen)
  const spans = useTrackedStrip(date)
  if (!open || spans.length === 0) return null
  return (
    <div className={styles.strip}>
      {spans.map((span) => (
        <div
          key={span.start}
          className={`${styles.span} ${styles[span.verdict ?? 'unmarked']}`}
          style={{ top: minuteToPx(span.start), height: minuteToPx(span.end) - minuteToPx(span.start) }}
          title={`${formatRange(span.start, span.end)}\n${span.label}`}
        />
      ))}
    </div>
  )
}
