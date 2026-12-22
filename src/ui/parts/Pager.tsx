import { AnimatePresence, motion, type Variants } from 'motion/react'
import type { ReactNode } from 'react'
import { page, quick } from '../motion.ts'
import styles from './Pager.module.css'

/** Direction of travel: -1 back, 1 forward, 0 when the view itself changed. */
export type Direction = -1 | 0 | 1

// Whole `transform` strings, not `x`, so the browser runs the slide off the main thread.
const variants: Variants = {
  enter: (dir: Direction) => (dir === 0 ? { transform: 'translateX(0%)', opacity: 0 } : { transform: `translateX(${dir * 100}%)`, opacity: 1 }),
  rest: { transform: 'translateX(0%)', opacity: 1 },
  leave: (dir: Direction) => ({
    ...(dir === 0 ? { transform: 'translateX(0%)', opacity: 0 } : { transform: `translateX(${dir * -100}%)`, opacity: 1 }),
    pointerEvents: 'none' as const,
    transition: dir === 0 ? quick : page,
  }),
}

/**
 * Slides from one range of days to the next, like paper on a roll. The old range leaves as the new
 * one arrives, and clicking again part way just sends the next one after it.
 */
export function Pager({
  id,
  dir,
  className = '',
  children,
}: {
  id: string
  dir: Direction
  className?: string
  children: ReactNode
}) {
  return (
    <AnimatePresence initial={false} custom={dir}>
      <motion.div
        key={id}
        className={`${styles.page} ${className}`}
        custom={dir}
        variants={variants}
        initial="enter"
        animate="rest"
        exit="leave"
        transition={dir === 0 ? quick : page}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}
