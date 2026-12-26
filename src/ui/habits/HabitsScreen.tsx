import { AnimatePresence } from 'motion/react'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { addDays, dayOf, diffDays, monthShort, weekdayLong, weekdayShort, ymd } from '../../model/dates.ts'
import { bestStreak, dayState, isHabitDay, runs, streak, type Run } from '../../model/habits.ts'
import type { DateStr, Habit } from '../../model/types.ts'
import { addHabit, deleteHabit, toggleHabit, trimName, updateHabit } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { Popover } from '../parts/Popover.tsx'
import { Heatmap } from './Heatmap.tsx'
import styles from './HabitsScreen.module.css'

/**
 * The year as heatmaps: one for all habits together, darker to brighter as more of the day got done,
 * then one for each habit. The list beside them is for one day: today, or a past day picked from the top map.
 */
export function HabitsScreen() {
  const habits = useStore((s) => s.habits)
  const year = useStore((s) => s.habitYear)
  const today = useStore((s) => s.today)
  const rows = useMemo(() => Object.values(habits).sort((a, b) => a.createdAt - b.createdAt), [habits])
  const [picked, setPicked] = useState<DateStr | null>(null)
  const run = useMemo(() => runs(rows, today), [rows, today])
  const day = picked ?? today
  const inYear = (habit: Habit) => habit.done.filter((date) => date.startsWith(`${year}-`)).length
  const total = rows.reduce((sum, habit) => sum + inYear(habit), 0)

  return (
    <div className={styles.screen}>
      <aside className={styles.side}>
        <Score run={run} shown={rows} year={year} today={today} />
        <div className={styles.dayHead}>
          <h2>{day === today ? 'Today' : `${weekdayLong(day)}, ${monthShort(day)} ${dayOf(day)}`}</h2>
          {day !== today ? (
            <button type="button" className="btn btn-quiet" onClick={() => setPicked(null)}>
              Back to today
            </button>
          ) : null}
        </div>
        {rows.map((habit) => (
          <Row key={habit.id} habit={habit} day={day} />
        ))}
        <AddHabit empty={rows.length === 0} />
      </aside>
      <div className={styles.maps}>
        <section className={styles.map} aria-label="All habits">
          <header>
            <h3>All habits</h3>
            <span className="nums">
              {total} {total === 1 ? 'check-in' : 'check-ins'} in {year}
            </span>
          </header>
          <Heatmap
            year={year}
            today={today}
            picked={day}
            onPick={(date) => setPicked(date === today ? null : date)}
            cell={(date) => {
              const { state, done, due } = dayState(rows, date)
              const level = state === 'full' ? 4 : done ? Math.max(1, Math.min(3, Math.ceil((done / Math.max(1, due)) * 3))) : 0
              return { level, text: `${done} of ${due} done` }
            }}
          />
          <p className={styles.legend} aria-hidden="true">
            Less
            {[0, 1, 2, 3, 4].map((level) => (
              <i key={level} data-level={level} />
            ))}
            More
          </p>
        </section>
        {rows.map((habit) => (
          <section key={habit.id} className={styles.map} aria-label={`${habit.name} history`}>
            <header>
              <h3>{habit.name}</h3>
              <span className="nums">
                {inYear(habit)} {inYear(habit) === 1 ? 'day' : 'days'} in {year}, {streak(habit, today)} in a row
              </span>
            </header>
            <Heatmap
              year={year}
              today={today}
              cell={(date) =>
                habit.done.includes(date) ? { level: 4, text: 'done' } : { level: 0, text: isHabitDay(habit, date) ? 'not done' : 'day off' }
              }
            />
          </section>
        ))}
      </div>
    </div>
  )
}

/** The streak, and the one nudge that matters: after a missed day, don't miss the next. */
function Score({ run, shown, year, today }: { run: Run; shown: Habit[]; year: number; today: DateStr }) {
  const until = diffDays(today, ymd(year, 1, 1))
  const slipped =
    ['missed', 'part'].includes(dayState(shown, addDays(today, -1)).state) && dayState(shown, today).state !== 'full'
  return (
    <div className={styles.score}>
      <p className={styles.count}>
        <strong className="nums">{run.current}</strong>
        <span>{run.current === 1 ? 'day in a row' : 'days in a row'}</span>
      </p>
      <p className={styles.sub}>
        {until > 0
          ? `${year} starts in ${until} ${until === 1 ? 'day' : 'days'}.`
          : slipped
            ? "Yesterday slipped. Don't miss twice."
            : `Your best is ${run.best}.`}
      </p>
    </div>
  )
}

function Row({ habit, day }: { habit: Habit; day: DateStr }) {
  const [open, setOpen] = useState(false)
  const more = useRef<HTMLButtonElement>(null)
  const done = habit.done.includes(day)

  function close() {
    setOpen(false)
    more.current?.focus()
  }

  return (
    <div className={styles.row} role="group" aria-label={habit.name}>
      <button
        type="button"
        className={done ? `${styles.check} ${styles.checked}` : styles.check}
        role="checkbox"
        aria-checked={done}
        aria-label={`${habit.name} done`}
        onClick={() => toggleHabit(habit.id, day)}
      >
        <svg viewBox="0 0 22 22" aria-hidden="true">
          <circle cx="11" cy="11" r="10" />
          <path d="M6.5 11.3l3 3L15.700 8" />
        </svg>
      </button>
      <span className={styles.name}>
        <span>{habit.name}</span>
        {isHabitDay(habit, day) ? null : <small>day off</small>}
      </span>
      <button
        ref={more}
        type="button"
        className={styles.more}
        aria-label={`Edit ${habit.name}`}
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
      >
        Edit
      </button>
      <AnimatePresence>
        {open ? (
          <Popover
            label={habit.name}
            width={264}
            anchor={() => more.current?.getBoundingClientRect() ?? null}
            onDismiss={(target) => {
              if (!more.current?.contains(target)) setOpen(false)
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

function Editor({ habit }: { habit: Habit }) {
  const [name, setName] = useState(habit.name)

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
        <span className="nums">Best streak: {bestStreak(habit)}</span>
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
      {empty ? <p className={styles.hint}>Type a habit and press Enter, then tick it off each day.</p> : null}
    </>
  )
}
