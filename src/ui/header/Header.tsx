import { AnimatePresence, motion } from 'motion/react'
import { groupUnfinished } from '../../model/list.ts'
import { formatMonthTitle } from '../../model/dates.ts'
import { headerLabel, stepWord } from '../../model/range.ts'
import type { View } from '../../model/types.ts'
import { goToday, setScreen, setView, stepHabitMonth, stepRange, toggleList } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { hasHabits } from '../habits/hasHabits.ts'
import { leave, quick } from '../motion.ts'
import { IconButton } from '../parts/IconButton.tsx'
import { Segmented } from '../parts/Segmented.tsx'
import { useDirection } from '../parts/useDirection.ts'
import { Countdown } from './Countdown.tsx'
import { LogMenu } from './LogMenu.tsx'
import { Status } from './Status.tsx'
import styles from './Header.module.css'

const VIEWS: { id: View; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: '3day', label: '3 days' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
]

const SCREENS = [
  { id: 'calendar', label: 'Plan' },
  { id: 'habits', label: 'Habits' },
] as const

/** Picks the calendar or the habits screen. It sits in the same place on both. */
function Screens() {
  const screen = useStore((s) => s.screen)
  if (!hasHabits()) return null
  return (
    <div className={styles.screens}>
      <Segmented label="Screen" options={SCREENS} value={screen} onChange={setScreen} />
    </div>
  )
}

export function Header() {
  const screen = useStore((s) => s.screen)
  return screen === 'habits' ? <HabitsHeader /> : <CalendarHeader />
}

function HabitsHeader() {
  const month = useStore((s) => s.habitMonth)
  return (
    <header className={styles.header}>
      <Screens />
      <button type="button" className="btn" onClick={() => stepHabitMonth(0)}>
        Today
      </button>
      <div className={styles.steps}>
        <IconButton icon="left" label="Previous month" shortcut="←" onClick={() => stepHabitMonth(-1)} />
        <IconButton icon="right" label="Next month" shortcut="→" onClick={() => stepHabitMonth(1)} />
      </div>
      <h1 className={`${styles.range} nums`} aria-live="polite">
        {formatMonthTitle(month)}
      </h1>
      <div className={styles.spacer} />
      <Status />
    </header>
  )
}

function CalendarHeader() {
  const view = useStore((s) => s.view)
  const anchor = useStore((s) => s.anchor)
  const collapsed = useStore((s) => s.listCollapsed)
  const label = headerLabel(view, anchor)
  const dir = useDirection(view, anchor)
  const word = stepWord(view)

  return (
    <header className={styles.header}>
      <div className={styles.toggle}>
        <IconButton icon="sidebar" label={collapsed ? 'Show list' : 'Hide list'} shortcut="L" aria-expanded={!collapsed} onClick={toggleList} />
        {collapsed ? <LeftBadge /> : null}
      </div>
      <Screens />
      <button
        type="button"
        className="btn"
        onClick={() => {
          goToday()
          window.dispatchEvent(new Event('b11:now'))
        }}
      >
        Today
      </button>
      <div className={styles.steps}>
        <IconButton icon="left" label={`Previous ${word}`} shortcut="←" onClick={() => stepRange(-1)} />
        <IconButton icon="right" label={`Next ${word}`} shortcut="→" onClick={() => stepRange(1)} />
      </div>
      <h1 className={`${styles.range} nums`} aria-live="polite">
        <AnimatePresence initial={false} mode="popLayout" custom={dir}>
          <motion.span
            key={label}
            custom={dir}
            variants={{
              enter: (d: number) => ({ x: d * 14, opacity: 0 }),
              rest: { x: 0, opacity: 1, transition: quick },
              leave: (d: number) => ({ x: d * -14, opacity: 0, transition: leave }),
            }}
            initial="enter"
            animate="rest"
            exit="leave"
          >
            {label}
          </motion.span>
        </AnimatePresence>
      </h1>
      <div className={styles.spacer} />
      <Status />
      <Countdown />
      <LogMenu />
      <div className={styles.views}>
        <Segmented label="View" options={VIEWS} value={view} onChange={setView} />
      </div>
    </header>
  )
}

/** How much is left, shown on the button while the list is hidden. */
function LeftBadge() {
  const items = useStore((s) => s.workItems)
  const courses = useStore((s) => s.courses)
  const today = useStore((s) => s.today)
  const groups = groupUnfinished(Object.values(items), courses, today)
  const left = Object.values(groups).reduce((sum, rows) => sum + rows.length, 0)
  if (left === 0) return null
  return <span className={groups.overdue.length ? `${styles.badge} ${styles.overdue} nums` : `${styles.badge} nums`}>{left}</span>
}
