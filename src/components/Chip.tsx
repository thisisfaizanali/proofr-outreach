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
      className={`rounded-full border px-3 py-1 text-[0.875rem] ${
        active ? 'border-aero bg-aero font-medium text-sheet-ink' : 'border-line-strong text-fg hover:border-muted'
      }`}
    >
      {label}
    </button>
  )
}
