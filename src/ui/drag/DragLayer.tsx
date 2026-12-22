import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { useDrag } from './dragStore.ts'
import { ghost } from './ghost.ts'
import styles from './DragLayer.module.css'

/** Draws the floating copy. `ghost` moves it, and this only fills in what it says. */
export function DragLayer() {
  const ref = useRef<HTMLDivElement>(null)
  const look = useDrag((s) => s.look)
  const time = useDrag((s) => s.time)
  const fine = useDrag((s) => s.fine)
  const resizing = useDrag((s) => s.kind === 'draw' || (s.kind?.startsWith('resize') ?? false))

  useLayoutEffect(() => {
    ghost.bind(ref.current)
    return () => ghost.bind(null)
  }, [])

  return (
    <div ref={ref} className={styles.layer} aria-hidden="true">
      <div className={resizing ? styles.copy : `${styles.copy} ${styles.lifted}`} style={{ '--c': look?.fill } as CSSProperties}>
        {look?.sub ? <div className={styles.name}>{look.sub}</div> : null}
        <div className={look?.sub ? `${styles.line} ${styles.extra}` : styles.name}>{look?.title}</div>
        <div className={fine ? `${styles.ticks} ${styles.fine}` : styles.ticks} />
        {time ? <div className={`${styles.line} ${styles.time} nums`}>{time}</div> : null}
      </div>
    </div>
  )
}
