import type { CSSProperties } from 'react'
import type { DateStr } from '../../model/types.ts'
import { openBlock, openWorkItem } from '../../store/actions.ts'
import { pressChip } from '../drag/controller.ts'
import { useDrag } from '../drag/dragStore.ts'
import { hideTooltip, showIfCut } from '../parts/Tooltip.tsx'
import type { MonthChip } from './marks.ts'
import styles from './Chip.module.css'

/** One line for a day: a test, work with no time yet, or (in the month) a timed block. */
export function Chip({ mark, date }: { mark: MonthChip; date: DateStr }) {
  const hidden = useDrag((s) => mark.kind === 'chip' && s.hiddenId === mark.sessionId)
  const style = { '--c': mark.fill } as CSSProperties
  const hover = {
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => showIfCut(e.currentTarget, mark.tip),
    onPointerLeave: hideTooltip,
  }
  if (mark.kind === 'timed') {
    return (
      <div className={`${styles.chip} ${styles.timed}`} style={style} {...hover}>
        {mark.label}
      </div>
    )
  }
  if (mark.kind === 'exam') {
    return (
      <button
        type="button"
        className={`${styles.chip} ${styles.exam}`}
        style={style}
        onClick={(e) => {
          e.stopPropagation()
          if (mark.workItemId) openWorkItem(mark.workItemId)
        }}
        {...hover}
      >
        {mark.label}
      </button>
    )
  }
  return (
    <button
      type="button"
      className={hidden ? `${styles.chip} ${styles.loose} ${styles.hidden}` : `${styles.chip} ${styles.loose}`}
      style={style}
      data-chip={mark.sessionId ?? undefined}
      onPointerDown={(e) => {
        e.stopPropagation()
        if (mark.sessionId) pressChip(e, mark.sessionId, date)
      }}
      onClick={(e) => {
        e.stopPropagation()
        // A pointer press is handled above, as it may become a drag. This is Enter or Space.
        if (e.detail === 0 && mark.sessionId) openBlock(mark.sessionId, date)
      }}
      {...hover}
    >
      {mark.label}
    </button>
  )
}
