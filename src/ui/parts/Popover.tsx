import { motion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { markDismiss } from '../dismiss.ts'
import type { Box } from '../drag/ghost.ts'
import { leave, quick } from '../motion.ts'
import styles from './Popover.module.css'

const GAP = 10
const EDGE = 10
const HEADER = 52

/**
 * A panel that grows out of the thing it describes and shrinks back into it. Put it inside an
 * AnimatePresence so it can leave.
 */
export function Popover({
  label,
  width,
  anchor,
  onDismiss,
  onKeyDown,
  children,
}: {
  label: string
  width: number
  anchor: () => Box | null
  /** Called with the element that was pressed outside the panel. */
  onDismiss: (target: Node) => void
  onKeyDown?: (e: KeyboardEvent) => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState({ left: EDGE, top: HEADER, origin: '0% 0%' })
  const dismiss = useRef(onDismiss)
  dismiss.current = onDismiss

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const box = anchor()
    // Its size can change while open, so keep it on screen as it grows.
    const position = () => {
      const height = el.offsetHeight
      const right = box ? box.left + box.width + GAP : EDGE
      const fits = right + width <= window.innerWidth - EDGE
      const left = Math.max(EDGE, fits || !box ? right : box.left - GAP - width)
      const wanted = box ? Math.max(box.top, HEADER) : HEADER
      const top = Math.max(HEADER, Math.min(wanted, window.innerHeight - EDGE - height))
      const y = box ? Math.min(height, Math.max(0, box.top + Math.min(24, box.height / 2) - top)) : 0
      setPlace({ left, top, origin: `${fits ? 0 : 100}% ${y}px` })
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(el)
    return () => observer.disconnect()
    // The anchor is read once: the panel should not chase a block that moves under it.
  }, [])

  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (ref.current?.contains(e.target as Node)) return
      markDismiss(e)
      dismiss.current(e.target as Node)
    }
    window.addEventListener('pointerdown', down, true)
    return () => window.removeEventListener('pointerdown', down, true)
  }, [])

  return (
    <motion.div
      ref={ref}
      className={styles.pop}
      role="dialog"
      tabIndex={-1}
      aria-label={label}
      data-popover=""
      style={{ width, left: place.left, top: place.top, transformOrigin: place.origin }}
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1, transition: quick }}
      exit={{ opacity: 0, scale: 0.95, pointerEvents: 'none', transition: leave }}
      onKeyDown={onKeyDown}
    >
      {children}
    </motion.div>
  )
}
