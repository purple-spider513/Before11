import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { addDays, dayOf, weekdayLong, weekdayShort } from '../../model/dates.ts'
import { matchingCourses, workKindLabel } from '../../model/list.ts'
import { swatch } from '../../model/palette.ts'
import { WORK_KINDS, type DateStr, type Importance, type WorkItem, type WorkKind } from '../../model/types.ts'
import { addCourse, deleteWorkItem, findCourseByName, parseEstimate, saveEdit, submitAdd, trimTitle } from '../../store/actions.ts'
import { loadLastCourseId } from '../../store/device.ts'
import { useStore } from '../../store/store.ts'
import { markDismiss } from '../dismiss.ts'
import { Collapse } from '../parts/Collapse.tsx'
import { Segmented } from '../parts/Segmented.tsx'
import styles from './WorkForm.module.css'

const KINDS = WORK_KINDS.map((id) => ({ id, label: workKindLabel(id) }))
const LENGTHS = [15, 30, 45, 60, 90, 120]
const IMPORTANCE: { id: Importance | null; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: null, label: 'Normal' },
  { id: 'high', label: 'High' },
]

type Problem = 'title' | 'course' | 'date'

function lengthLabel(minutes: number): string {
  return minutes < 60 ? `${minutes}m` : `${minutes / 60}h`
}

/** Adds work, or edits it when given an item. */
export function WorkForm({ item, onClose }: { item?: WorkItem; onClose: () => void }) {
  const today = useStore((s) => s.today)
  const courses = useStore((s) => s.courses)
  const list = matchingCourses(Object.values(courses), '')
  const [kind, setKind] = useState<WorkKind>(item?.kind ?? 'homework')
  const [title, setTitle] = useState(item?.title ?? '')
  const [courseId, setCourseId] = useState<string | null>(() => {
    if (item) return item.courseId
    const last = loadLastCourseId()
    return last && courses[last] ? last : null
  })
  const [date, setDate] = useState<DateStr>(item ? (item.date ?? '') : addDays(today, 1))
  const [estimate, setEstimate] = useState(item?.estimateMinutes == null ? '' : String(item.estimateMinutes))
  const [importance, setImportance] = useState<Importance | null>(item?.importance ?? null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)

  /** Saves if everything needed is there. `quiet` leaves out the messages about what is missing. */
  function save(quiet: boolean): boolean {
    const course = kind !== 'task' && courseId ? (courses[courseId] ?? null) : null
    const missing: Problem | null = !trimTitle(title)
      ? 'title'
      : kind !== 'task' && !course
        ? 'course'
        : kind !== 'task' && !date
          ? 'date'
          : null
    if (missing) {
      if (!quiet) {
        setProblem(missing)
        if (missing === 'title') titleRef.current?.focus()
      }
      return false
    }
    const input = { kind, title, date: date || null, course, importance }
    const minutes = parseEstimate(estimate)
    if (!item) {
      submitAdd({ ...input, estimate: kind === 'exam' ? null : minutes })
      return true
    }
    return saveEdit({
      ...input,
      id: item.id,
      color: course?.color ?? 'violet',
      estimate: kind === 'exam' ? (item.kind === 'exam' ? item.estimateMinutes : null) : minutes,
    })
  }

  // Pressing elsewhere keeps an edit, and closes an empty new form. A new form with a title stays.
  const pressedOutside = useRef<(e: PointerEvent) => void>(() => {})
  pressedOutside.current = (e) => {
    const target = e.target as Element
    if (formRef.current?.contains(target) || target.closest('[data-popover], [data-toast]')) return
    if (item) {
      if (!save(true)) onClose()
    } else if (!title.trim()) onClose()
    else return
    markDismiss(e)
  }

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true })
    const down = (e: PointerEvent) => pressedOutside.current(e)
    window.addEventListener('pointerdown', down, true)
    return () => window.removeEventListener('pointerdown', down, true)
  }, [])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    save(false)
  }

  return (
    <form
      ref={formRef}
      className={styles.form}
      aria-label={item ? `Edit ${item.title}` : 'Add work'}
      onSubmit={onSubmit}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        onClose()
      }}
    >
      <input
        ref={titleRef}
        className={styles.title}
        placeholder={kind === 'task' ? 'What needs doing?' : kind === 'exam' ? "What's the test on?" : "What's the homework?"}
        aria-label="Title"
        aria-invalid={problem === 'title'}
        maxLength={120}
        value={title}
        onChange={(e) => {
          setTitle(e.target.value)
          if (problem === 'title') setProblem(null)
        }}
      />
      <Hint show={problem === 'title'}>Give it a title first.</Hint>
      <Segmented label="Kind" options={KINDS} value={kind} onChange={setKind} />

      <Collapse open={kind !== 'task'}>
        <Field label="Course">
          <CoursePicker
            value={courseId}
            onChange={(id) => {
              setCourseId(id)
              if (problem === 'course') setProblem(null)
            }}
            courses={list}
          />
          <Hint show={problem === 'course'}>{list.length ? 'Pick a course.' : 'Add a course for it.'}</Hint>
        </Field>
      </Collapse>

      <Field
        label={kind === 'exam' ? 'Test date' : 'Due'}
        aside={
          kind === 'task' && date ? (
            <button type="button" className={styles.clear} onClick={() => setDate('')}>
              No date
            </button>
          ) : null
        }
      >
        <DatePicker
          today={today}
          value={date}
          onChange={(value) => {
            setDate(value)
            if (problem === 'date') setProblem(null)
          }}
        />
        <Hint show={problem === 'date'}>Pick a date.</Hint>
      </Field>

      <Collapse open={kind !== 'exam'}>
        <Field label="How long">
          <div className={styles.lengths}>
            {LENGTHS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                className={styles.cell}
                aria-pressed={estimate === String(minutes)}
                onClick={() => setEstimate(estimate === String(minutes) ? '' : String(minutes))}
              >
                {lengthLabel(minutes)}
              </button>
            ))}
            <input
              className={`field ${styles.minutes}`}
              type="number"
              min={5}
              max={1440}
              step="any"
              placeholder="min"
              aria-label="Minutes"
              value={estimate}
              onChange={(e) => setEstimate(e.target.value)}
            />
          </div>
        </Field>
      </Collapse>

      <Field label="Importance">
        <Segmented label="Importance" options={IMPORTANCE} value={importance} onChange={setImportance} />
      </Field>

      <div className={styles.actions}>
        <button className="btn btn-primary" type="submit">
          {item ? 'Save' : 'Add'}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          Cancel
        </button>
        {item ? (
          <button type="button" className={`btn btn-quiet btn-danger ${styles.delete}`} onClick={() => deleteWorkItem(item.id)}>
            Delete
          </button>
        ) : null}
      </div>
    </form>
  )
}

function Field({ label, aside, children }: { label: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <div className={styles.label}>
        {label}
        {aside}
      </div>
      {children}
    </div>
  )
}

function Hint({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <Collapse open={show}>
      <p className={styles.hint} role="alert">
        {children}
      </p>
    </Collapse>
  )
}

/** The next seven days, one press each, and a date box for anything further out. */
function DatePicker({ today, value, onChange }: { today: DateStr; value: DateStr; onChange: (value: DateStr) => void }) {
  return (
    <>
      <div className={styles.week}>
        {[0, 1, 2, 3, 4, 5, 6].map((offset) => {
          const day = addDays(today, offset)
          return (
            <button
              key={day}
              type="button"
              className={`${styles.cell} ${styles.day}`}
              aria-pressed={value === day}
              aria-label={offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : `${weekdayLong(day)} ${dayOf(day)}`}
              onClick={() => onChange(day)}
            >
              <span>{offset === 0 ? 'Today' : weekdayShort(day)}</span>
              <b className="nums">{dayOf(day)}</b>
            </button>
          )
        })}
      </div>
      <input className="field" type="date" aria-label="Date" value={value} onChange={(e) => onChange(e.target.value)} />
    </>
  )
}

function CoursePicker({
  value,
  onChange,
  courses,
}: {
  value: string | null
  onChange: (id: string) => void
  courses: { id: string; name: string; color: Parameters<typeof swatch>[0] }[]
}) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')

  function add() {
    const course = findCourseByName(name) ?? addCourse(name)
    if (course) onChange(course.id)
    setName('')
    setAdding(false)
  }

  return (
    <div className={styles.courses}>
      {courses.map((course) => (
        <button
          key={course.id}
          type="button"
          className={styles.course}
          aria-pressed={course.id === value}
          style={{ '--c': swatch(course.color).fill } as React.CSSProperties}
          onClick={() => onChange(course.id)}
        >
          <i className="dot" />
          <span>{course.name}</span>
        </button>
      ))}
      {adding ? (
        <input
          className={`field ${styles.newCourse}`}
          autoFocus
          placeholder="Course name"
          aria-label="New course name"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            } else if (e.key === 'Escape') {
              e.stopPropagation()
              setName('')
              setAdding(false)
            }
          }}
        />
      ) : (
        <button type="button" className={`${styles.course} ${styles.addCourse}`} onClick={() => setAdding(true)}>
          New course
        </button>
      )}
    </div>
  )
}
