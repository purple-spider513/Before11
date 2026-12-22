/** The desktop app's window has no system title bar, so these stand in for it. The web app has none. */
export interface WindowBridge {
  minimize: () => void
  toggleMaximize: () => void
  close: () => void
  /** Reports whether the window is maximized, now and on each change. Returns a way to stop. */
  onMaximized: (cb: (maximized: boolean) => void) => () => void
}

export function desktopWindow(): WindowBridge | undefined {
  return (window as unknown as { before11Desktop?: { window?: WindowBridge } }).before11Desktop?.window
}
