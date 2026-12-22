import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import styles from './Tooltip.module.css'

interface Tip {
  text: string
  x: number
  y: number
  below: boolean
}

const DELAY_MS = 350

let setTip: ((tip: Tip | null) => void) | null = null
let timer: number | undefined
let shownAt = 0
let quietUntil = 0

/** Waits a moment before the first tip, then shows neighbors at once while you move across them. */
export function showTooltip(anchor: HTMLElement, text: string): void {
  window.clearTimeout(timer)
  if (Date.now() < quietUntil) return
  const warm = Date.now() - shownAt < 400
  timer = window.setTimeout(
    () => {
      if (!anchor.isConnected) return
      const rect = anchor.getBoundingClientRect()
      const below = rect.top < 60
      setTip?.({ text, x: rect.left + rect.width / 2, y: below ? rect.bottom + 6 : rect.top - 6, below })
    },
    warm ? 0 : DELAY_MS,
  )
}

export function hideTooltip(): void {
  window.clearTimeout(timer)
  setTip?.(null)
}

/** After a drop the block appears right under the pointer, which nobody moved there to read a tip. */
export function quietTooltip(): void {
  hideTooltip()
  quietUntil = Date.now() + 600
}

/** Shows the full text only when the element has cut it off. */
export function showIfCut(el: HTMLElement, text: string): void {
  const lines = [el, ...el.querySelectorAll<HTMLElement>('[data-line]')]
  if (lines.some((line) => line.scrollWidth > line.clientWidth + 1)) showTooltip(el, text)
}

export function Tooltip() {
  const [tip, set] = useState<Tip | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setTip = (next) => {
      set((current) => {
        if (current && !next) shownAt = Date.now()
        return next
      })
    }
    window.addEventListener('pointerdown', hideTooltip, true)
    window.addEventListener('keydown', hideTooltip, true)
    return () => {
      setTip = null
      window.removeEventListener('pointerdown', hideTooltip, true)
      window.removeEventListener('keydown', hideTooltip, true)
    }
  }, [])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !tip) return
    const half = el.offsetWidth / 2
    el.style.left = `${Math.min(Math.max(8 + half, tip.x), window.innerWidth - 8 - half)}px`
  }, [tip])

  return (
    <AnimatePresence>
      {tip ? (
        <div key="tip" ref={ref} className={tip.below ? styles.below : styles.above} style={{ left: tip.x, top: tip.y }}>
          <motion.div
            className={styles.tip}
            role="tooltip"
            initial={{ opacity: 0, y: tip.below ? -3 : 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
          >
            {tip.text}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  )
}
