import { AnimatePresence, motion, type Variants } from 'motion/react'
import { setPanel } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { glide, leave, slide } from '../motion.ts'
import { Segmented } from '../parts/Segmented.tsx'
import { CoursesPanel } from './CoursesPanel.tsx'
import { TaskPanel } from './TaskPanel.tsx'
import styles from './Sidebar.module.css'

const TABS = [
  { id: 'tasks', label: 'To do' },
  { id: 'courses', label: 'Courses' },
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
  const dir = panel === 'courses' ? 1 : -1
  return (
    <motion.aside
      className={styles.side}
      aria-label="To do and courses"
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
              {panel === 'courses' ? <CoursesPanel /> : <TaskPanel />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </motion.aside>
  )
}
