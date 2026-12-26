import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import { nextCourseColor } from '../../model/courseColor.ts'
import { addDays, dayOf, monthShort, startOfWeek, weekdayLong } from '../../model/dates.ts'
import { beforeHabit, bestStreak, historyWeeks, isHabitDay, recentDays, streak } from '../../model/habits.ts'
import { courseSwatches, swatch } from '../../model/palette.ts'
import type { DateStr, Habit, PaletteKey } from '../../model/types.ts'
import { addHabit, deleteHabit, toggleHabit, trimName, updateHabit } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { glide } from '../motion.ts'
import { Collapse } from '../parts/Collapse.tsx'
import { Icon } from '../parts/Icon.tsx'
import { Swatches } from '../parts/Swatches.tsx'
import list from './CoursesPanel.module.css'
import styles from './HabitsPanel.module.css'

const HISTORY_WEEKS = 18

/** Each habit with its last seven days. Clicking a day checks it off; clicking the name opens the rest. */
export function HabitsPanel() {
  const habits = useStore((s) => s.habits)
  const rows = useMemo(() => Object.values(habits).sort((a, b) => a.createdAt - b.createdAt), [habits])
  const order = rows.map((habit) => habit.id).join(' ')
  const [openId, setOpenId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const ready = trimName(name) !== ''

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (addHabit(name)) setName('')
  }

  return (
    <motion.div className={list.scroll} layoutScroll>
      <form className={list.add} onSubmit={onSubmit} style={{ '--c': swatch(nextCourseColor(rows)).fill } as CSSProperties}>
        <i className="dot" aria-hidden="true" />
        <input
          placeholder="Add a habit"
          aria-label="New habit name"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="submit"
          className={`btn btn-primary ${list.addButton} ${ready ? '' : list.off}`}
          disabled={!ready}
        >
          Add
        </button>
      </form>
      {rows.length === 0 ? (
        <p className={list.note}>Add something you want to keep doing, then click a day to check it off.</p>
      ) : null}
      <AnimatePresence initial={false}>
        {rows.map((habit) => (
          <motion.div
            key={habit.id}
            layout="position"
            layoutDependency={order}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0, pointerEvents: 'none' }}
            transition={glide}
            className={list.entry}
          >
            <HabitCard
              habit={habit}
              open={openId === habit.id}
              onToggle={() => setOpenId(openId === habit.id ? null : habit.id)}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  )
}

function HabitCard({ habit, open, onToggle }: { habit: Habit; open: boolean; onToggle: () => void }) {
  const today = useStore((s) => s.today)
  const count = streak(habit, today)
  return (
    <section
      className={open ? `${list.card} ${list.open}` : list.card}
      aria-label={habit.name}
      style={{ '--c': swatch(habit.color).fill } as CSSProperties}
    >
      <button type="button" className={`${list.head} ${styles.head}`} aria-expanded={open} onClick={onToggle}>
        <span className={list.words}>
          <span className={list.name}>{habit.name}</span>
        </span>
        {count > 0 ? <span className={`${styles.streak} nums`}>{count} in a row</span> : null}
        <span className={list.arrow}>
          <Icon name="down" size={16} />
        </span>
      </button>
      <div className={styles.days}>
        {recentDays(today).map((date) => (
          <Day key={date} habit={habit} date={date} today={today} />
        ))}
      </div>
      <Collapse open={open}>
        <HabitEditor habit={habit} today={today} />
      </Collapse>
    </section>
  )
}

function Day({ habit, date, today }: { habit: Habit; date: DateStr; today: DateStr }) {
  const done = habit.done.includes(date)
  const classes = [styles.day]
  if (done) classes.push(styles.done)
  if (date === today) classes.push(styles.today)
  if (!isHabitDay(habit, date)) classes.push(styles.off)
  return (
    <button
      type="button"
      className={classes.join(' ')}
      role="checkbox"
      aria-checked={done}
      aria-label={`${date === today ? 'Today' : weekdayLong(date)}, ${monthShort(date)} ${dayOf(date)}`}
      onClick={() => toggleHabit(habit.id, date)}
    >
      <span>{weekdayLong(date)[0]}</span>
    </button>
  )
}

function HabitEditor({ habit, today }: { habit: Habit; today: DateStr }) {
  const [name, setName] = useState(habit.name)
  const sunday = startOfWeek(today)

  function rename() {
    if (updateHabit(habit.id, { name })) setName(trimName(name))
    else setName(habit.name)
  }

  return (
    <div className={`${list.editor} ${styles.editor}`}>
      <History habit={habit} today={today} />
      <input
        className="field"
        aria-label="Habit name"
        maxLength={40}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={rename}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.stopPropagation()
            setName(habit.name)
          }
        }}
      />
      <div className={styles.week} role="group" aria-label="Days to do it">
        {Array.from({ length: 7 }, (_, i) => addDays(sunday, i)).map((date, i) => {
          const on = isHabitDay(habit, date)
          return (
            <button
              key={i}
              type="button"
              aria-pressed={on}
              aria-label={weekdayLong(date)}
              onClick={() => updateHabit(habit.id, { days: habit.days ^ (1 << i) })}
            >
              {weekdayLong(date).slice(0, 2)}
            </button>
          )
        })}
      </div>
      <Swatches<PaletteKey>
        options={courseSwatches()}
        value={habit.color}
        onChange={(color) => updateHabit(habit.id, { color })}
      />
      <button type="button" className={`btn btn-quiet btn-danger ${list.delete}`} onClick={() => deleteHabit(habit.id)}>
        Delete habit
      </button>
    </div>
  )
}

/** A square for each day, one column a week, with today in the last column. */
function History({ habit, today }: { habit: Habit; today: DateStr }) {
  const done = new Set(habit.done)
  const total = habit.done.length
  return (
    <div>
      <div className={styles.history} aria-hidden="true">
        {historyWeeks(today, HISTORY_WEEKS).map((date) => {
          const kind = done.has(date)
            ? styles.hit
            : date > today
              ? styles.later
              : beforeHabit(habit, date) || !isHabitDay(habit, date)
                ? styles.blank
                : undefined
          return <i key={date} className={kind} />
        })}
      </div>
      <p className={`${styles.totals} nums`}>
        <span>{total === 1 ? 'Done once' : `Done ${total} times`}</span>
        <span>Best: {bestStreak(habit)} in a row</span>
      </p>
    </div>
  )
}
