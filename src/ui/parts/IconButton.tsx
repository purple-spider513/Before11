import type { ComponentProps } from 'react'
import { Icon, type IconName } from './Icon.tsx'
import { hideTooltip, showTooltip } from './Tooltip.tsx'

/** A square icon button. Its label is read out, and shown on hover with its shortcut key. */
export function IconButton({
  icon,
  label,
  shortcut,
  className = '',
  ...rest
}: { icon: IconName; label: string; shortcut?: string } & Omit<ComponentProps<'button'>, 'aria-label'>) {
  const tip = shortcut ? `${label}  (${shortcut})` : label
  return (
    <button
      type="button"
      {...rest}
      className={`icon-btn ${className}`}
      aria-label={label}
      onPointerEnter={(e) => showTooltip(e.currentTarget, tip)}
      onPointerLeave={hideTooltip}
    >
      <Icon name={icon} />
    </button>
  )
}
