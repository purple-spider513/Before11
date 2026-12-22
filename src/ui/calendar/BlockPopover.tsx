import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { dayOf, monthShort, weekdayShort } from '../../model/dates.ts'
import { compareDueDate, rowDateText } from '../../model/list.ts'
import { formatRange } from '../../model/minutes.ts'
import { plainSwatches, swatch } from '../../model/palette.ts'
import { courseById, type Session, type WorkItem } from '../../model/types.ts'
import {
  clearSelection,
  commitPlainClose,
  completeWorkItem,
  deleteSession,
  discardNew,
  openWorkItem,
  patchPlain,
  setPlainLink,
} from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { IconButton } from '../parts/IconButton.tsx'
import { Popover } from '../parts/Popover.tsx'
import { Segmented } from '../parts/Segmented.tsx'
import { Swatches } from '../parts/Swatches.tsx'
import { blockElement, layoutBox } from './hosts.ts'
import styles from './BlockPopover.module.css'

const REPEATS: { id: Session['repeat']; label: string }[] = [
  { id: 'none', label: 'Once' },
  { id: 'daily', label: 'Every day' },
  { id: 'weekdays', label: 'Weekdays' },
]

let closeOpen: ((keep: boolean) => void) | null = null

/** Closes the open block panel. `keep` false throws away a block that was only just made. */
export function closeBlockPopover(keep: boolean): boolean {
  if (!closeOpen) return false
  closeOpen(keep)
  return true
}

export function BlockPopover({
  sessionId,
  date,
  isNew,
}: {
  sessionId: string
  date: string
  isNew: boolean
}) {
  const live = useStore((s) => s.sessions[sessionId])
  const workItems = useStore((s) => s.workItems)
  const courses = useStore((s) => s.courses)
  // Holds the last version, so the panel stays filled in while it leaves after a delete.
  const [session, setSession] = useState(live)
  if (live && live !== session) setSession(live)
  const [before] = useState<Session | null>(() => (isNew || !live ? null : { ...live }))
  const [title, setTitle] = useState(isNew || live?.title === 'Busy' ? '' : (live?.title ?? ''))
  const closed = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function untouched(): boolean {
    const current = useStore.getState().sessions[sessionId]
    return isNew && !title.trim() && !current?.workItemId && current?.repeat === 'none' && current.color === 'slate'
  }
  /** Closing keeps what was changed. A new block with nothing filled in is dropped. */
  function close(keep: boolean) {
    if (closed.current) return
    closed.current = true
    if (isNew && (!keep || untouched())) discardNew(sessionId)
    else commitPlainClose(sessionId, before)
  }
  function save() {
    closed.current = true
    commitPlainClose(sessionId, before)
  }
  const closeRef = useRef(close)
  closeRef.current = close

  useEffect(() => {
    const mine = (keep: boolean) => closeRef.current(keep)
    closeOpen = mine
    // A new block is ready for its name. For an old one the panel takes focus, so Delete removes the block.
    const start = isNew ? inputRef.current : document.querySelector<HTMLElement>('[data-popover]')
    start?.focus({ preventScroll: true })
    return () => {
      if (closeOpen === mine) closeOpen = null
    }
  }, [])

  const matches = useMemo(() => {
    const query = title.trim().toLowerCase()
    return Object.values(workItems)
      .filter((item) => item.completedAt == null)
      .filter((item) => {
        const name = courseById(courses, item.courseId)?.name ?? ''
        return `${name} ${item.title}`.toLowerCase().includes(query)
      })
      .sort((a, b) => compareDueDate(a.date, b.date) || a.title.localeCompare(b.title))
  }, [workItems, courses, title])

  if (!session) return null
  const item = session.workItemId ? workItems[session.workItemId] : undefined
  const timed = session.start != null && session.end != null
  const when = `${weekdayShort(date)}, ${monthShort(date)} ${dayOf(date)}`

  return (
    <Popover
      label="Block"
      width={304}
      anchor={() =>
        layoutBox(blockElement(sessionId, date) ?? document.querySelector<HTMLElement>(`[data-chip="${sessionId}"]`))
      }
      onDismiss={(target) => {
        // Pressing the new block itself may be the start of moving or resizing it, so it stays.
        if (isNew && blockElement(sessionId, date)?.contains(target)) save()
        else closeRef.current(true)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          close(false)
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && !e.repeat && !title && untouched()) {
          e.preventDefault()
          e.stopPropagation()
          close(false)
        } else if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
          e.stopPropagation()
          // Enter keeps the block even if it has no name.
          if (isNew && !title.trim()) patchPlain(sessionId, { title: 'Busy' })
          save()
          clearSelection()
        }
      }}
    >
      <div className={styles.head}>
        <div className={styles.when}>
          <strong className="nums">{timed ? formatRange(session.start ?? 0, session.end ?? 0) : 'No time yet'}</strong>
          <span>{when}</span>
        </div>
        <IconButton icon="trash" label="Delete block" onClick={() => (isNew ? close(false) : deleteSession(sessionId))} />
        <IconButton
          icon="close"
          label="Close"
          onClick={() => {
            close(true)
            clearSelection()
          }}
        />
      </div>
      {item ? (
        <Linked
          item={item}
          courseName={courseById(courses, item.courseId)?.name ?? ''}
          fill={swatch(courseById(courses, item.courseId)?.color ?? 'slate').fill}
          onDone={() => {
            close(true)
            completeWorkItem(item.id)
          }}
          onEdit={() => {
            close(true)
            openWorkItem(item.id)
          }}
          onUnlink={
            timed
              ? () => {
                  setTitle('')
                  setPlainLink(sessionId, null, { title: '', color: 'slate', repeat: 'none' })
                }
              : undefined
          }
        />
      ) : (
        <div className={styles.body}>
          <input
            ref={inputRef}
            className="field"
            placeholder="Name it, or pick work below"
            aria-label="Title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value)
              patchPlain(sessionId, { title: e.target.value })
            }}
          />
          {matches.length > 0 ? (
            <ul className={styles.list} aria-label="Work to do in this block">
              {matches.map((match) => (
                <Choice
                  key={match.id}
                  item={match}
                  courseName={courseById(courses, match.courseId)?.name ?? ''}
                  fill={swatch(courseById(courses, match.courseId)?.color ?? 'slate').fill}
                  onPick={() => setPlainLink(sessionId, match.id, { title: '', color: 'slate', repeat: 'none' })}
                />
              ))}
            </ul>
          ) : null}
          <Swatches
            options={plainSwatches()}
            value={session.color ?? 'slate'}
            onChange={(color) => patchPlain(sessionId, { color })}
          />
          <Segmented
            label="Repeat"
            options={REPEATS}
            value={session.repeat}
            onChange={(repeat) => patchPlain(sessionId, { repeat })}
          />
        </div>
      )}
    </Popover>
  )
}

function Choice({ item, courseName, fill, onPick }: { item: WorkItem; courseName: string; fill: string; onPick: () => void }) {
  return (
    <li>
      <button type="button" className={styles.choice} onClick={onPick}>
        <i className="dot" style={{ '--c': fill } as CSSProperties} />
        <span className={styles.choiceTitle}>{item.title}</span>
        <span className={styles.choiceCourse}>{courseName}</span>
      </button>
    </li>
  )
}

function Linked({
  item,
  courseName,
  fill,
  onDone,
  onEdit,
  onUnlink,
}: {
  item: WorkItem
  courseName: string
  fill: string
  onDone: () => void
  onEdit: () => void
  onUnlink?: () => void
}) {
  const today = useStore((s) => s.today)
  const done = item.completedAt != null
  return (
    <div className={styles.body}>
      <div className={styles.work} style={{ '--c': fill } as CSSProperties}>
        <div className={styles.workTitle}>{item.title}</div>
        <div className={styles.workMeta}>
          {courseName ? <span>{courseName}</span> : null}
          <span>{done ? 'Done' : rowDateText(item, today)}</span>
        </div>
      </div>
      <div className={styles.actions}>
        {done ? null : (
          <>
            <button type="button" className="btn btn-primary" onClick={onDone}>
              Mark done
            </button>
            <button type="button" className="btn" onClick={onEdit}>
              Edit
            </button>
          </>
        )}
        {onUnlink ? (
          <button type="button" className="btn btn-quiet" onClick={onUnlink}>
            Unlink
          </button>
        ) : null}
      </div>
    </div>
  )
}
