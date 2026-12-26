import { create } from 'zustand'
import { nowMinute, startOfMonth, todayStr } from '../model/dates.ts'
import type { TimeEntry } from '../model/timeLog.ts'
import type { Course, DateStr, Habit, Profile, Session, View, WorkItem } from '../model/types.ts'
import { loadListCollapsed, loadLogOpen, loadLogRemind, loadView } from './device.ts'

export interface AuthUser {
  id: string
  email: string
}

export interface State {
  courses: Record<string, Course>
  workItems: Record<string, WorkItem>
  sessions: Record<string, Session>
  timeEntries: Record<string, TimeEntry>
  habits: Record<string, Habit>
  profile: Profile | null
  loaded: { courses: boolean; workItems: boolean; sessions: boolean }
  pendingDeletes: Set<string>
  today: DateStr
  nowMinute: number
  screen: 'calendar' | 'habits'
  /** The first of the month the habits screen shows. */
  habitMonth: DateStr
  view: View
  anchor: DateStr
  listCollapsed: boolean
  logOpen: boolean
  logRemind: boolean
  selection: { kind: 'session'; sessionId: string; date: DateStr } | null
  /** A list item picked up with its Plan button, waiting for a click on the calendar. */
  armed: { workItemId: string } | null
  editingWorkItemId: string | null
  addOpen: boolean
  panel: 'tasks' | 'courses'
  popover:
    | { kind: 'block'; sessionId: string; date: DateStr; isNew: boolean }
    | { kind: 'overflow'; date: DateStr; ids: string[]; besideId: string }
    | null
  monthOverlayDate: DateStr | null
  toast: { id: number; text: string } | null
  sync: { state: 'ok' | 'offline' | 'error'; code?: string }
  transport: 'realtime' | 'polling'
  user: AuthUser | null
}

const today = todayStr()

export const useStore = create<State>(() => ({
  courses: {},
  workItems: {},
  sessions: {},
  timeEntries: {},
  habits: {},
  profile: null,
  loaded: { courses: false, workItems: false, sessions: false },
  pendingDeletes: new Set<string>(),
  today,
  nowMinute: nowMinute(),
  screen: 'calendar',
  habitMonth: startOfMonth(today),
  view: loadView(),
  anchor: today,
  listCollapsed: loadListCollapsed(),
  logOpen: loadLogOpen(),
  logRemind: loadLogRemind(),
  selection: null,
  armed: null,
  editingWorkItemId: null,
  addOpen: false,
  panel: 'tasks',
  popover: null,
  monthOverlayDate: null,
  toast: null,
  sync: { state: 'ok' },
  transport: 'realtime',
  user: null,
}))
