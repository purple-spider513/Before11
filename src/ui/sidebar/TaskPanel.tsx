import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef } from 'react'
import { groupUnfinished } from '../../model/list.ts'
import { courseById, type WorkItem } from '../../model/types.ts'
import { closeAdd, openAdd } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { glide } from '../motion.ts'
import { Collapse } from '../parts/Collapse.tsx'
import { Icon } from '../parts/Icon.tsx'
import { TaskRow } from './TaskRow.tsx'
import { WorkForm } from './WorkForm.tsx'
import styles from './TaskPanel.module.css'

type Entry = { key: string; label: string; count: number } | { key: string; item: WorkItem }

export function TaskPanel() {
  const items = useStore((s) => s.workItems)
  const courses = useStore((s) => s.courses)
  const today = useStore((s) => s.today)
  const loaded = useStore((s) => s.loaded.courses && s.loaded.workItems && s.loaded.sessions)
  const addOpen = useStore((s) => s.addOpen)
  const editing = useStore((s) => s.editingWorkItemId)
  const addRef = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(addOpen)

  // Groups and rows sit in one flat list, so a row whose date changes glides to its new group.
  const entries = useMemo(() => {
    const groups = groupUnfinished(Object.values(items), courses, today)
    const named = [
      ['Overdue', groups.overdue],
      ['Tonight', groups.tonight],
      ['Tomorrow', groups.tomorrow],
      ['Later', groups.later],
      ['No date', groups.undated],
    ] as const
    return named.flatMap(([label, rows]): Entry[] =>
      rows.length ? [{ key: label, label, count: rows.length }, ...rows.map((item) => ({ key: item.id, item }))] : [],
    )
  }, [items, courses, today])
  const order = entries.map((entry) => entry.key).join(' ')

  useEffect(() => {
    if (wasOpen.current && !addOpen && document.activeElement === document.body) addRef.current?.focus({ preventScroll: true })
    wasOpen.current = addOpen
  }, [addOpen])

  return (
    <motion.div className={styles.scroll} layoutScroll>
      <div className={styles.add}>
        <Collapse open={!addOpen}>
          <button ref={addRef} type="button" className={styles.addButton} aria-haspopup="dialog" onClick={openAdd}>
            <Icon name="plus" />
            Add work
            <kbd className={styles.key}>N</kbd>
          </button>
        </Collapse>
        <Collapse open={addOpen}>
          <WorkForm onClose={closeAdd} />
        </Collapse>
      </div>
      {loaded && entries.length === 0 && !addOpen ? (
        <p className={styles.empty}>Nothing left to do. Add homework, a test or a task when you get one.</p>
      ) : null}
      {!loaded && entries.length === 0 ? <Loading /> : null}
      <AnimatePresence initial={false}>
        {entries.map((entry) => (
          <motion.div
            key={entry.key}
            layout="position"
            layoutDependency={order}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{
              height: 0,
              opacity: 0,
              pointerEvents: 'none',
              // Long enough to see the check land before the row folds away.
              transition: { ...glide, delay: 'item' in entry ? 0.28 : 0.1 },
            }}
            transition={glide}
            className={styles.entry}
          >
            {'item' in entry ? (
              <TaskRow item={entry.item} course={courseById(courses, entry.item.courseId)} editing={editing === entry.item.id} />
            ) : (
              <h2 className={entry.key === 'Overdue' ? `${styles.group} ${styles.overdue}` : styles.group}>
                {entry.label}
                <span className="nums">{entry.count}</span>
              </h2>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  )
}

function Loading() {
  return (
    <div className={styles.loading} role="status" aria-label="Loading your list">
      {[72, 54, 64, 48].map((width) => (
        <div key={width} style={{ width: `${width}%` }} />
      ))}
    </div>
  )
}
