import { useEffect } from 'react'
import {
  clearSelection,
  closeAdd,
  closeEditor,
  closeMonth,
  closePopover,
  deleteSelected,
  disarm,
  goToday,
  openAdd,
  openBlock,
  setScreen,
  stepHabitMonth,
  setView,
  stepRange,
  toggleList,
  undo,
} from '../store/actions.ts'
import { useStore } from '../store/store.ts'
import { hasHabits } from './habits/hasHabits.ts'
import { closeBlockPopover } from './calendar/BlockPopover.tsx'
import { cancelGesture } from './drag/controller.ts'

/** The habits screen has its own few keys, so none of them can reach the hidden calendar. */
const HABIT_SHORTCUTS: Record<string, () => void> = {
  h: () => setScreen('calendar'),
  t: () => stepHabitMonth(0),
  d: () => toCalendar('day'),
  w: () => toCalendar('week'),
  m: () => toCalendar('month'),
  arrowleft: () => stepHabitMonth(-1),
  arrowright: () => stepHabitMonth(1),
}

function toCalendar(view: 'day' | 'week' | 'month'): void {
  setScreen('calendar')
  setView(view)
}

function typing(): boolean {
  return document.activeElement?.matches('input, textarea, select, [contenteditable]') ?? false
}

/** Escape backs out of one thing at a time, the most recent first. */
function escape(): void {
  const state = useStore.getState()
  if (cancelGesture()) return
  if (state.popover) {
    if (!closeBlockPopover(false)) closePopover()
  } else if (state.armed) disarm()
  else if (state.monthOverlayDate) closeMonth()
  else if (state.addOpen) closeAdd()
  else if (state.editingWorkItemId) closeEditor()
  else if (state.selection) clearSelection()
}

const SHORTCUTS: Record<string, () => void> = {
  n: openAdd,
  l: toggleList,
  h: () => {
    if (hasHabits() && !useStore.getState().popover) setScreen('habits')
  },
  t: () => {
    goToday()
    window.dispatchEvent(new Event('b11:now'))
  },
  d: () => setView('day'),
  w: () => setView('week'),
  m: () => setView('month'),
  arrowleft: () => stepRange(-1),
  arrowright: () => stepRange(1),
}

export function useKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        escape()
        return
      }
      if (typing()) return
      const key = e.key.toLowerCase()
      if ((e.metaKey || e.ctrlKey) && key === 'z') {
        e.preventDefault()
        undo()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (useStore.getState().screen === 'habits') {
        const run = HABIT_SHORTCUTS[key]
        const inDialog = e.target instanceof Element && e.target.closest('[role="dialog"]')
        if (run && !inDialog) {
          e.preventDefault()
          run()
        }
        return
      }
      const target = e.target instanceof Element ? e.target : null
      const inPanel = target?.closest('[role="dialog"], form') && !target.matches('[data-popover]')
      const { selection, sessions, popover } = useStore.getState()
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection && (!inPanel || popover?.kind === 'block')) {
        e.preventDefault()
        // A block that was only just made has nothing saved to delete.
        if (popover?.kind === 'block' && popover.isNew) closeBlockPopover(false)
        else deleteSelected()
        return
      }
      if (e.key === 'Enter' && e.target instanceof HTMLElement && !inPanel) {
        // The focused block, reached with Tab, or else the selected one.
        const block = e.target.closest<HTMLElement>('[data-block]')
        if ((block || e.target === document.body) && selection && sessions[selection.sessionId]) {
          e.preventDefault()
          openBlock(selection.sessionId, selection.date)
        }
        return
      }
      const run = SHORTCUTS[key]
      if (run && !inPanel) {
        e.preventDefault()
        run()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
