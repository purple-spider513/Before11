import { AnimatePresence } from 'motion/react'
import { useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { addDays, dayOf, diffDays, monthLong, monthShort, weekdayIndex, weekdayLong, weekdayShort, ymd } from '../../model/dates.ts'
import { bestStreak, dayState, isHabitDay, runs, type Run } from '../../model/habits.ts'
import type { DateStr, Habit } from '../../model/types.ts'
import { addHabit, deleteHabit, toggleHabit, trimName, updateHabit } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { Popover } from '../parts/Popover.tsx'
import styles from './HabitsScreen.module.css'

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

/**
 * A year on one wall. A day fills in when everything meant for it was done, and full days back to
 * back join into a chain, so there is something to keep going. The list beside it is for one day:
 * today, or a past day picked from the calendar.
 */
export function HabitsScreen() {
  const habits = useStore((s) => s.habits)
  const year = useStore((s) => s.habitYear)
  const today = useStore((s) => s.today)
  const rows = useMemo(() => Object.values(habits).sort((a, b) => a.createdAt - b.createdAt), [habits])
  const [picked, setPicked] = useState<DateStr | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const focused = rows.find((habit) => habit.id === focus)
  const shown = useMemo(() => (focused ? [focused] : rows), [focused, rows])
  const run = useMemo(() => runs(shown, today), [shown, today])
  const day = picked ?? today

  return (
    <div className={styles.screen}>
      <aside className={styles.side}>
        <Score run={run} shown={shown} year={year} today={today} />
        <div className={styles.dayHead}>
          <h2>{day === today ? 'Today' : `${weekdayLong(day)}, ${monthShort(day)} ${dayOf(day)}`}</h2>
          {day !== today ? (
            <button type="button" className="btn btn-quiet" onClick={() => setPicked(null)}>
              Back to today
            </button>
          ) : null}
        </div>
        {rows.map((habit) => (
          <Row
            key={habit.id}
            habit={habit}
            day={day}
            focused={habit.id === focus}
            onFocus={() => setFocus(habit.id === focus ? null : habit.id)}
          />
        ))}
        <AddHabit empty={rows.length === 0} />
      </aside>
      <div className={styles.year}>
        {MONTHS.map((month) => (
          <Month
            key={month}
            first={ymd(year, month, 1)}
            habits={shown}
            chain={run.chain}
            today={today}
            picked={day}
            onPick={(date) => setPicked(date === today ? null : date)}
          />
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

function Month({
  first,
  habits,
  chain,
  today,
  picked,
  onPick,
}: {
  first: DateStr
  habits: Habit[]
  chain: Set<DateStr>
  today: DateStr
  picked: DateStr
  onPick: (date: DateStr) => void
}) {
  const next = ymd(Number(first.slice(0, 4)) + (first.slice(5, 7) === '12' ? 1 : 0), (Number(first.slice(5, 7)) % 12) + 1, 1)
  const days = Array.from({ length: diffDays(first, next) }, (_, i) => addDays(first, i))
  return (
    <section className={styles.month} aria-label={monthLong(first)}>
      <h3>{monthLong(first)}</h3>
      <div className={styles.grid}>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className={styles.letter} aria-hidden="true">
            {weekdayShort(addDays('2026-01-04', i))[0]}
          </span>
        ))}
        {days.map((date, i) => {
          const { state, done, due } = dayState(habits, date)
          const future = date > today
          const classes = [styles.day]
          let share = 0
          if (future) classes.push(styles.future)
          else {
            if (chain.has(date)) {
              classes.push(styles.chain)
              if (state === 'free') classes.push(styles.free)
              if (chain.has(addDays(date, -1)) && weekdayIndex(date) !== 0 && i > 0) classes.push(styles.joinLeft)
              if (chain.has(addDays(date, 1)) && weekdayIndex(date) !== 6 && i < days.length - 1)
                classes.push(styles.joinRight)
            } else if (state === 'part') {
              classes.push(styles.part)
              share = Math.min(1, done / Math.max(1, due))
            } else if (state === 'full') classes.push(styles.chain)
          }
          if (date === today) classes.push(styles.today)
          if (date === picked && date !== today) classes.push(styles.picked)
          return (
            <button
              key={date}
              type="button"
              className={classes.join(' ')}
              style={{ gridColumnStart: i === 0 ? weekdayIndex(date) + 1 : undefined, '--share': share } as CSSProperties}
              aria-label={`${monthShort(date)} ${dayOf(date)}${future ? '' : `, ${done} of ${due} done`}`}
              aria-pressed={date === picked}
              disabled={future}
              onClick={() => onPick(date)}
            >
              <span className="nums">{dayOf(date)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function Row({ habit, day, focused, onFocus }: { habit: Habit; day: DateStr; focused: boolean; onFocus: () => void }) {
  const [open, setOpen] = useState(false)
  const more = useRef<HTMLButtonElement>(null)
  const done = habit.done.includes(day)

  function close() {
    setOpen(false)
    more.current?.focus()
  }

  return (
    <div className={focused ? `${styles.row} ${styles.focused}` : styles.row} role="group" aria-label={habit.name}>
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
      <button type="button" className={styles.name} aria-pressed={focused} title="Show only this habit" onClick={onFocus}>
        <span>{habit.name}</span>
        {isHabitDay(habit, day) ? null : <small>day off</small>}
      </button>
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
