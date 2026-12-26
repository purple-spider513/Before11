import { nextCourseColor } from '../model/courseColor.ts'
import { addMonths, startOfMonth } from '../model/dates.ts'
import { clamp, snap5 } from '../model/minutes.ts'
import { stepAnchor } from '../model/range.ts'
import {
  courseById,
  type BlockColor,
  type Course,
  type DateStr,
  type Habit,
  type Importance,
  type Session,
  type View,
  type WorkItem,
  type WorkKind,
} from '../model/types.ts'
import { EVERY_DAY } from '../model/habits.ts'
import { withCourse } from '../model/list.ts'
import { courseToDb, habitToDb, sessionToDb, workItemToDb } from '../supabase/rows.ts'
import { enqueueWrite, scheduleWrite } from '../supabase/write.ts'
import { holdWrites, type Change, type UpsertChange } from '../supabase/outbox.ts'
import { deviceId, deviceTz, saveLastCourseId, saveListCollapsed, saveLogOpen, saveLogRemind, saveView } from './device.ts'
import { useStore, type State } from './store.ts'
import { pushUndo, undo as undoStack, type UndoOp } from './undo.ts'

function uid(): string | null {
  return useStore.getState().user?.id ?? null
}

function meta(existing?: { createdAt: number }): { createdAt: number; updatedAt: number; updatedBy: string } {
  return {
    createdAt: existing?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
    updatedBy: deviceId(),
  }
}

function commit(change: Change, patch: Partial<State>, entry?: { label: string; ops: UndoOp[] }): void {
  const authed = uid() != null
  const hasChange = (change.upserts?.length ?? 0) > 0 || (change.deletes?.length ?? 0) > 0
  if (authed && hasChange) holdWrites(change)
  useStore.setState(patch)
  if (entry && entry.ops.length) pushUndo(entry)
  if (!authed || !hasChange) return
  scheduleWrite(() => enqueueWrite(change))
}

function courseUpsert(course: Course, userId: string): UpsertChange {
  return { table: 'courses', id: course.id, model: course, row: courseToDb(course, userId) }
}

function itemUpsert(item: WorkItem, userId: string): UpsertChange {
  return { table: 'work_items', id: item.id, model: item, row: workItemToDb(item, userId) }
}

function sessionUpsert(session: Session, userId: string): UpsertChange {
  return { table: 'sessions', id: session.id, model: session, row: sessionToDb(session, userId) }
}

export function trimName(name: string): string {
  return name.trim().slice(0, 40)
}

export function trimTitle(title: string): string {
  return title.trim().slice(0, 120)
}

export function parseEstimate(raw: string): number | null {
  const text = raw.trim()
  if (!text) return null
  const n = Number(text)
  if (!Number.isFinite(n)) return null
  return clamp(Math.round(n / 5) * 5, 5, 1440)
}

export function findCourseByName(name: string): Course | null {
  const trimmed = trimName(name)
  if (!trimmed) return null
  const courses = Object.values(useStore.getState().courses)
  return (
    courses.find((course) => course.name.localeCompare(trimmed, undefined, { sensitivity: 'base' }) === 0) ?? null
  )
}

let toastSeq = 0
let toastTimer: number | undefined

export function showToast(text: string): void {
  const id = ++toastSeq
  useStore.setState({ toast: { id, text } })
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    if (useStore.getState().toast?.id === id) useStore.setState({ toast: null })
  }, 5_000)
}

export function dismissToast(): void {
  window.clearTimeout(toastTimer)
  useStore.setState({ toast: null })
}

export function undo(): void {
  undoStack()
}

export function setView(view: View): void {
  saveView(view)
  useStore.setState({ view, monthOverlayDate: null })
}

/** Shows one day on its own. */
export function openDay(date: DateStr): void {
  saveView('day')
  useStore.setState({ view: 'day', anchor: date, monthOverlayDate: null })
}

/** Switches between the calendar and the habits screen. Habits always opens on this month. */
export function setScreen(screen: State['screen']): void {
  const { today } = useStore.getState()
  useStore.setState({
    screen,
    habitMonth: startOfMonth(today),
    selection: null,
    popover: null,
    armed: null,
    addOpen: false,
    editingWorkItemId: null,
  })
}

export function stepHabitMonth(dir: -1 | 0 | 1): void {
  const { habitMonth, today } = useStore.getState()
  useStore.setState({ habitMonth: dir ? addMonths(habitMonth, dir) : startOfMonth(today) })
}

export function goToday(): void {
  useStore.setState({ anchor: useStore.getState().today, monthOverlayDate: null })
}

export function stepRange(dir: -1 | 1): void {
  const { view, anchor } = useStore.getState()
  useStore.setState({ anchor: stepAnchor(view, anchor, dir), monthOverlayDate: null })
}

export function toggleList(): void {
  const next = !useStore.getState().listCollapsed
  saveListCollapsed(next)
  useStore.setState({ listCollapsed: next })
}

function showPanel(panel: State['panel']): Partial<State> {
  if (useStore.getState().listCollapsed) saveListCollapsed(false)
  return { panel, listCollapsed: false }
}

export function setPanel(panel: State['panel']): void {
  useStore.setState({ ...showPanel(panel), addOpen: false, editingWorkItemId: null })
}

export function toggleLog(): void {
  const next = !useStore.getState().logOpen
  saveLogOpen(next)
  useStore.setState({ logOpen: next })
}

/** Asks for notification permission the first time reminders are switched on. */
export function setLogRemind(on: boolean): void {
  saveLogRemind(on)
  useStore.setState({ logRemind: on })
  if (on && typeof Notification !== 'undefined' && Notification.permission === 'default') {
    // Redraws the menu, which says so if the answer was no.
    void Notification.requestPermission().then(() => useStore.setState({ logRemind: useStore.getState().logRemind }))
  }
}

export function openAdd(): void {
  useStore.setState({ ...showPanel('tasks'), addOpen: true, editingWorkItemId: null, selection: null, armed: null })
}

export function closeAdd(): void {
  useStore.setState({ addOpen: false })
}

export function addCourse(name: string): Course | null {
  const userId = uid()
  const trimmed = trimName(name)
  if (!userId || !trimmed || findCourseByName(trimmed)) return null
  const state = useStore.getState()
  const created: Course = {
    id: crypto.randomUUID(),
    name: trimmed,
    color: nextCourseColor(Object.values(state.courses)),
    ...meta(),
  }
  commit(
    { upserts: [courseUpsert(created, userId)] },
    { courses: { ...state.courses, [created.id]: created } },
    { label: `Add ${trimmed}`, ops: [{ col: 'courses', id: created.id, before: null, after: created }] },
  )
  return created
}

/** Renames or recolors a course. Returns false when the name is blank or belongs to another course. */
export function updateCourse(id: string, patch: { name?: string; color?: Course['color'] }): boolean {
  const userId = uid()
  const state = useStore.getState()
  const existing = state.courses[id]
  if (!existing || !userId) return false
  const name = patch.name == null ? existing.name : trimName(patch.name)
  if (!name) return false
  const taken = findCourseByName(name)
  if (taken && taken.id !== id) return false
  const color = patch.color ?? existing.color
  if (name === existing.name && color === existing.color) return true
  const next: Course = { ...existing, name, color, ...meta(existing) }
  commit(
    { upserts: [courseUpsert(next, userId)] },
    { courses: { ...state.courses, [id]: next } },
    { label: `Edit ${name}`, ops: [{ col: 'courses', id, before: existing, after: next }] },
  )
  return true
}

/** Deletes a course that nothing uses. Finished work counts as use, so its history keeps its course. */
export function deleteCourse(id: string): boolean {
  const userId = uid()
  const state = useStore.getState()
  const course = state.courses[id]
  if (!course || !userId) return false
  if (Object.values(state.workItems).some((item) => item.courseId === id)) return false
  const courses = { ...state.courses }
  delete courses[id]
  const text = `Deleted ${course.name}`
  commit(
    { deletes: [{ table: 'courses', ids: [id] }] },
    { courses },
    { label: text, ops: [{ col: 'courses', id, before: course, after: null }] },
  )
  showToast(text)
  return true
}

function commitHabit(label: string, id: string, next: Habit | null): void {
  const userId = uid()
  const state = useStore.getState()
  if (!userId) return
  const before = state.habits[id] ?? null
  const habits = { ...state.habits }
  if (next) habits[id] = next
  else delete habits[id]
  commit(
    next
      ? { upserts: [{ table: 'habits', id, model: next, row: habitToDb(next, userId) }] }
      : { deletes: [{ table: 'habits', ids: [id] }] },
    { habits },
    { label, ops: [{ col: 'habits', id, before, after: next }] },
  )
}

export function addHabit(raw: string): boolean {
  const name = trimName(raw)
  if (!name) return false
  const id = crypto.randomUUID()
  commitHabit(`Add ${name}`, id, { id, name, days: EVERY_DAY, done: [], ...meta() })
  return true
}

/** Renames a habit, or changes its weekdays. Returns false for a blank name or no days at all. */
export function updateHabit(id: string, patch: Partial<Pick<Habit, 'name' | 'days'>>): boolean {
  const habit = useStore.getState().habits[id]
  if (!habit) return false
  const next: Habit = { ...habit, ...patch, name: trimName(patch.name ?? habit.name), ...meta(habit) }
  if (!next.name || !next.days) return false
  if (next.name === habit.name && next.days === habit.days) return true
  commitHabit(`Edit ${next.name}`, id, next)
  return true
}

/** Checks a habit off for one day, or takes the check back. */
export function toggleHabit(id: string, date: DateStr): void {
  const habit = useStore.getState().habits[id]
  if (!habit) return
  const done = habit.done.includes(date) ? habit.done.filter((day) => day !== date) : [...habit.done, date].sort()
  commitHabit(`Check ${habit.name}`, id, { ...habit, done, ...meta(habit) })
}

export function deleteHabit(id: string): void {
  const habit = useStore.getState().habits[id]
  if (!habit) return
  const text = `Deleted ${habit.name}`
  commitHabit(text, id, null)
  showToast(text)
}

function dueDate(date: DateStr | null): DateStr | null {
  return date ? date : null
}

function importanceOf(value: Importance | null): Importance | null {
  return value === 'low' || value === 'high' ? value : null
}

export function closeEditor(): void {
  useStore.setState({ editingWorkItemId: null })
}

export function submitAdd(input: {
  kind: WorkKind
  title: string
  date: DateStr | null
  course: Course | null
  estimate: number | null
  importance: Importance | null
}): void {
  const userId = uid()
  const state = useStore.getState()
  const title = trimTitle(input.title)
  if (!title || !userId) return
  const date = dueDate(input.date)
  const importance = importanceOf(input.importance)
  if (input.kind === 'task') {
    const item: WorkItem = {
      id: crypto.randomUUID(),
      courseId: null,
      kind: 'task',
      title,
      date,
      completedAt: null,
      estimateMinutes: input.estimate,
      importance,
      ...meta(),
    }
    commit(
      { upserts: [itemUpsert(item, userId)] },
      {
        workItems: { ...state.workItems, [item.id]: item },
        addOpen: false,
      },
      { label: `Add ${title}`, ops: [{ col: 'workItems', id: item.id, before: null, after: item }] },
    )
    return
  }
  const course = input.course
  if (!course || !date) return
  const item: WorkItem = {
    id: crypto.randomUUID(),
    courseId: course.id,
    kind: input.kind,
    title,
    date,
    completedAt: null,
    estimateMinutes: input.kind === 'exam' ? null : input.estimate,
    importance,
    ...meta(),
  }
  saveLastCourseId(course.id)
  commit(
    { upserts: [itemUpsert(item, userId)] },
    {
      workItems: { ...state.workItems, [item.id]: item },
      addOpen: false,
    },
    { label: `Add ${title}`, ops: [{ col: 'workItems', id: item.id, before: null, after: item }] },
  )
}

export function toggleRow(id: string): void {
  const open = useStore.getState().editingWorkItemId === id
  useStore.setState({ editingWorkItemId: open ? null : id, armed: null, addOpen: false, selection: null, popover: null })
}

export function openWorkItem(id: string): void {
  const item = useStore.getState().workItems[id]
  if (!item || item.completedAt) return
  useStore.setState({ ...showPanel('tasks'), editingWorkItemId: id, armed: null, addOpen: false, popover: null })
}

/** Picks up a list item so the next click on the calendar places it. */
export function armWorkItem(id: string): void {
  const armed = useStore.getState().armed
  useStore.setState({
    armed: armed?.workItemId === id ? null : { workItemId: id },
    editingWorkItemId: null,
    addOpen: false,
    selection: null,
    popover: null,
  })
}

export function saveEdit(input: {
  id: string
  kind: WorkKind
  title: string
  date: DateStr | null
  course: Course | null
  color: Course['color']
  estimate: number | null
  importance: Importance | null
}): boolean {
  const userId = uid()
  const state = useStore.getState()
  const existing = state.workItems[input.id]
  const title = trimTitle(input.title)
  if (!existing || !title || !userId) return false
  const date = dueDate(input.date)
  const importance = importanceOf(input.importance)
  if (input.kind === 'task') {
    const item: WorkItem = {
      ...existing,
      courseId: null,
      kind: 'task',
      title,
      date,
      estimateMinutes: input.estimate,
      importance,
      ...meta(existing),
    }
    const changed =
      item.courseId !== existing.courseId ||
      item.kind !== existing.kind ||
      item.title !== existing.title ||
      item.date !== existing.date ||
      item.estimateMinutes !== existing.estimateMinutes ||
      item.importance !== existing.importance
    if (!changed) {
      useStore.setState({ editingWorkItemId: null, armed: null })
      return true
    }
    commit(
      { upserts: [itemUpsert(item, userId)] },
      {
        workItems: { ...state.workItems, [item.id]: item },
        editingWorkItemId: null,
        armed: null,
      },
      { label: `Edit ${title}`, ops: [{ col: 'workItems', id: item.id, before: existing, after: item }] },
    )
    return true
  }
  const picked = input.course
  if (!picked || !date) return false
  const ops: UndoOp[] = []
  const upserts: UpsertChange[] = []
  let courses = state.courses
  let course = picked
  if (course.color !== input.color) {
    const next: Course = { ...course, color: input.color, ...meta(course) }
    ops.push({ col: 'courses', id: course.id, before: course, after: next })
    upserts.push(courseUpsert(next, userId))
    courses = { ...courses, [course.id]: next }
    course = next
  }
  const item: WorkItem = {
    ...existing,
    courseId: course.id,
    kind: input.kind,
    title,
    date,
    estimateMinutes: input.estimate,
    importance,
    ...meta(existing),
  }
  const changed =
    item.courseId !== existing.courseId ||
    item.kind !== existing.kind ||
    item.title !== existing.title ||
    item.date !== existing.date ||
    item.estimateMinutes !== existing.estimateMinutes ||
    item.importance !== existing.importance ||
    ops.length > 0
  if (!changed) {
    useStore.setState({ editingWorkItemId: null, armed: null })
    return true
  }
  ops.push({ col: 'workItems', id: item.id, before: existing, after: item })
  upserts.push(itemUpsert(item, userId))
  saveLastCourseId(course.id)
  commit(
    { upserts },
    {
      courses,
      workItems: { ...state.workItems, [item.id]: item },
      editingWorkItemId: null,
      armed: null,
    },
    { label: `Edit ${title}`, ops },
  )
  return true
}

export function deleteWorkItem(id: string): void {
  const userId = uid()
  const state = useStore.getState()
  const item = state.workItems[id]
  if (!item || !userId) return
  const sessions = Object.values(state.sessions).filter((session) => session.workItemId === id)
  const nextSessions = { ...state.sessions }
  const ops: UndoOp[] = [{ col: 'workItems', id, before: item, after: null }]
  for (const session of sessions) {
    delete nextSessions[session.id]
    ops.push({ col: 'sessions', id: session.id, before: session, after: null })
  }
  const nextItems = { ...state.workItems }
  delete nextItems[id]
  const deletes: Change['deletes'] = []
  if (sessions.length) deletes.push({ table: 'sessions', ids: sessions.map((session) => session.id) })
  deletes.push({ table: 'work_items', ids: [id] })
  const text =
    sessions.length > 0
      ? `Deleted ${item.title} and ${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'}`
      : `Deleted ${item.title}`
  commit({ deletes }, { workItems: nextItems, sessions: nextSessions, editingWorkItemId: null, armed: null }, {
    label: text,
    ops,
  })
  showToast(text)
}

export function completeWorkItem(id: string): void {
  const userId = uid()
  const state = useStore.getState()
  const item = state.workItems[id]
  if (!item || item.completedAt || !userId) return
  const next: WorkItem = { ...item, completedAt: state.today, ...meta(item) }
  commit(
    { upserts: [itemUpsert(next, userId)] },
    {
      workItems: { ...state.workItems, [id]: next },
      editingWorkItemId: state.editingWorkItemId === id ? null : state.editingWorkItemId,
      armed: state.armed?.workItemId === id ? null : state.armed,
    },
    { label: `Done: ${item.title}`, ops: [{ col: 'workItems', id, before: item, after: next }] },
  )
  showToast(`Done: ${item.title}`)
}

function enforceRange(start: number, end: number): { start: number; end: number } {
  let s = clamp(snap5(start), 0, 1435)
  let e = snap5(end)
  if (e < s + 15) e = s + 15
  if (e > 2880) e = 2880
  if (e - s < 15) s = Math.max(0, e - 15)
  return { start: s, end: e }
}

function plainBase(date: DateStr, start: number, end: number, title: string, color: BlockColor): Session {
  const range = enforceRange(start, end)
  return {
    id: crypto.randomUUID(),
    date,
    start: range.start,
    end: range.end,
    workItemId: null,
    title: title.trim() ? trimTitle(title) : 'Busy',
    color,
    repeat: 'none',
    tz: deviceTz(),
    ...meta(),
  }
}

export function createPlain(input: { date: DateStr; start: number; end: number }): string {
  const session = plainBase(input.date, input.start, input.end, 'Busy', 'slate')
  const state = useStore.getState()
  useStore.setState({
    sessions: { ...state.sessions, [session.id]: session },
    selection: { kind: 'session', sessionId: session.id, date: input.date },
    popover: { kind: 'block', sessionId: session.id, date: input.date, isNew: true },
    armed: null,
  })
  return session.id
}

/** Drops a new block that was never saved, so there is nothing to sync or undo. */
export function discardNew(id: string): void {
  const state = useStore.getState()
  const sessions = { ...state.sessions }
  delete sessions[id]
  useStore.setState({ sessions, popover: null, selection: null })
}

export function patchPlain(id: string, patch: Partial<Pick<Session, 'title' | 'color' | 'repeat'>>): void {
  const state = useStore.getState()
  const session = state.sessions[id]
  if (!session || session.workItemId) return
  useStore.setState({
    sessions: {
      ...state.sessions,
      [id]: { ...session, ...patch },
    },
  })
}

export function setPlainLink(
  id: string,
  workItemId: string | null,
  plain: { title: string; color: BlockColor; repeat: Session['repeat'] },
): void {
  const state = useStore.getState()
  const session = state.sessions[id]
  if (!session) return
  const next: Session = workItemId
    ? state.workItems[workItemId]
      ? { ...session, workItemId, title: null, color: null, repeat: 'none' }
      : session
    : {
        ...session,
        workItemId: null,
        title: trimTitle(plain.title) || 'Busy',
        color: plain.color,
        repeat: plain.repeat,
      }
  if (
    next.workItemId === session.workItemId &&
    next.title === session.title &&
    next.color === session.color &&
    next.repeat === session.repeat
  ) {
    return
  }
  useStore.setState({ sessions: { ...state.sessions, [id]: next } })
}

export function commitPlainClose(id: string, before: Session | null): void {
  const userId = uid()
  const state = useStore.getState()
  const current = state.sessions[id]
  useStore.setState({ popover: null })
  if (!current || !userId) return
  const next: Session = current.workItemId
    ? { ...current, title: null, color: null, repeat: 'none', ...meta(current) }
    : {
        ...current,
        workItemId: null,
        title: current.title?.trim() ? trimTitle(current.title) : 'Busy',
        color: current.color ?? 'slate',
        ...meta(current),
      }
  const same =
    before &&
    before.title === next.title &&
    before.color === next.color &&
    before.repeat === next.repeat &&
    before.workItemId === next.workItemId &&
    before.start === next.start &&
    before.end === next.end &&
    before.date === next.date
  const change: Change = { upserts: [sessionUpsert(next, userId)] }
  if (!same) holdWrites(change)
  useStore.setState({ sessions: { ...useStore.getState().sessions, [id]: next } })
  if (same) return
  pushUndo({
    label: `${before ? 'Edit' : 'Add'} ${sessionLabel(next)}`,
    ops: [{ col: 'sessions', id, before, after: next }],
  })
  scheduleWrite(() => enqueueWrite(change))
}

export function moveSession(id: string, date: DateStr, start: number): void {
  const userId = uid()
  const state = useStore.getState()
  const session = state.sessions[id]
  if (!session || session.start == null || session.end == null || !userId) return
  const duration = session.end - session.start
  const repeating = session.repeat !== 'none'
  const nextDate = repeating ? session.date : date
  const maxStart = Math.min(1435, 2880 - duration)
  const nextStart = clamp(snap5(start), 0, maxStart)
  const next: Session = { ...session, date: nextDate, start: nextStart, end: nextStart + duration, tz: deviceTz(), ...meta(session) }
  if (next.date === session.date && next.start === session.start && next.end === session.end) {
    useStore.setState({ selection: { kind: 'session', sessionId: id, date: nextDate } })
    return
  }
  commit(
    { upserts: [sessionUpsert(next, userId)] },
    {
      sessions: { ...state.sessions, [id]: next },
      selection: { kind: 'session', sessionId: id, date: repeating ? state.selection?.date ?? nextDate : nextDate },
    },
    { label: `Move ${sessionLabel(session)}`, ops: [{ col: 'sessions', id, before: session, after: next }] },
  )
}

export function resizeSession(id: string, start: number, end: number): void {
  const userId = uid()
  const state = useStore.getState()
  const session = state.sessions[id]
  if (!session || session.start == null || session.end == null || !userId) return
  const range = enforceRange(start, end)
  const next: Session = { ...session, start: range.start, end: range.end, tz: deviceTz(), ...meta(session) }
  if (next.start === session.start && next.end === session.end) return
  commit(
    { upserts: [sessionUpsert(next, userId)] },
    { sessions: { ...state.sessions, [id]: next } },
    { label: `Resize ${sessionLabel(session)}`, ops: [{ col: 'sessions', id, before: session, after: next }] },
  )
}

export function createLinked(input: {
  workItemId: string
  date: DateStr
  start: number | null
  end: number | null
  disarm: boolean
}): string | null {
  const userId = uid()
  const state = useStore.getState()
  const item = state.workItems[input.workItemId]
  if (!item || !userId) return null
  let start = input.start
  let end = input.end
  if (start != null && end != null) {
    const range = enforceRange(start, end)
    start = range.start
    end = range.end
  }
  const session: Session = {
    id: crypto.randomUUID(),
    date: input.date,
    start,
    end,
    workItemId: item.id,
    title: null,
    color: null,
    repeat: 'none',
    tz: deviceTz(),
    ...meta(),
  }
  commit(
    { upserts: [sessionUpsert(session, userId)] },
    {
      sessions: { ...state.sessions, [session.id]: session },
      selection: start == null ? state.selection : { kind: 'session', sessionId: session.id, date: input.date },
      armed: input.disarm ? null : state.armed,
    },
    { label: `Add ${item.title}`, ops: [{ col: 'sessions', id: session.id, before: null, after: session }] },
  )
  return session.id
}

export function placeChip(sessionId: string, date: DateStr, minute: number, span = 60): void {
  const userId = uid()
  const state = useStore.getState()
  const session = state.sessions[sessionId]
  if (!session || !userId) return
  const start = clamp(snap5(minute), 0, 1435)
  const next: Session = { ...session, date, start, end: start + span, tz: deviceTz(), ...meta(session) }
  commit(
    { upserts: [sessionUpsert(next, userId)] },
    {
      sessions: { ...state.sessions, [sessionId]: next },
      selection: { kind: 'session', sessionId, date },
      armed: null,
    },
    { label: `Move ${sessionLabel(session)}`, ops: [{ col: 'sessions', id: sessionId, before: session, after: next }] },
  )
}

export function deleteSession(id: string): void {
  const userId = uid()
  const state = useStore.getState()
  const session = state.sessions[id]
  if (!session || !userId) return
  const next = { ...state.sessions }
  delete next[id]
  const text = deleteLabel(session)
  commit(
    { deletes: [{ table: 'sessions', ids: [id] }] },
    {
      sessions: next,
      selection: state.selection?.sessionId === id ? null : state.selection,
      popover: state.popover && 'sessionId' in state.popover && state.popover.sessionId === id ? null : state.popover,
    },
    { label: text, ops: [{ col: 'sessions', id, before: session, after: null }] },
  )
  showToast(text)
}

export function deleteSelected(): void {
  const selected = useStore.getState().selection
  if (selected) deleteSession(selected.sessionId)
}

export function selectSession(sessionId: string, date: DateStr): void {
  useStore.setState({ selection: { kind: 'session', sessionId, date } })
}

export function clearSelection(): void {
  useStore.setState({ selection: null })
}

export function openBlock(sessionId: string, date: DateStr): void {
  useStore.setState({
    popover: { kind: 'block', sessionId, date, isNew: false },
    selection: { kind: 'session', sessionId, date },
  })
}

export function openOverflow(date: DateStr, ids: string[], besideId: string): void {
  useStore.setState({ popover: { kind: 'overflow', date, ids, besideId } })
}

export function closePopover(): void {
  useStore.setState({ popover: null })
}

export function disarm(): void {
  useStore.setState({ armed: null })
}

export function openMonth(date: DateStr): void {
  useStore.setState({ monthOverlayDate: date })
}

export function closeMonth(): void {
  useStore.setState({ monthOverlayDate: null })
}

export function sessionLabel(session: Session): string {
  const state = useStore.getState()
  if (session.workItemId) {
    const item = state.workItems[session.workItemId]
    const course = courseById(state.courses, item?.courseId)
    if (item) return withCourse(course?.name, item.title)
  }
  return session.title?.trim() || 'Busy'
}

function deleteLabel(session: Session): string {
  if (session.repeat === 'daily') return `Deleted ${session.title?.trim() || 'Busy'} (every day)`
  if (session.repeat === 'weekdays') return `Deleted ${session.title?.trim() || 'Busy'} (weekdays)`
  if (session.workItemId) return `Deleted ${sessionLabel(session)}`
  return `Deleted ${session.title?.trim() || 'Busy'}`
}
