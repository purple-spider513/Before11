import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import { nextCourseColor } from '../../model/courseColor.ts'
import { compareDueDate, matchingCourses, rowDateText } from '../../model/list.ts'
import { courseSwatches, swatch } from '../../model/palette.ts'
import type { Course, PaletteKey, WorkItem } from '../../model/types.ts'
import { addCourse, deleteCourse, findCourseByName, trimName, updateCourse } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { glide } from '../motion.ts'
import { Collapse } from '../parts/Collapse.tsx'
import { Icon } from '../parts/Icon.tsx'
import { Swatches } from '../parts/Swatches.tsx'
import styles from './CoursesPanel.module.css'

/** Every course with what is due in it. Opening one lets you rename, recolor or delete it. */
export function CoursesPanel() {
  const courses = useStore((s) => s.courses)
  const items = useStore((s) => s.workItems)
  const list = useMemo(() => matchingCourses(Object.values(courses), ''), [courses])
  const order = list.map((course) => course.id).join(' ')
  const [openId, setOpenId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const taken = findCourseByName(name) !== null
  const next = swatch(nextCourseColor(list))

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (addCourse(name)) setName('')
  }

  return (
    <motion.div className={styles.scroll} layoutScroll>
      <form className={styles.add} onSubmit={onSubmit} style={{ '--c': next.fill } as CSSProperties}>
        <i className="dot" aria-hidden="true" />
        <input
          placeholder="Add a course"
          aria-label="New course name"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="submit"
          className={trimName(name) && !taken ? `btn btn-primary ${styles.addButton}` : `btn btn-primary ${styles.addButton} ${styles.off}`}
          disabled={!trimName(name) || taken}
        >
          Add
        </button>
      </form>
      <Collapse open={taken}>
        <p className={styles.note} role="alert">
          You already have a course with that name.
        </p>
      </Collapse>
      {list.length === 0 ? (
        <p className={styles.note}>Homework and tests each belong to a course. Add your first one above.</p>
      ) : null}
      <AnimatePresence initial={false}>
        {list.map((course) => (
          <motion.div
            key={course.id}
            layout="position"
            layoutDependency={order}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0, pointerEvents: 'none' }}
            transition={glide}
            className={styles.entry}
          >
            <CourseCard
              course={course}
              items={items}
              open={openId === course.id}
              onToggle={() => setOpenId(openId === course.id ? null : course.id)}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  )
}

function CourseCard({
  course,
  items,
  open,
  onToggle,
}: {
  course: Course
  items: Record<string, WorkItem>
  open: boolean
  onToggle: () => void
}) {
  const today = useStore((s) => s.today)
  const all = Object.values(items).filter((item) => item.courseId === course.id)
  const left = all.filter((item) => item.completedAt == null).sort((a, b) => compareDueDate(a.date, b.date))
  const next = left[0]
  return (
    <section
      className={open ? `${styles.card} ${styles.open}` : styles.card}
      style={{ '--c': swatch(course.color).fill } as CSSProperties}
    >
      <button type="button" className={styles.head} aria-expanded={open} onClick={onToggle}>
        <span className={styles.words}>
          <span className={styles.name}>{course.name}</span>
          <span className={styles.next}>{next ? `${rowDateText({ ...next, kind: 'homework' }, today)}: ${next.title}` : 'Nothing left to do'}</span>
        </span>
        {left.length ? <span className={`${styles.count} nums`}>{left.length}</span> : null}
        <span className={styles.arrow}>
          <Icon name="down" size={16} />
        </span>
      </button>
      <Collapse open={open}>
        <CourseEditor course={course} uses={all.length} />
      </Collapse>
    </section>
  )
}

function CourseEditor({ course, uses }: { course: Course; uses: number }) {
  const [name, setName] = useState(course.name)
  const [error, setError] = useState<string | null>(null)

  function rename() {
    if (updateCourse(course.id, { name })) {
      setName(trimName(name))
      setError(null)
    } else setError(trimName(name) ? 'Another course has that name.' : 'A course needs a name.')
  }

  return (
    <div className={styles.editor}>
      <input
        className="field"
        aria-label="Course name"
        aria-invalid={error !== null}
        maxLength={40}
        value={name}
        onChange={(e) => {
          setName(e.target.value)
          setError(null)
        }}
        onBlur={rename}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.stopPropagation()
            setName(course.name)
            setError(null)
          }
        }}
      />
      <Collapse open={error !== null}>
        <p className={styles.error} role="alert">
          {error}
        </p>
      </Collapse>
      <Swatches<PaletteKey>
        options={courseSwatches()}
        value={course.color}
        onChange={(color) => updateCourse(course.id, { color })}
      />
      {uses === 0 ? (
        <button type="button" className={`btn btn-quiet btn-danger ${styles.delete}`} onClick={() => deleteCourse(course.id)}>
          Delete course
        </button>
      ) : (
        <p className={styles.uses}>
          {uses === 1 ? '1 item uses' : `${uses} items use`} this course, counting finished ones, so it can't be deleted.
        </p>
      )}
    </div>
  )
}
