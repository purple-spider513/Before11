/**
 * Dev-only demo data, opened with `?demo` on the dev server. Nothing here reaches Supabase,
 * and production builds never include it.
 */
import { EVERY_DAY } from '../model/habits.ts'
import { addDays, todayStr } from '../model/dates.ts'
import type { Course, Habit, Session, WorkItem } from '../model/types.ts'
import { deviceTz } from '../store/device.ts'
import { useStore } from '../store/store.ts'

export const DEMO_USER = { id: '00000000-0000-4000-8000-00000000d3e0', email: 'demo@before11.local' }

export function isDemo(): boolean {
  return (import.meta.env.DEV || import.meta.env.VITE_DEMO === '1') && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo')
}

export function seedDemo(): void {
  const today = todayStr()
  const meta = { createdAt: Date.now(), updatedAt: Date.now(), updatedBy: 'demo' }
  const course = (id: string, name: string, color: Course['color']): Course => ({ id, name, color, ...meta })
  const courses = [
    course('c-calc', 'AP Calc BC', 'violet'),
    course('c-phys', 'AP Physics C', 'blue'),
    course('c-eng', 'English 11', 'gold'),
    course('c-cs', 'CS Club', 'teal'),
  ]
  const item = (
    id: string,
    kind: WorkItem['kind'],
    title: string,
    courseId: string | null,
    dayOffset: number | null,
    estimate: number | null,
    extra: Partial<WorkItem> = {},
  ): WorkItem => ({
    id,
    kind,
    title,
    courseId,
    date: dayOffset == null ? null : addDays(today, dayOffset),
    completedAt: null,
    estimateMinutes: estimate,
    importance: null,
    ...meta,
    ...extra,
  })
  const workItems = [
    item('w1', 'homework', 'Series convergence problem set', 'c-calc', 0, 45),
    item('w2', 'homework', 'Lab writeup: rotational inertia', 'c-phys', 1, 90, { importance: 'high' }),
    item('w3', 'exam', 'Unit 6 test', 'c-calc', 3, null),
    item('w4', 'homework', 'Gatsby ch. 4–5 annotations', 'c-eng', 1, 40),
    item('w5', 'task', 'USACO Silver: 3 graph problems', null, null, 120, { importance: 'high' }),
    item('w6', 'task', 'Email counselor about rec letter', null, 2, 10),
    item('w7', 'homework', 'Read Halliday 10.1–10.4', 'c-phys', -1, 30),
    item('w8', 'homework', 'Vocab quiz prep', 'c-eng', -2, 20, { completedAt: addDays(today, -2) }),
  ]
  const session = (
    id: string,
    dayOffset: number,
    start: number,
    end: number,
    extra: Partial<Session> = {},
  ): Session => ({
    id,
    date: addDays(today, dayOffset),
    start,
    end,
    workItemId: null,
    title: null,
    color: null,
    repeat: 'none',
    tz: deviceTz(),
    ...meta,
    ...extra,
  })
  const sessions = [
    session('s-school', -6, 8 * 60, 15 * 60 + 30, { title: 'School', color: 'slate', repeat: 'weekdays' }),
    session('s1', 0, 16 * 60, 16 * 60 + 45, { workItemId: 'w1' }),
    session('s2', 0, 19 * 60, 21 * 60, { workItemId: 'w5' }),
    session('s3', 1, 17 * 60, 18 * 60 + 30, { workItemId: 'w2' }),
    session('s4', 1, 21 * 60, 21 * 60 + 40, { workItemId: 'w4' }),
    session('s5', 0, 18 * 60, 18 * 60 + 30, { title: 'Dinner', color: 'slate' }),
    session('s6', 2, 16 * 60 + 30, 18 * 60, { title: 'Robotics', color: 'orange' }),
  ]
  const habit = (id: string, name: string, color: Habit['color'], days: number, missed: number[], since: number): Habit => ({
    id,
    name,
    color,
    days,
    done: Array.from({ length: since }, (_, i) => since - i)
      .filter((ago) => !missed.includes(ago))
      .map((ago) => addDays(today, -ago)),
    ...meta,
    createdAt: Date.now() - since * 86_400_000 + Number(id.slice(1)),
  })
  const habits = [
    habit('h1', 'Olympiad problem', 'violet', EVERY_DAY, [13, 14, 21, 30, 31, 32, 40], 46),
    habit('h2', 'In bed by 11', 'teal', EVERY_DAY, [1, 4, 5, 9, 12, 18, 19, 25], 32),
    habit('h3', 'Read 20 pages', 'orange', EVERY_DAY, [3, 10, 11], 20),
  ]
  const byId = <T extends { id: string }>(rows: T[]) => Object.fromEntries(rows.map((row) => [row.id, row]))
  useStore.setState({
    courses: byId(courses),
    workItems: byId(workItems),
    sessions: byId(sessions),
    habits: byId(habits),
    profile: { tz: deviceTz(), createdAt: Date.now() },
    loaded: { courses: true, workItems: true, sessions: true },
    user: DEMO_USER,
  })
}
