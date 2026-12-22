import { describe, expect, it } from 'vitest'
import { entryId, shownEntry, slotStart, slotToRemind, type EntrySource, type TimeEntry } from './timeLog.ts'

function entry(start: number, source: EntrySource, text: string): TimeEntry {
  const date = '2026-03-02'
  return { id: entryId(date, start, source), date, start, text, source, createdAt: 1, updatedAt: 1, updatedBy: 'a' }
}

function byId(...list: TimeEntry[]): Record<string, TimeEntry> {
  return Object.fromEntries(list.map((item) => [item.id, item]))
}

describe('time log', () => {
  it('rounds a minute down to its slot', () => {
    expect(slotStart(0)).toBe(0)
    expect(slotStart(629)).toBe(600)
    expect(slotStart(630)).toBe(630)
  })

  it('shows typed text over tracked text', () => {
    const tracked = entry(600, 'tracked', 'Firefox')
    const typed = entry(600, 'typed', 'physics')
    expect(shownEntry(byId(tracked), '2026-03-02', 600)?.text).toBe('Firefox')
    expect(shownEntry(byId(tracked, typed), '2026-03-02', 600)?.text).toBe('physics')
  })

  it('reminds just after an empty slot ends', () => {
    expect(slotToRemind({}, '2026-03-02', 630)).toBe(600)
    expect(slotToRemind({}, '2026-03-02', 636)).toBeNull()
    expect(slotToRemind(byId(entry(600, 'typed', 'x')), '2026-03-02', 630)).toBeNull()
  })

  it('stays quiet overnight', () => {
    expect(slotToRemind({}, '2026-03-02', 7 * 60)).toBeNull()
    expect(slotToRemind({}, '2026-03-02', 7 * 60 + 30)).toBe(7 * 60)
    expect(slotToRemind({}, '2026-03-02', 23 * 60)).toBe(22 * 60 + 30)
    expect(slotToRemind({}, '2026-03-02', 23 * 60 + 30)).toBeNull()
  })
})
