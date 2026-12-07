import Logo from './Logo'

const SIZE = {
  sm: 'h-16 w-14 p-1.5 text-[0.8125rem] [--s:8px]',
  md: 'h-[84px] w-[72px] p-[7px] text-[0.9375rem] [--s:9px]',
  lg: 'h-[108px] w-[92px] p-[7px] text-lg [--s:9px]',
}

const PAPER = {
  background:
    'radial-gradient(circle at center, var(--hole, var(--color-aero)) 2.6px, transparent 3px) calc(var(--s) / -2) calc(var(--s) / -2) / var(--s) var(--s), var(--color-stamp-face)',
  filter: 'drop-shadow(0 1px 1px rgb(0 0 0 / 0.18))',
}

// A perforated postage stamp around a startup logo. The holes take --hole from the
// surface behind the stamp, so set --hole on that surface (defaults to aero paper).
export default function Stamp({ src, name, size = 'md' }: { src: string | null; name: string; size?: keyof typeof SIZE }) {
  return (
    <span aria-hidden="true" style={PAPER} className={`inline-grid shrink-0 place-items-center ${SIZE[size]}`}>
      <span className="grid size-full place-items-center bg-stamp-face outline outline-1 -outline-offset-[3px] outline-sheet-ink/12">
        <Logo src={src} name={name} />
      </span>
    </span>
  )
}
