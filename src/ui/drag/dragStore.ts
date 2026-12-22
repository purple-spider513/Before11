import { create } from 'zustand'
import type { DateStr } from '../../model/types.ts'

export type DragKind = 'move' | 'resizeTop' | 'resizeBottom' | 'draw' | 'list' | 'chip'

/** Where the block would land right now, snapped to 15 minutes, or 5 once held still. `end` can run past midnight. */
export interface Slot {
  date: DateStr
  start: number
  end: number
  fill: string
}

/** What the floating copy looks like. */
export interface Look {
  title: string
  sub: string
  fill: string
}

export interface DragState {
  kind: DragKind | null
  /** Hidden in the calendar while its floating copy is in the air, including while it settles. */
  hiddenId: string | null
  /** The one day the hidden block was lifted from. Null hides every part of it. */
  hiddenDate: DateStr | null
  workItemId: string | null
  slot: Slot | null
  /** All-day cell or month day under the pointer. */
  over: { zone: 'allday' | 'month'; date: DateStr } | null
  look: Look | null
  /** Time label shown on the floating copy. */
  time: string
  /** The pointer is resting, so the 5-minute lines are on their way in. */
  hint: boolean
  /** Snapping to 5 minutes, after the pointer was held still. */
  fine: boolean
}

export const IDLE: DragState = {
  kind: null,
  hiddenId: null,
  hiddenDate: null,
  workItemId: null,
  slot: null,
  over: null,
  look: null,
  time: '',
  hint: false,
  fine: false,
}

/** Kept apart from the app's store, so a drag only redraws the columns it touches. */
export const useDrag = create<DragState>(() => IDLE)
