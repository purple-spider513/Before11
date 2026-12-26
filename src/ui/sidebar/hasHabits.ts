import { isDemo } from '../../dev/demo.ts'
import { isDesktopApp } from '../../store/device.ts'

/** Habits are part of the desktop app only. The demo shows them too, so they can be worked on in a browser. */
export function hasHabits(): boolean {
  return isDesktopApp() || isDemo()
}
