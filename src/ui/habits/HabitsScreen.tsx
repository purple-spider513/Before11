import { AnimatePresence } from 'motion/react'
import { useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { addDays, dayOf, monthShort, weekdayIndex, weekdayLong, weekdayShort } from '../../model/dates.ts'
import { beforeHabit, bestStreak, isHabitDay, mark, monthDays, streak } from '../../model/habits.ts'
import type { DateStr, Habit } from '../../model/types.ts'
import { addHabit, deleteHabit, toggleHabit, trimName, updateHabit } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { Popover } from '../parts/Popover.tsx'
import styles from './HabitsScreen.module.css'

/**
 * A month on one sheet: a row for each habit, a column for each day. Days done back to back
 * join into one bar, so a streak is something you can see and don't want to cut.
 */
export function HabitsScreen() {
  const habits = useStore((s) => s.habits)
  const month = useStore((s) => s.habitMonth)
  const today = useStore((s) => s.today)
  const rows = useMemo(() => Object.values(habits).sort((a, b) => a.createdAt - b.createdAt), [habits])
  const days = useMemo(() => monthDays(month), [month])

  return (
    <div className={styles.scroll}>
      <div className={styles.sheet} style={{ '--days': days.length } as CSSProperties}>
        <div className={`${styles.row} ${styles.heads}`}>
          <span />
          {days.map((date) => (
            <span key={date} className={columnClass(styles.head, date, today)} aria-hidden="true">
              <span>{weekdayShort(date)[0]}</span>
              <b className="nums">{dayOf(date)}</b>
            </span>
          ))}
          <span className={styles.streakHead}>Streak</span>
        </div>
        {rows.map((habit) => (
          <Row key={habit.id} habit={habit} days={days} today={today} />
        ))}
        <AddHabit empty={rows.length === 0} />
      </div>
    </div>
  )
}

function columnClass(base: string, date: DateStr, today: DateStr): string {
  const classes = [base]
  if (date === today) classes.push(styles.today)
  if (weekdayIndex(date) === 0) classes.push(styles.week)
  return classes.join(' ')
}

function Row({ habit, days, today }: { habit: Habit; days: DateStr[]; today: DateStr }) {
  const [open, setOpen] = useState(false)
  const name = useRef<HTMLButtonElement>(null)
  const count = streak(habit, today)

  function close() {
    setOpen(false)
    name.current?.focus()
  }

  return (
    <div className={styles.row} role="group" aria-label={habit.name}>
      <button ref={name} type="button" className={styles.name} aria-expanded={open} onClick={() => setOpen((was) => !was)}>
        <span>{habit.name}</span>
      </button>
      {days.map((date) => (
        <Day key={date} habit={habit} date={date} today={today} />
      ))}
      <span className={count ? `${styles.streak} nums` : `${styles.streak} ${styles.none} nums`}>{count}</span>
      <AnimatePresence>
        {open ? (
          <Popover
            label={habit.name}
            width={264}
            anchor={() => name.current?.getBoundingClientRect() ?? null}
            onDismiss={(target) => {
              if (!name.current?.contains(target)) setOpen(false)
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return
              e.stopPropagation()
              close()
            }}
          >
            <Editor habit={habit} />
          </Popover>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

function Day({ habit, date, today }: { habit: Habit; date: DateStr; today: DateStr }) {
  const kind = mark(habit, date)
  const future = date > today
  const classes = [columnClass(styles.day, date, today)]
  if (kind) {
    classes.push(styles[kind])
    if (mark(habit, addDays(date, -1))) classes.push(styles.joinLeft)
    if (mark(habit, addDays(date, 1))) classes.push(styles.joinRight)
  } else if (date < today && isHabitDay(habit, date) && !beforeHabit(habit, date)) {
    classes.push(styles.missed)
  }
  return (
    <button
      type="button"
      className={classes.join(' ')}
      role="checkbox"
      aria-checked={kind === 'done'}
      aria-label={`${weekdayLong(date)}, ${monthShort(date)} ${dayOf(date)}`}
      disabled={future}
      onClick={() => toggleHabit(habit.id, date)}
    >
      <i />
    </button>
  )
}

function Editor({ habit }: { habit: Habit }) {
  const [name, setName] = useState(habit.name)
  const best = bestStreak(habit)

  function rename() {
    if (updateHabit(habit.id, { name })) setName(trimName(name))
    else setName(habit.name)
  }

  return (
    <div className={styles.editor}>
      <input
        className="field"
        aria-label="Habit name"
        maxLength={40}
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={rename}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
      <div className={styles.weekdays} role="group" aria-label="Days to do it">
        {Array.from({ length: 7 }, (_, i) => addDays('2026-01-04', i)).map((sample, i) => (
          <button
            key={sample}
            type="button"
            aria-pressed={(habit.days & (1 << i)) !== 0}
            aria-label={weekdayLong(sample)}
            onClick={() => updateHabit(habit.id, { days: habit.days ^ (1 << i) })}
          >
            {weekdayShort(sample).slice(0, 2)}
          </button>
        ))}
      </div>
      <div className={styles.foot}>
        <span className="nums">Best streak: {best}</span>
        <button type="button" className="btn btn-quiet btn-danger" onClick={() => deleteHabit(habit.id)}>
          Delete
        </button>
      </div>
    </div>
  )
}

function AddHabit({ empty }: { empty: boolean }) {
  const [name, setName] = useState('')

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (addHabit(name)) setName('')
  }

  return (
    <>
      <form className={styles.add} onSubmit={onSubmit}>
        <input
          placeholder="Add a habit"
          aria-label="New habit name"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </form>
      {empty ? <p className={styles.hint}>Type a habit and press Enter, then click a day to check it off.</p> : null}
    </>
  )
}
