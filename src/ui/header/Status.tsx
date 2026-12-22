import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { withCourse } from '../../model/list.ts'
import { courseById } from '../../model/types.ts'
import { disarm } from '../../store/actions.ts'
import { deviceTz } from '../../store/device.ts'
import { useStore } from '../../store/store.ts'
import { leave, quick } from '../motion.ts'
import { IconButton } from '../parts/IconButton.tsx'
import { showIfCut, hideTooltip } from '../parts/Tooltip.tsx'
import styles from './Status.module.css'

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

/** One line for whatever needs saying: what you are placing, or a problem with syncing. */
export function Status() {
  const armed = useStore((s) => (s.armed ? s.workItems[s.armed.workItemId] : undefined))
  const course = useStore((s) => courseById(s.courses, armed?.courseId))
  const month = useStore((s) => s.view === 'month')
  const sync = useStore((s) => s.sync)
  const profile = useStore((s) => s.profile)
  const online = useOnline()

  let text = ''
  if (armed) text = `Click a ${month ? 'day' : 'time'} for ${withCourse(course?.name, armed.title)}`
  else if (!online || sync.state === 'offline') text = 'Offline. Changes are saved here and will sync when you reconnect.'
  else if (sync.state === 'error') text = `Not syncing (${sync.code ?? 'error'}). Your changes are kept on this computer.`
  else if (profile && profile.tz !== deviceTz())
    text = `This computer's clock is in ${deviceTz()}. The planner was set up in ${profile.tz}. Times are not shifted.`

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {text ? (
        <motion.div
          key={armed ? 'placing' : 'status'}
          className={armed ? `${styles.pill} ${styles.placing}` : styles.pill}
          role="status"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0, transition: quick }}
          exit={{ opacity: 0, y: -6, transition: leave }}
          onPointerEnter={(e) => showIfCut(e.currentTarget, text)}
          onPointerLeave={hideTooltip}
        >
          <span data-line="">{text}</span>
          {armed ? <IconButton icon="close" label="Stop placing" shortcut="Esc" onClick={disarm} /> : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
