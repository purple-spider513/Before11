import { useState } from 'react'
import type { DateStr, View } from '../../model/types.ts'
import type { Direction } from './Pager.tsx'

/** Which way the visible range last moved. */
export function useDirection(view: View, anchor: DateStr): Direction {
  const [last, setLast] = useState<{ view: View; anchor: DateStr; dir: Direction }>({ view, anchor, dir: 0 })
  if (last.view === view && last.anchor === anchor) return last.dir
  const dir: Direction = last.view !== view ? 0 : anchor > last.anchor ? 1 : -1
  setLast({ view, anchor, dir })
  return dir
}
