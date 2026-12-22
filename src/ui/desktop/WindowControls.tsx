import { useEffect, useState } from 'react'
import { desktopWindow } from './bridge.ts'
import styles from './WindowControls.module.css'

/** Minimize, maximize and close, drawn like GNOME's. Renders nothing in a browser. */
export function WindowControls() {
  const bridge = desktopWindow()
  const [maximized, setMaximized] = useState(false)
  useEffect(() => bridge?.onMaximized(setMaximized), [bridge])
  if (!bridge) return null
  return (
    <div className={styles.controls}>
      <button type="button" className={styles.button} aria-label="Minimize" onClick={bridge.minimize}>
        <Glyph d="M4.5 10.5h7" />
      </button>
      <button type="button" className={styles.button} aria-label={maximized ? 'Restore' : 'Maximize'} onClick={bridge.toggleMaximize}>
        <Glyph d={maximized ? 'M4.5 6.5h5v5h-5zM6.5 6.5v-2h5v5h-2' : 'M4.5 4.5h7v7h-7z'} />
      </button>
      <button type="button" className={styles.button} aria-label="Close" onClick={bridge.close}>
        <Glyph d="M5 5l6 6M11 5l-6 6" />
      </button>
    </div>
  )
}

/** A bar to move and close the window by, for screens that have no header. */
export function TitleStrip() {
  if (!desktopWindow()) return null
  return (
    <div className={`${styles.drag} ${styles.strip}`}>
      <WindowControls />
    </div>
  )
}

/** The class that lets a bar move the window, or nothing in a browser. */
export function dragClass(): string {
  return desktopWindow() ? styles.drag : ''
}

function Glyph({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}
