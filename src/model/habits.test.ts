import { describe, expect, it } from 'vitest'
import { EVERY_DAY, beforeHabit, bestStreak, historyWeeks, isHabitDay, recentDays, streak } from './habits.ts'

// 2026-10-15 is a Thursday.
const today = '2026-10-15'
const WEEKDAYS = 0b0111110

describe('habits', () => {
  it('reads weekdays from the bits, Sunday first', () => {
    expect(isHabitDay({ days: 1 }, '2026-10-18')).toBe(true)
    expect(isHabitDay({ days: 1 }, '2026-10-19')).toBe(false)
    expect(isHabitDay({ days: WEEKDAYS }, '2026-10-17')).toBe(false)
  })

  it('ends the recent days on today and the history on its week', () => {
    expect(recentDays(today)).toHaveLength(7)
    expect(recentDays(today)[6]).toBe(today)
    const days = historyWeeks(today, 2)
    expect([days[0], days[13]]).toEqual(['2026-10-04', '2026-10-17'])
  })

  it('counts back from today, or from yesterday until today is done', () => {
    const done = ['2026-10-13', '2026-10-14']
    expect(streak({ days: EVERY_DAY, done }, today)).toBe(2)
    expect(streak({ days: EVERY_DAY, done: [...done, today] }, today)).toBe(3)
    expect(streak({ days: EVERY_DAY, done: ['2026-10-13'] }, today)).toBe(0)
    expect(streak({ days: EVERY_DAY, done: [] }, today)).toBe(0)
  })

  it('does not break over days off, and counts extra days', () => {
    const friday = '2026-10-09'
    const week = ['2026-10-12', '2026-10-13', '2026-10-14']
    expect(streak({ days: WEEKDAYS, done: [friday, ...week] }, today)).toBe(4)
    expect(streak({ days: WEEKDAYS, done: [friday, '2026-10-10', ...week] }, today)).toBe(5)
  })

  it('finds the best streak in any order, and lets a long gap end one', () => {
    const done = ['2026-10-14', '2026-10-01', '2026-10-02', '2026-10-05', '2026-08-01']
    expect(bestStreak({ days: WEEKDAYS, done })).toBe(3)
    expect(bestStreak({ days: EVERY_DAY, done })).toBe(2)
    expect(bestStreak({ days: EVERY_DAY, done: [] })).toBe(0)
    // Once a week: the same weekday two weeks apart skipped one.
    expect(bestStreak({ days: 0b0010000, done: ['2026-10-01', '2026-10-08'] })).toBe(2)
    expect(bestStreak({ days: 0b0010000, done: ['2026-10-01', '2026-10-15'] })).toBe(1)
  })

  it('does not call a day before the habit existed missed', () => {
    const createdAt = new Date(2026, 9, 12, 9).getTime()
    expect(beforeHabit({ createdAt, done: [] }, '2026-10-11')).toBe(true)
    expect(beforeHabit({ createdAt, done: [] }, '2026-10-12')).toBe(false)
    expect(beforeHabit({ createdAt, done: ['2026-10-10'] }, '2026-10-11')).toBe(false)
  })
})
