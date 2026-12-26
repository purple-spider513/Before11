import { addDays, addMonths, diffDays, todayStr, weekdayIndex } from './dates.ts'
import type { DateStr, Habit } from './types.ts'

/** One bit per weekday, Sunday first. */
export const EVERY_DAY = 0b1111111

export function isHabitDay(habit: Pick<Habit, 'days'>, date: DateStr): boolean {
  return (habit.days & (1 << weekdayIndex(date))) !== 0
}

/** Every day of the month that starts on `first`. */
export function monthDays(first: DateStr): DateStr[] {
  const count = diffDays(first, addMonths(first, 1))
  return Array.from({ length: count }, (_, i) => addDays(first, i))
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

export type Mark = 'done' | 'bridge' | null

/**
 * How a day draws in a habit's chain. A day off between two checked days is a `bridge`,
 * so the chain carries across it.
 */
export function mark(habit: Pick<Habit, 'days' | 'done'>, date: DateStr): Mark {
  if (habit.done.includes(date)) return 'done'
  if (isHabitDay(habit, date)) return null
  return reaches(habit, date, -1) && reaches(habit, date, 1) ? 'bridge' : null
}

/** Whether a checked day comes before any missed one, looking back or ahead. */
function reaches(habit: Pick<Habit, 'days' | 'done'>, from: DateStr, step: -1 | 1): boolean {
  for (let i = 1; i <= 7; i++) {
    const date = addDays(from, i * step)
    if (habit.done.includes(date)) return true
    if (isHabitDay(habit, date)) return false
  }
  return false
}

/** A day before the habit was added, which was not missed. A day checked off later still counts as part of it. */
export function beforeHabit(habit: Pick<Habit, 'createdAt' | 'done'>, date: DateStr): boolean {
  return date < todayStr(new Date(habit.createdAt)) && !habit.done.some((day) => day <= date)
}
