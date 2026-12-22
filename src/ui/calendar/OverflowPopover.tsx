import type { CSSProperties } from 'react'
import { formatRange } from '../../model/minutes.ts'
import { swatch } from '../../model/palette.ts'
import { courseById } from '../../model/types.ts'
import { closePopover, openBlock, sessionLabel } from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { Popover } from '../parts/Popover.tsx'
import { blockElement, layoutBox } from './hosts.ts'
import styles from './BlockPopover.module.css'

/** The blocks that did not fit side by side. */
export function OverflowPopover({ date, ids, besideId }: { date: string; ids: string[]; besideId: string }) {
  const sessions = useStore((s) => s.sessions)
  const workItems = useStore((s) => s.workItems)
  const courses = useStore((s) => s.courses)
  return (
    <Popover
      label="More at this time"
      width={272}
      anchor={() => layoutBox(blockElement(besideId, date))}
      onDismiss={closePopover}
    >
      <ul className={styles.more}>
        {ids.map((id) => {
          const session = sessions[id]
          if (!session) return null
          const item = session.workItemId ? workItems[session.workItemId] : undefined
          const color = courseById(courses, item?.courseId)?.color ?? session.color ?? 'slate'
          return (
            <li key={id}>
              <button type="button" className={styles.choice} onClick={() => openBlock(id, date)}>
                <i className="dot" style={{ '--c': swatch(color).fill } as CSSProperties} />
                <span className={styles.choiceTitle}>{sessionLabel(session)}</span>
                <span className={`${styles.choiceTime} nums`}>{formatRange(session.start ?? 0, session.end ?? 0)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </Popover>
  )
}
