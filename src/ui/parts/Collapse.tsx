import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { glide } from '../motion.ts'

/** Opens and closes by height, so whatever is below slides instead of jumping. */
export function Collapse({ open, children, onOpened }: { open: boolean; children: ReactNode; onOpened?: () => void }) {
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          key="body"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0, pointerEvents: 'none' }}
          transition={{ ...glide, opacity: { duration: 0.2 } }}
          style={{ overflow: 'hidden' }}
          onAnimationComplete={(name) => {
            if (typeof name === 'object' && 'height' in name && name.height === 'auto') onOpened?.()
          }}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
