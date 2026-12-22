import { useEffect, useRef } from 'react'
import { dayOf, monthShort, weekdayShort } from '../../model/dates.ts'
import { formatRange } from '../../model/minutes.ts'
import { ENTRY_MAX, SLOT_MINUTES, usedIn } from '../../model/timeLog.ts'
import type { DateStr } from '../../model/types.ts'
import { setTypedEntry } from '../../store/timeLog.ts'
import { setTrackedVerdict, type TrackedSpan } from '../../store/tracked.ts'
import type { Box } from '../drag/ghost.ts'
import { IconButton } from '../parts/IconButton.tsx'
import { Popover } from '../parts/Popover.tsx'
import { Segmented } from '../parts/Segmented.tsx'
import styles from './NoteCard.module.css'

const VERDICTS = [
  { id: 'good', label: 'Good' },
  { id: 'bad', label: 'Bad' },
] as const

/** One half hour: what you did, and what was tracked. Laid out like the panel a block opens. */
export function NoteCard({
  date,
  start,
  last,
  note,
  spans,
  anchor,
  onStep,
  onClose,
}: {
  date: DateStr
  start: number
  /** The newest half hour that can be written in. */
  last: number
  note: string
  spans: readonly TrackedSpan[]
  anchor: () => Box | null
  onStep: (start: number) => void
  /** `refocus` when it was closed from the keyboard. */
  onClose: (refocus: boolean) => void
}) {
  const used = usedIn(spans, start)
  return (
    <Popover
      label="What you did"
      width={304}
      anchor={anchor}
      onDismiss={() => onClose(false)}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        onClose(true)
      }}
    >
      <div className={styles.head}>
        <div className={styles.when}>
          <strong className="nums">{formatRange(start, start + SLOT_MINUTES)}</strong>
          <span>{`${weekdayShort(date)}, ${monthShort(date)} ${dayOf(date)}`}</span>
        </div>
        <IconButton icon="left" label="Earlier" disabled={start === 0} onClick={() => onStep(start - SLOT_MINUTES)} />
        <IconButton icon="right" label="Later" disabled={start >= last} onClick={() => onStep(start + SLOT_MINUTES)} />
      </div>
      <div className={styles.body}>
        <NoteInput
          key={start}
          initial={note}
          onSave={(text) => setTypedEntry(date, start, text)}
          onDone={() => onClose(false)}
        />
        {used.length ? (
          <ul className={styles.used} aria-label="Tracked">
            {used.map((item) => (
              <li key={item.id}>
                <span className={styles.name} title={item.label}>
                  {item.label}
                </span>
                <span className={`${styles.minutes} nums`}>{item.minutes}m</span>
                <div className={styles.verdict}>
                  <Segmented
                    label={item.label}
                    options={VERDICTS}
                    value={item.verdict as 'good' | 'bad'}
                    onChange={(verdict) => setTrackedVerdict(date, item.id, verdict)}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Popover>
  )
}

/** Saves when it is left in any way but Escape. */
function NoteInput({ initial, onSave, onDone }: { initial: string; onSave: (text: string) => void; onDone: () => void }) {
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
    <input
      autoFocus
      className="field"
      aria-label="What you did"
      placeholder="What did you do?"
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
  )
}
