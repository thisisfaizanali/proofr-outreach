import { useId } from 'react'
import type { CSSProperties, Ref } from 'react'

interface Props {
  parts: string[]
  date: Date
  className?: string
  style?: CSSProperties
  ref?: Ref<SVGSVGElement>
}

// A circular cancellation: double ring with text, then three wavy lines. Colour is currentColor.
// The ring text is the one all-caps string in the app, because a real postmark is set that way.
export default function PostmarkRing({ parts, date, className = '', style, ref }: Props) {
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const text = [...parts, day].filter(Boolean).join('  ')
  const ring = `ring-${useId().replace(/:/g, '')}`
  return (
    <svg ref={ref} aria-hidden="true" viewBox="0 0 150 80" className={`pointer-events-none ${className}`} style={style}>
      <g fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="40" cy="40" r="34" />
        <circle cx="40" cy="40" r="25" />
        <path d="M80 26 q10 -6 20 0 t20 0 t20 0" />
        <path d="M80 40 q10 -6 20 0 t20 0 t20 0" />
        <path d="M80 54 q10 -6 20 0 t20 0 t20 0" />
      </g>
      <path id={ring} d="M40 40 m-29.5 0 a29.5 29.5 0 1 1 59 0 a29.5 29.5 0 1 1 -59 0" fill="none" />
      <text fontFamily="Familjen Grotesk, sans-serif" fontSize="7.2" fontWeight="600" fill="currentColor">
        <textPath href={`#${ring}`} startOffset="1%" textLength="176" lengthAdjust="spacing">
          {text.toUpperCase()}
        </textPath>
      </text>
    </svg>
  )
}
