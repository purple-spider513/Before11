import { AnimatePresence, motion } from 'motion/react'
import { dismissToast, undo } from '../store/actions.ts'
import { useStore } from '../store/store.ts'
import { glide, leave } from './motion.ts'
import styles from './Toast.module.css'

export function Toast() {
  const toast = useStore((s) => s.toast)
  return (
    <div className={styles.place}>
      <AnimatePresence mode="popLayout">
        {toast ? (
          <motion.div
            key={toast.id}
            className={styles.toast}
            role="status"
            data-toast=""
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: glide }}
            exit={{ opacity: 0, scale: 0.96, transition: leave }}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => {
                undo()
                dismissToast()
              }}
            >
              Undo
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
