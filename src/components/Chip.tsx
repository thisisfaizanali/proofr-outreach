interface Props {
  label: string
  active: boolean
  onToggle: () => void
}

export default function Chip({ label, active, onToggle }: Props) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      className={`rounded-chip border px-3 py-1 text-[0.875rem] font-medium ${
        active ? 'border-ink bg-ink text-sheet' : 'border-rule bg-sheet text-ink hover:border-ink'
      }`}
    >
      {label}
    </button>
  )
}
