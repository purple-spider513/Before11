import { addDays, diffDays, startOfWeek, todayStr, weekdayIndex } from './dates.ts'
import type { DateStr, Habit } from './types.ts'

/** One bit per weekday, Sunday first. */
export const EVERY_DAY = 0b1111111

export function isHabitDay(habit: Pick<Habit, 'days'>, date: DateStr): boolean {
  return (habit.days & (1 << weekdayIndex(date))) !== 0
}

/** The seven days ending today, so today is always in the same place. */
export function recentDays(today: DateStr): DateStr[] {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
}

/** Whole weeks, Sunday first, ending with the week that holds today. */
export function historyWeeks(today: DateStr, weeks: number): DateStr[] {
  const first = addDays(startOfWeek(today), (1 - weeks) * 7)
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i))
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
