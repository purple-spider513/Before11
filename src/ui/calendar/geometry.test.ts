import { describe, expect, it } from 'vitest'
import { moveStart, segmentTop } from './geometry.ts'

describe('moveStart', () => {
  it('keeps the grab offset so the block stays under the pointer', () => {
    // picked up 30 min below the top, pointer now at 9:50 PM -> starts 9:20 PM
    expect(moveStart(21 * 60 + 50, 30, 120, 5)).toBe(21 * 60 + 20)
  })
  it('works the same in any column (next or previous day)', () => {
    // a 5:00 PM block grabbed 10 min in, dropped with the pointer at 5:10 PM on another day
    expect(moveStart(17 * 60 + 10, 10, 90, 15)).toBe(17 * 60)
  })
  it('snaps to 15 minutes', () => {
    expect(moveStart(607, 0, 60, 15)).toBe(600)
    expect(moveStart(608, 0, 60, 15)).toBe(615)
    expect(moveStart(1439, 0, 60, 15)).toBe(1425)
  })
  it('keeps an odd start time until it is really moved', () => {
    // a 5:05 PM block dragged sideways, with a little wobble
    expect(moveStart(1025 + 6, 0, 60, 15, 1025)).toBe(1025)
    expect(moveStart(1025 + 8, 0, 60, 15, 1025)).toBe(1035)
    expect(moveStart(1025 - 8, 0, 60, 15, 1025)).toBe(1020)
    expect(moveStart(1435, 0, 60, 15, 1435)).toBe(1435)
  })
  it('snaps to 5 minutes', () => {
    expect(moveStart(603, 0, 60, 5)).toBe(605)
    expect(moveStart(602, 0, 60, 5)).toBe(600)
  })
  it('clamps to the day', () => {
    expect(moveStart(5, 30, 60, 5)).toBe(0)
    expect(moveStart(1439, 0, 60, 5)).toBe(1435)
    // a 20-hour block can't start later than 4 AM + 24h - 20h
    expect(moveStart(1300, 0, 1200, 5)).toBe(1300)
  })
})

describe('segmentTop', () => {
  it('is the start for a normal block', () => {
    expect(segmentTop(1380, false)).toBe(1380)
  })
  it('is a day earlier for the part after midnight', () => {
    expect(segmentTop(1380, true)).toBe(-60)
  })
})
