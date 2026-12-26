import { AnimatePresence, motion, type Variants } from 'motion/react'
import { useState } from 'react'
import { setPanel } from '../../store/actions.ts'
import { useStore, type State } from '../../store/store.ts'
import { glide, leave, slide } from '../motion.ts'
import { Segmented } from '../parts/Segmented.tsx'
import { CoursesPanel } from './CoursesPanel.tsx'
import { HabitsPanel } from './HabitsPanel.tsx'
import { TaskPanel } from './TaskPanel.tsx'
import { hasHabits } from './hasHabits.ts'
import styles from './Sidebar.module.css'

const TABS = [
  { id: 'tasks', label: 'To do' },
  { id: 'courses', label: 'Courses' },
  ...(hasHabits() ? [{ id: 'habits', label: 'Habits' } as const] : []),
] as const

const WIDTH = 312

const variants: Variants = {
  enter: (dir: number) => ({ transform: `translateX(${dir * 40}px)`, opacity: 0 }),
  rest: { transform: 'translateX(0px)', opacity: 1, transition: glide },
  leave: (dir: number) => ({
    transform: `translateX(${dir * -40}px)`,
    opacity: 0,
    pointerEvents: 'none' as const,
    transition: leave,
  }),
}

export function Sidebar() {
  const collapsed = useStore((s) => s.listCollapsed)
  const panel = useStore((s) => s.panel)
  const dir = useTabDirection(panel)
  return (
    <motion.aside
      className={styles.side}
      aria-label={TABS.map((tab) => tab.label).join(', ')}
      initial={false}
      animate={{ width: collapsed ? 0 : WIDTH }}
      transition={slide}
      inert={collapsed}
    >
      <div className={styles.inner}>
        <div className={styles.tabs}>
          <Segmented label="Panel" options={TABS} value={panel} onChange={setPanel} />
        </div>
        <div className={styles.panels}>
          <AnimatePresence initial={false} custom={dir}>
            <motion.div
              key={panel}
              className={styles.panel}
              custom={dir}
              variants={variants}
              initial="enter"
              animate="rest"
              exit="leave"
            >
              {panel === 'courses' ? <CoursesPanel /> : panel === 'habits' ? <HabitsPanel /> : <TaskPanel />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </motion.aside>
  )
}

/** 1 when the last switch went to a tab further right, or -1 when it went left. */
function useTabDirection(panel: State['panel']): number {
  const at = TABS.findIndex((tab) => tab.id === panel)
  const [last, setLast] = useState({ at, dir: 1 })
  if (last.at === at) return last.dir
  const dir = at > last.at ? 1 : -1
  setLast({ at, dir })
  return dir
}
