import { useState } from 'react'

interface Props {
  left: string
  rightLabel: string
  founder: string
  facts: string[]
  animate?: boolean
  delay?: number
  duration?: number
}

const W = 420
const NODE_R = 17
const PILL_H = 22
const STEP = 30
const MAX_FACTS = 4
const MAX_CHARS = 24

const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

const clip = (s: string) => (s.length > MAX_CHARS ? `${s.slice(0, MAX_CHARS - 1)}…` : s)

// ponytail: pill width is estimated from character count, not measured. Swap for getBBox if labels get exotic.
const pillWidth = (s: string) => Math.round(s.length * 6.4 + 24)

// Thin red lines on aerogramme paper, from "You" to a founder, each running through one shared fact.
export default function Threads({ left, rightLabel, founder, facts, animate = false, delay = 0, duration = 900 }: Props) {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const drawIn = animate && !reduced
  const shown = facts.slice(0, MAX_FACTS).map(clip)
  const n = shown.length
  const H = Math.max(n * STEP, 72) + 4
  const cy = H / 2
  const x0 = NODE_R * 2
  const x1 = W - NODE_R * 2
  const mid = W / 2
  const rowY = (i: number) => cy + (i - (n - 1) / 2) * STEP
  const bend = (a: number, ay: number, b: number, by: number) =>
    `C ${a + (b - a) / 2} ${ay}, ${a + (b - a) / 2} ${by}, ${b} ${by}`

  const label = `Shared with ${rightLabel}: ${n ? facts.slice(0, MAX_FACTS).join(', ') : 'nothing in common yet'}`

  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible font-sans">
      {n === 0 ? (
        <>
          <line x1={x0} y1={cy} x2={x1} y2={cy} className="stroke-sheet-muted" strokeWidth="1.4" strokeDasharray="4 5" />
          <rect x={mid - 70} y={cy - PILL_H / 2} width="140" height={PILL_H} rx={PILL_H / 2} className="fill-aero stroke-sheet-ink/25" />
          <text x={mid} y={cy + 4} textAnchor="middle" fontSize="11.5" className="fill-sheet-muted">
            Nothing in common yet
          </text>
        </>
      ) : (
        shown.map((f, i) => {
          const y = rowY(i)
          const w = pillWidth(f)
          const a = mid - w / 2
          const b = mid + w / 2
          return (
            <path
              key={f + i}
              d={`M ${x0} ${cy} ${bend(x0, cy, a, y)} L ${b} ${y} ${bend(b, y, x1, cy)}`}
              pathLength={1}
              fill="none"
              strokeWidth="1.4"
              strokeLinecap="round"
              className="stroke-post-deep"
              style={
                drawIn
                  ? {
                      strokeDasharray: 1,
                      strokeDashoffset: 1,
                      animation: `thread-draw ${duration}ms cubic-bezier(0.4, 0, 0.2, 1) ${delay + i * 120}ms forwards`,
                    }
                  : undefined
              }
            />
          )
        })
      )}

      {shown.map((f, i) => {
        const w = pillWidth(f)
        const y = rowY(i)
        return (
          <g key={f + i}>
            <rect x={mid - w / 2} y={y - PILL_H / 2} width={w} height={PILL_H} rx={PILL_H / 2} className="fill-aero stroke-sheet-ink/25" />
            <text x={mid} y={y + 4} textAnchor="middle" fontSize="11.5" fontWeight="500" className="fill-sheet-ink">
              {f}
            </text>
          </g>
        )
      })}

      <circle cx={NODE_R} cy={cy} r={NODE_R} className="fill-sheet-ink" />
      <text x={NODE_R} y={cy + 4} textAnchor="middle" fontSize="11" fontWeight="600" className="fill-aero">
        {left}
      </text>

      <circle cx={W - NODE_R} cy={cy} r={NODE_R} className="fill-stamp-face stroke-sheet-ink/20" />
      <text x={W - NODE_R} y={cy + 4.5} textAnchor="middle" fontSize="13" fontFamily="Newsreader, serif" className="fill-sheet-ink">
        {initials(founder)}
      </text>
    </svg>
  )
}
