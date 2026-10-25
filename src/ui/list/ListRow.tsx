import { noTime, plannedMinutes, rowDateText } from '../../model/list.ts'
import { swatch } from '../../model/palette.ts'
import { courseById, type WorkItem } from '../../model/types.ts'
import { completeWorkItem } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { takeElement } from '../depart.ts'
import { downList } from '../grid/gesture/controller.ts'
import { useHeld } from '../motion.ts'
import styles from './ListRow.module.css'

export function ListRow({ item }: { item: WorkItem }) {
  const held = useHeld(item.id)
  const course = useStore((s) => courseById(s.courses, item.courseId))
  const sessions = useStore((s) => s.sessions)
  const today = useStore((s) => s.today)
  const now = useStore((s) => s.nowMinute)
  const list = Object.values(sessions)
  const planned = plannedMinutes(item, list, today, now)
  const hasEstimate = item.estimateMinutes != null
  const dateText = rowDateText(item, today)

  return (
    <div
      className={held ? `${styles.row} ${styles.held}` : styles.row}
      data-list-row=""
      onPointerDown={(e) => downList(e, item.id)}
    >
      <button
        type="button"
        className={styles.check}
        role="checkbox"
        aria-checked="false"
        aria-label={`Mark ${item.title} done`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          const row = e.currentTarget.closest('[data-list-row]')
          if (row instanceof HTMLElement) {
            takeElement(row, 'settle', {}, (node) => {
              node.querySelector('[data-box]')?.classList.add(styles.filled)
            })
          }
          completeWorkItem(item.id)
        }}
      >
        <span className={styles.box} data-box="" />
      </button>
      <div className={styles.body}>
        <div className={styles.title}>{item.title}</div>
        <div className={styles.meta}>
          {course ? (
            <span className={styles.course} style={{ color: swatch(course.color).text }}>
              {course.name}
            </span>
          ) : null}
          <span className={item.date != null && item.date < today ? `${styles.date} ${styles.overdue}` : styles.date}>
            {dateText}
          </span>
          <span className={styles.right}>
            {hasEstimate ? (
              <Planned planned={planned} estimate={item.estimateMinutes ?? 0} />
            ) : noTime(item, list, today, now) ? (
              <span className={styles.strong}>no time</span>
            ) : null}
          </span>
        </div>
      </div>
    </div>
  )
}

/** How much of the estimate is on the calendar: a short bar plus planned/estimate minutes. */
function Planned({ planned, estimate }: { planned: number; estimate: number }) {
  const short = planned < estimate
  const ratio = estimate > 0 ? Math.min(1, planned / estimate) : 1
  return (
    <span className={styles.planned} title={`${planned} of ${estimate} min planned`}>
      <span className={styles.bar} aria-hidden="true">
        <span className={short ? styles.fillShort : styles.fillDone} style={{ transform: `scaleX(${ratio})` }} />
      </span>
      <span className="nums">
        {short ? <span className={styles.strong}>{planned}</span> : planned}/{estimate}m
      </span>
    </span>
  )
}
