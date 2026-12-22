import type { Swatch } from '../../model/palette.ts'
import type { BlockColor } from '../../model/types.ts'
import styles from './Swatches.module.css'

export function Swatches<T extends BlockColor>({
  options,
  value,
  onChange,
}: {
  options: readonly Swatch[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className={styles.row} role="group" aria-label="Color">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          className={styles.swatch}
          aria-label={option.name}
          aria-pressed={option.key === value}
          style={{ '--c': option.fill } as React.CSSProperties}
          onClick={() => onChange(option.key as T)}
        />
      ))}
    </div>
  )
}
