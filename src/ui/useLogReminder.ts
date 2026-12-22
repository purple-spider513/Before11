import { useEffect, useRef } from 'react'
import { formatRange } from '../model/minutes.ts'
import { SLOT_MINUTES, slotToRemind } from '../model/timeLog.ts'
import { useStore } from '../store/store.ts'

/** One quiet notification when a slot ends with nothing written. Off unless switched on. */
export function useLogReminder(): void {
  const on = useStore((s) => s.logRemind)
  const minute = useStore((s) => s.nowMinute)
  const last = useRef('')

  useEffect(() => {
    if (!on || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const { today, timeEntries } = useStore.getState()
    const start = slotToRemind(timeEntries, today, minute)
    if (start === null || last.current === `${today} ${start}`) return
    last.current = `${today} ${start}`
    const note = new Notification('What did you do?', {
      body: formatRange(start, start + SLOT_MINUTES),
      tag: 'b11-log',
      silent: true,
    })
    note.onclick = () => {
      window.focus()
      note.close()
    }
  }, [on, minute])
}
