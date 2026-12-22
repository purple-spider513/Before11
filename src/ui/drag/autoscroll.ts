const EDGE = 48
const FASTEST = 1100

/**
 * Scroll speed in px per second when the pointer nears the top or bottom of the grid.
 * `beyond` keeps scrolling at full speed when the pointer is past the edge.
 */
export function edgeSpeed(clientY: number, top: number, bottom: number, beyond: boolean): number {
  if (!beyond && (clientY < top || clientY > bottom)) return 0
  const near = (distance: number) => FASTEST * Math.min(1, Math.max(0, (EDGE - distance) / EDGE)) ** 1.5
  return near(bottom - clientY) - near(clientY - top)
}
