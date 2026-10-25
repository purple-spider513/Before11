import { describe, expect, it } from 'vitest'
import { DEADLINE_MINUTE, formatLeft, untilDeadline } from './deadline.ts'

describe('deadline countdown', () => {
  it('counts down to 11 PM during the day', () => {
    expect(untilDeadline(18 * 60 + 40)).toBe(4 * 60 + 20)
    expect(untilDeadline(DEADLINE_MINUTE - 1)).toBe(1)
    expect(untilDeadline(5 * 60)).toBe(18 * 60)
  })

  it('is past 11 from 11 PM until 5 AM', () => {
    expect(untilDeadline(DEADLINE_MINUTE)).toBeNull()
    expect(untilDeadline(23 * 60 + 59)).toBeNull()
    expect(untilDeadline(0)).toBeNull()
    expect(untilDeadline(4 * 60 + 59)).toBeNull()
  })

  it('formats hours and minutes compactly', () => {
    expect(formatLeft(260)).toBe('4h 20m')
    expect(formatLeft(120)).toBe('2h')
    expect(formatLeft(45)).toBe('45m')
    expect(formatLeft(0)).toBe('0m')
  })
})
