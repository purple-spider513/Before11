import styles from './Segmented.module.css'

/** Equal-width choices with a thumb that slides to the picked one. */
export function Segmented<T extends string | null>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { id: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  const index = options.findIndex((option) => option.id === value)
  return (
    <div
      className={styles.seg}
      role="group"
      aria-label={label}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {index >= 0 ? (
        <span
          className={styles.thumb}
          aria-hidden="true"
          style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
        />
      ) : null}
      {options.map((option) => (
        <button key={option.label} type="button" aria-pressed={option.id === value} onClick={() => onChange(option.id)}>
          {option.label}
        </button>
      ))}
    </div>
  )
}
