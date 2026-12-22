/**
 * Pressing outside an open panel closes it. The same press must not also start a new block on the
 * calendar underneath, so panels leave a mark on the press that closed them.
 */
let closedBy = -1

export function markDismiss(e: PointerEvent): void {
  closedBy = e.timeStamp
}

export function wasDismiss(timeStamp: number): boolean {
  return timeStamp === closedBy
}
