export const PX_PER_MIN = 64 / 60

export function minuteToPx(minute: number): number {
  return Math.round(minute * PX_PER_MIN)
}

export function blockHeight(top: number, bottom: number): number {
  return Math.max(1, minuteToPx(bottom) - minuteToPx(top) - 1)
}

/** Left and width as CSS lengths, so a column can change width without laying its blocks out again. */
export function blockBox(col: 0 | 1, cols: 1 | 2): { left: string; width: string } {
  // The day column sets `--edge`, the room for the line at its left, and `--lane`, for the log's words at its right.
  const plan = '(100% - var(--lane, 0%) - var(--edge, 2px) - 4px)'
  if (cols === 1) return { left: 'var(--edge, 2px)', width: `calc${plan}` }
  return {
    left: col === 0 ? 'var(--edge, 2px)' : `calc(var(--edge, 2px) + ${plan} / 2 + 1.5px)`,
    width: `calc(${plan} / 2 - 1.5px)`,
  }
}

/** The same width in pixels, for deciding which label lines fit. */
export function blockWidth(colW: number, cols: 1 | 2): number {
  return Math.max(0, cols === 1 ? colW - 6 : colW / 2 - 5)
}

export function minuteFromPointer(clientY: number, scrollerTop: number, scrollTop: number): number {
  return (clientY - scrollerTop + scrollTop) / PX_PER_MIN
}

export function dayIndexFromPointer(clientX: number, columnsLeft: number, colW: number, count: number): number {
  if (colW <= 0 || count <= 0) return 0
  return Math.min(count - 1, Math.max(0, Math.floor((clientX - columnsLeft) / colW)))
}

/**
 * Where a moved block starts, in minutes after midnight of the column under the pointer.
 * `grab` is how far below the block's top the pointer picked it up, so the block keeps
 * its place under the pointer. Snaps to `step` minutes and keeps the block on that day.
 */
export function moveStart(pointerMinute: number, grab: number, span: number, step: number, home?: number): number {
  const maxStart = Math.min(1440 - step, 2880 - span)
  return snapNear(pointerMinute - grab, step, home, 0, Math.max(maxStart, Math.min(home ?? 0, 2880 - span)))
}

/**
 * Rounds to `step` minutes, within limits. `home` is the time the edge had when it was picked up.
 * It counts as a stop too, so moving a 5:05 block to another day doesn't shift it to 5:00.
 */
export function snapNear(minute: number, step: number, home: number | undefined, min: number, max: number): number {
  const to = home !== undefined && Math.abs(minute - home) < step / 2 ? home : Math.round(minute / step) * step
  return Math.min(max, Math.max(min, to))
}

/** The block's top in the pressed column: a continuation (the part after midnight) starts a day earlier. */
export function segmentTop(start: number, continuation: boolean): number {
  return continuation ? start - 1440 : start
}
