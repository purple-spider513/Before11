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
  setView,
  stepRange,
  toggleList,
  undo,
} from '../store/actions.ts'
import { useStore } from '../store/store.ts'
import { closeBlockPopover } from './calendar/BlockPopover.tsx'
import { cancelGesture } from './drag/controller.ts'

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
      const inPanel = e.target instanceof Element && e.target.closest('[role="dialog"], form')
      const { selection, sessions } = useStore.getState()
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection && !inPanel) {
        e.preventDefault()
        deleteSelected()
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
