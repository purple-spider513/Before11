import { AnimatePresence } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { clearSelection, setLogRemind, toggleLog } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { IconButton } from '../parts/IconButton.tsx'
import { Popover } from '../parts/Popover.tsx'
import styles from './LogMenu.module.css'

/** Present only in the Linux desktop app. */
interface Tracker {
  getTracking: () => boolean | Promise<boolean>
  setTracking: (on: boolean) => void | Promise<unknown>
}

function tracker(): Tracker | undefined {
  return (window as unknown as { before11Desktop?: Partial<Tracker> }).before11Desktop?.setTracking
    ? (window as unknown as { before11Desktop: Tracker }).before11Desktop
    : undefined
}

export function LogMenu() {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)

  return (
    <>
      <IconButton
        ref={button}
        icon="log"
        label="Time log"
        aria-expanded={open}
        onClick={() => {
          clearSelection()
          setOpen((was) => !was)
        }}
      />
      <AnimatePresence>
        {open ? (
          <Popover
            label="Time log"
            width={248}
            anchor={() => button.current?.getBoundingClientRect() ?? null}
            onDismiss={() => setOpen(false)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return
              e.stopPropagation()
              setOpen(false)
              button.current?.focus()
            }}
          >
            <Options />
          </Popover>
        ) : null}
      </AnimatePresence>
    </>
  )
}

function Options() {
  const show = useStore((s) => s.logOpen)
  const remind = useStore((s) => s.logRemind)
  const blocked = remind && typeof Notification !== 'undefined' && Notification.permission === 'denied'
  return (
    <div className={styles.menu}>
      <label className={styles.row}>
        <input type="checkbox" checked={show} onChange={toggleLog} autoFocus />
        Show the time log
      </label>
      <label className={styles.row}>
        <input type="checkbox" checked={remind} onChange={(e) => setLogRemind(e.target.checked)} />
        Remind me every 30 minutes
      </label>
      {blocked ? <p className={styles.note}>Notifications are blocked for this site in your browser.</p> : null}
      {tracker() ? <TrackingRow tracker={tracker()!} /> : null}
    </div>
  )
}

function TrackingRow({ tracker }: { tracker: Tracker }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    void Promise.resolve(tracker.getTracking()).then(setOn)
  }, [tracker])
  return (
    <>
      <label className={styles.row}>
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            setOn(e.target.checked)
            void tracker.setTracking(e.target.checked)
          }}
        />
        Track what I use
      </label>
      {on ? <p className={styles.note}>The first time, log out and back in before anything records.</p> : null}
    </>
  )
}
