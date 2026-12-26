import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useEffect } from 'react'
import { tomorrowCount } from '../model/list.ts'
import { useStore } from '../store/store.ts'
import { SignIn } from './SignIn.tsx'
import { Toast } from './Toast.tsx'
import { BlockPopover } from './calendar/BlockPopover.tsx'
import { OverflowPopover } from './calendar/OverflowPopover.tsx'
import { TimeGrid } from './calendar/TimeGrid.tsx'
import { DragLayer } from './drag/DragLayer.tsx'
import { leaveGrid } from './drag/controller.ts'
import { HabitsScreen } from './habits/HabitsScreen.tsx'
import { Header } from './header/Header.tsx'
import { useKeys } from './keys.ts'
import { MonthView } from './month/MonthView.tsx'
import { quick } from './motion.ts'
import { useLogReminder } from './useLogReminder.ts'
import { Tooltip } from './parts/Tooltip.tsx'
import { Sidebar } from './sidebar/Sidebar.tsx'
import styles from './App.module.css'

export function App() {
  const signedIn = useStore((s) => s.user !== null)
  const reduced = useReducedMotion() ?? false
  useTitle()
  return (
    <MotionConfig skipAnimations={reduced}>
      {signedIn ? <Planner /> : <SignIn />}
      <Tooltip />
    </MotionConfig>
  )
}

function Planner() {
  useKeys()
  useLogReminder()
  const month = useStore((s) => s.view === 'month')
  const popover = useStore((s) => s.popover)
  const armed = useStore((s) => s.armed !== null)
  const habits = useStore((s) => s.screen === 'habits')

  useEffect(() => {
    if (!armed) leaveGrid()
  }, [armed])

  return (
    <div className={styles.app}>
      <Header />
      <div className={styles.body}>
        {/* The calendar stays in place underneath, so it is as you left it when you come back. */}
        <div className={styles.main} inert={habits}>
          <Sidebar />
          <main className={styles.calendar}>
            <AnimatePresence initial={false}>
              <motion.div
                key={month ? 'month' : 'time'}
                className={styles.view}
                initial={{ opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, pointerEvents: 'none' }}
                transition={quick}
              >
                {month ? <MonthView /> : <TimeGrid />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
        <AnimatePresence>
          {habits ? (
            <motion.div
              className={styles.screen}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, pointerEvents: 'none' }}
              transition={quick}
            >
              <HabitsScreen />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {popover?.kind === 'block' ? (
          <BlockPopover
            key={popover.sessionId}
            sessionId={popover.sessionId}
            date={popover.date}
            isNew={popover.isNew}
          />
        ) : popover ? (
          <OverflowPopover key="more" date={popover.date} ids={popover.ids} besideId={popover.besideId} />
        ) : null}
      </AnimatePresence>
      <Toast />
      <DragLayer />
    </div>
  )
}

/** Tomorrow's count in the tab title, so it is visible from another tab. */
function useTitle(): void {
  const count = useStore((s) => tomorrowCount(Object.values(s.workItems), s.today))
  useEffect(() => {
    document.title = count > 0 ? `Before11 (${count} due tomorrow)` : 'Before11'
    return () => {
      document.title = 'Before11'
    }
  }, [count])
}
