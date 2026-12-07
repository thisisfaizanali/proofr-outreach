import { useId, useState } from 'react'

interface Props {
  label: string
  values: string[]
  onChange: (values: string[]) => void
  suggestions: string[]
}

export default function ChipInput({ label, values, onChange, suggestions }: Props) {
  const id = useId()
  const [draft, setDraft] = useState('')

  const add = (raw: string) => {
    const v = raw.trim()
    if (v && !values.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...values, v])
    setDraft('')
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[0.875rem] font-medium">
        {label}
      </label>
      <div className="mb-2 flex flex-wrap gap-2 empty:hidden">
        {values.map((v) => (
          <span
            key={v}
            className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-raised-2 py-[3px] pl-3 pr-1 text-[0.875rem]"
          >
            {v}
            <button
              type="button"
              aria-label={`Remove ${v}`}
              onClick={() => onChange(values.filter((x) => x !== v))}
              className="flex size-5 items-center justify-center rounded-full text-muted hover:bg-fg/10 hover:text-fg"
            >
              <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="m2.5 2.5 7 7m0-7-7 7" />
              </svg>
            </button>
          </span>
        ))}
      </div>
      <input
        id={id}
        list={`${id}-list`}
        value={draft}
        placeholder="Type and press Enter or comma"
        onChange={(e) => {
          const v = e.target.value
          if (v.endsWith(',')) add(v.slice(0, -1))
          else setDraft(v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            add(draft)
          }
        }}
        className="field"
      />
      <datalist id={`${id}-list`}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  )
}
