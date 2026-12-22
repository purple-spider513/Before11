import { useEffect, useRef, useState } from 'react'
import { ENTRY_MAX, SLOT_MINUTES, entryId, slotStart } from '../../model/timeLog.ts'
import { formatRange } from '../../model/minutes.ts'
import type { DateStr } from '../../model/types.ts'
import { clearSelection } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { setTypedEntry } from '../../store/timeLog.ts'
import { useTrackedSlots } from '../../store/tracked.ts'
import { markDismiss } from '../dismiss.ts'
import { minuteToPx } from './geometry.ts'
import styles from './LogLane.module.css'

/** What was actually done, in 30-minute slots beside the plan. Only time that has started can be filled in. */
export function LogLane({ date }: { date: DateStr }) {
  const entries = useStore((s) => s.timeEntries)
  const end = useStore((s) => (date < s.today ? 1440 : slotStart(s.nowMinute) + SLOT_MINUTES))
  const tracked = useTrackedSlots(date)
  const placing = useStore((s) => s.armed !== null)
  const [editing, setEditing] = useState<number | null>(null)

  const slots = Array.from({ length: end / SLOT_MINUTES }, (_, i) => i * SLOT_MINUTES)

  return (
    <div className={placing ? `${styles.lane} ${styles.placing}` : styles.lane} data-log="">
      {slots.map((start) => {
        const typed = entries[entryId(date, start, 'typed')]?.text
        const seen = entries[entryId(date, start, 'tracked')]?.text ?? tracked[start]
        const when = formatRange(start, start + SLOT_MINUTES)
        const place = { top: minuteToPx(start), height: minuteToPx(start + SLOT_MINUTES) - minuteToPx(start) }
        if (editing === start) {
          return (
            <EntryInput
              key={start}
              style={place}
              label={`What you did, ${when}`}
              initial={typed ?? ''}
              hint={seen}
              onSave={(text) => setTypedEntry(date, start, text)}
              onClose={() => setEditing((at) => (at === start ? null : at))}
            />
          )
        }
        const text = typed ?? seen
        return (
          <button
            key={start}
            type="button"
            className={typed ? styles.slot : seen ? `${styles.slot} ${styles.tracked}` : `${styles.slot} ${styles.empty}`}
            style={place}
            aria-label={text ? `${when}: ${text}${typed ? '' : ' (tracked)'}` : `Write what you did, ${when}`}
            title={text ? `${when}\n${text}${typed ? '' : ' (tracked)'}` : when}
            onClick={() => {
              // Otherwise Backspace after writing would delete a block that was still selected.
              clearSelection()
              setEditing(start)
            }}
          >
            {text ?? '+'}
          </button>
        )
      })}
    </div>
  )
}

function EntryInput({
  style,
  label,
  initial,
  hint,
  onSave,
  onClose,
}: {
  style: React.CSSProperties
  label: string
  initial: string
  hint: string | undefined
  onSave: (text: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const draft = useRef(initial)
  const cancelled = useRef(false)
  const save = useRef(onSave)
  save.current = onSave

  const commit = () => {
    if (!cancelled.current && draft.current !== initial) save.current(draft.current)
  }
  const commitRef = useRef(commit)
  commitRef.current = commit

  useEffect(() => {
    // A press outside only finishes the entry; it must not also start a block on the calendar.
    const down = (e: PointerEvent) => {
      if (e.target !== ref.current) markDismiss(e)
    }
    window.addEventListener('pointerdown', down, true)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      // Changing weeks removes the input without a blur.
      commitRef.current()
    }
  }, [])

  return (
    <input
      ref={ref}
      autoFocus
      className={styles.input}
      style={style}
      aria-label={label}
      placeholder={hint ?? 'What did you do?'}
      defaultValue={initial}
      maxLength={ENTRY_MAX}
      onChange={(e) => (draft.current = e.target.value)}
      onBlur={() => {
        commit()
        onClose()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation()
        cancelled.current = e.key === 'Escape'
        e.currentTarget.blur()
      }}
    />
  )
}
