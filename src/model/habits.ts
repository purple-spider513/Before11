import { addDays, diffDays, todayStr, weekdayIndex } from './dates.ts'
import type { DateStr, Habit } from './types.ts'

/** One bit per weekday, Sunday first. */
export const EVERY_DAY = 0b1111111

export function isHabitDay(habit: Pick<Habit, 'days'>, date: DateStr): boolean {
  return (habit.days & (1 << weekdayIndex(date))) !== 0
}

/**
 * How many times in a row it was done, up to today. Today doesn't end a streak until it is over,
 * and neither does a day the habit isn't meant for. Doing it on such a day still counts.
 */
export function streak(habit: Pick<Habit, 'days' | 'done'>, today: DateStr): number {
  const done = new Set(habit.done)
  let count = done.has(today) ? 1 : 0
  let left = habit.done.filter((date) => date < today).length
  for (let date = addDays(today, -1); left > 0; date = addDays(date, -1)) {
    if (done.has(date)) {
      count++
      left--
    } else if (isHabitDay(habit, date)) break
  }
  return count
}

/** The longest streak there has been, judged by the days the habit is meant for now. */
export function bestStreak(habit: Pick<Habit, 'days' | 'done'>): number {
  let best = 0
  let run = 0
  let last: DateStr | null = null
  for (const date of [...habit.done].sort()) {
    run = last && !missedBetween(habit, last, date) ? run + 1 : 1
    best = Math.max(best, run)
    last = date
  }
  return best
}

function missedBetween(habit: Pick<Habit, 'days'>, from: DateStr, to: DateStr): boolean {
  const gap = diffDays(from, to) - 1
  // A gap of a week or more always holds a day the habit is meant for.
  for (let i = 1; i <= Math.min(gap, 7); i++) if (isHabitDay(habit, addDays(from, i))) return true
  return false
}

/** A day before the habit was added, which was not missed. A day checked off later still counts as part of it. */
export function beforeHabit(habit: Pick<Habit, 'createdAt' | 'done'>, date: DateStr): boolean {
  return date < todayStr(new Date(habit.createdAt)) && !habit.done.some((day) => day <= date)
}

/**
 * How a whole day went: `full` when everything meant for it was done, `part` when only some was,
 * `missed` when nothing was, and `free` when nothing was meant for it.
 */
export type DayState = 'full' | 'part' | 'missed' | 'free'

export function dayState(habits: readonly Habit[], date: DateStr): { state: DayState; done: number; due: number } {
  let due = 0
  let met = 0
  let done = 0
  for (const habit of habits) {
    const checked = habit.done.includes(date)
    if (checked) done++
    if (!isHabitDay(habit, date) || beforeHabit(habit, date)) continue
    due++
    if (checked) met++
  }
  const state: DayState = met === due ? (done ? 'full' : 'free') : done ? 'part' : 'missed'
  return { state, done, due }
}

export interface Run {
  /** Full days in a row up to today. Today doesn't end it until it is over, and free days don't either. */
  current: number
  best: number
  /** The full days, and the free days lying between two of them, so a run draws unbroken. */
  chain: Set<DateStr>
}

export function runs(habits: readonly Habit[], today: DateStr): Run {
  const first = habits.flatMap((habit) => habit.done.slice(0, 1)).sort()[0]
  const chain = new Set<DateStr>()
  let current = 0
  let best = 0
  let free: DateStr[] = []
  for (let date = first ?? today; date <= today; date = addDays(date, 1)) {
    const { state } = dayState(habits, date)
    if (state === 'full') {
      if (current) for (const day of free) chain.add(day)
      chain.add(date)
      free = []
      current++
      best = Math.max(best, current)
    } else if (state === 'free') free.push(date)
    else if (date !== today) {
      current = 0
      free = []
    }
  }
  return { current, best, chain }
}
