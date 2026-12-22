import { useIsPresent } from 'motion/react'
import { useEffect, useRef, type CSSProperties } from 'react'
import { noTime, plannedMinutes, rowDateText } from '../../model/list.ts'
import { swatch } from '../../model/palette.ts'
import type { Course, WorkItem } from '../../model/types.ts'
import { armWorkItem, closeEditor, completeWorkItem, toggleRow } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { pressRow } from '../drag/controller.ts'
import { useDrag } from '../drag/dragStore.ts'
import { Collapse } from '../parts/Collapse.tsx'
import { Icon } from '../parts/Icon.tsx'
import { IconButton } from '../parts/IconButton.tsx'
import { WorkForm } from './WorkForm.tsx'
import styles from './TaskRow.module.css'

/** One thing to do. It unfolds into its own form, and folds back when you are finished. */
export function TaskRow({ item, course, editing }: { item: WorkItem; course: Course | undefined; editing: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const present = useIsPresent()
  // On its way out, the row still shows the item as it was, but checked.
  const done = useStore((s) => !present && s.workItems[item.id]?.completedAt != null)
  const armed = useStore((s) => s.armed?.workItemId === item.id)
  const held = useDrag((s) => s.workItemId === item.id)
  const classes = [styles.row]
  if (done) classes.push(styles.done)
  if (armed) classes.push(styles.armed)
  if (held) classes.push(styles.held)

  // Opened from the calendar, the row may be scrolled out of sight.
  useEffect(() => {
    if (editing) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [editing])

  return (
    <div ref={ref} className={styles.entry}>
      <Collapse open={!editing}>
        <div
          className={classes.join(' ')}
          role="button"
          tabIndex={0}
          aria-label={`Edit ${item.title}`}
          onPointerDown={(e) => pressRow(e, item.id)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.target !== e.currentTarget) return
            e.stopPropagation()
            toggleRow(item.id)
          }}
        >
          <button
            type="button"
            className={styles.check}
            role="checkbox"
            aria-checked={done}
            aria-label={`Mark ${item.title} done`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => completeWorkItem(item.id)}
          >
            <svg className={styles.box} viewBox="0 0 18 18" aria-hidden="true">
              <rect x="1" y="1" width="16" height="16" rx="5" />
              <path d="M5 9.3l2.8 2.8L13 6.3" pathLength="1" />
            </svg>
          </button>
          <div className={styles.body}>
            <div className={styles.title}>
              <span>{item.title}</span>
              {item.importance === 'high' ? (
                <span className={styles.flag} title="High importance">
                  <Icon name="flag" size={13} />
                </span>
              ) : null}
            </div>
            <Meta item={item} course={course} />
          </div>
          <IconButton
            icon="plan"
            label={armed ? 'Stop placing' : 'Place on calendar'}
            className={styles.plan}
            aria-pressed={armed}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => armWorkItem(item.id)}
          />
        </div>
      </Collapse>
      <Collapse open={editing && present} onOpened={() => ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}>
        <WorkForm item={item} onClose={closeEditor} />
      </Collapse>
    </div>
  )
}

function Meta({ item, course }: { item: WorkItem; course: Course | undefined }) {
  const sessions = useStore((s) => s.sessions)
  const today = useStore((s) => s.today)
  const now = useStore((s) => s.nowMinute)
  const list = Object.values(sessions)
  const overdue = item.date != null && item.date < today
  const estimate = item.estimateMinutes
  const planned = plannedMinutes(item, list, today, now)
  return (
    <div className={styles.meta}>
      {course ? (
        <span className={styles.course} style={{ color: swatch(course.color).text }}>
          {course.name}
        </span>
      ) : null}
      <span className={overdue ? `${styles.date} ${styles.overdue}` : styles.date}>{rowDateText(item, today)}</span>
      {estimate != null ? (
        <span className={styles.planned} title={`${planned} of ${estimate} minutes are on the calendar`}>
          <span className={styles.bar} aria-hidden="true">
            <span style={{ transform: `scaleX(${Math.min(1, planned / estimate)})` } as CSSProperties} />
          </span>
          <span className="nums">{planned >= estimate ? `${estimate}m` : `${planned}/${estimate}m`}</span>
        </span>
      ) : noTime(item, list, today, now) ? (
        <span className={styles.planned}>no time</span>
      ) : null}
    </div>
  )
}
