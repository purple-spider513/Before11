import { AnimatePresence, motion } from 'motion/react'
import { groupUnfinished } from '../../model/list.ts'
import { headerLabel, stepWord } from '../../model/range.ts'
import type { View } from '../../model/types.ts'
import { goToday, setView, stepRange, toggleList } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { WindowControls, dragClass } from '../desktop/WindowControls.tsx'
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

export function Header() {
  const view = useStore((s) => s.view)
  const anchor = useStore((s) => s.anchor)
  const collapsed = useStore((s) => s.listCollapsed)
  const label = headerLabel(view, anchor)
  const dir = useDirection(view, anchor)
  const word = stepWord(view)

  return (
    <header className={`${styles.header} ${dragClass()}`}>
      <div className={styles.toggle}>
        <IconButton icon="sidebar" label={collapsed ? 'Show list' : 'Hide list'} shortcut="L" aria-expanded={!collapsed} onClick={toggleList} />
        {collapsed ? <LeftBadge /> : null}
      </div>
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
      <WindowControls />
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
