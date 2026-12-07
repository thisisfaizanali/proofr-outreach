import { useId, useState } from 'react'

interface Props {
  left: string
  rightLabel: string
  rightLogo?: string | null
  facts: string[]
  animate?: boolean
}

const W = 420
const NODE_R = 18
const PILL_H = 28
const STEP = 36
const CAPTION = 24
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
const pillWidth = (s: string) => Math.round(s.length * 6.9 + 26)

// Thin red lines from "You" to a founder, each running through one shared fact.
export default function Threads({ left, rightLabel, rightLogo, facts, animate = false }: Props) {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const clipId = `logo-${useId().replace(/:/g, '')}`
  const drawIn = animate && !reduced
  const shown = facts.slice(0, MAX_FACTS).map(clip)
  const n = shown.length
  const body = Math.max(n * STEP, 72)
  const H = body + CAPTION
  const cy = body / 2
  const x0 = NODE_R + 2
  const x1 = W - NODE_R - 2
  const mid = W / 2
  const rowY = (i: number) => cy + (i - (n - 1) / 2) * STEP
  const bend = (a: number, ay: number, b: number, by: number) =>
    `C ${a + (b - a) / 2} ${ay}, ${a + (b - a) / 2} ${by}, ${b} ${by}`

  const label = `Shared with ${rightLabel}: ${n ? facts.slice(0, MAX_FACTS).join(', ') : 'nothing in common yet'}`

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full overflow-visible font-sans"
    >
      {n === 0 ? (
        <>
          <line x1={x0} y1={cy} x2={x1} y2={cy} className="stroke-graphite" strokeWidth="1.5" strokeDasharray="4 5" />
          <rect x={mid - 78} y={cy - PILL_H / 2} width="156" height={PILL_H} rx="4" className="fill-sheet stroke-rule" />
          <text x={mid} y={cy + 4.5} textAnchor="middle" fontSize="13" className="fill-graphite">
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
              strokeWidth="1.5"
              strokeLinecap="round"
              className="stroke-post"
              style={
                drawIn
                  ? {
                      strokeDasharray: 1,
                      strokeDashoffset: 1,
                      animation: `thread-draw 900ms cubic-bezier(0.4, 0, 0.2, 1) ${i * 120}ms forwards`,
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
            <rect x={mid - w / 2} y={y - PILL_H / 2} width={w} height={PILL_H} rx="4" className="fill-sheet stroke-rule" />
            <text x={mid} y={y + 4.5} textAnchor="middle" fontSize="13" fontWeight="500" className="fill-ink">
              {f}
            </text>
          </g>
        )
      })}

      <circle cx={NODE_R} cy={cy} r={NODE_R} className="fill-ink" />
      <text x={NODE_R} y={cy + 4} textAnchor="middle" fontSize="11.5" fontWeight="700" className="fill-sheet">
        {left}
      </text>

      <circle cx={W - NODE_R} cy={cy} r={NODE_R} className="fill-sheet stroke-rule" />
      {rightLogo ? (
        <>
          <clipPath id={clipId}>
            <circle cx={W - NODE_R} cy={cy} r={NODE_R - 3} />
          </clipPath>
          <image
            href={rightLogo}
            x={W - 2 * NODE_R + 3}
            y={cy - NODE_R + 3}
            width={2 * NODE_R - 6}
            height={2 * NODE_R - 6}
            clipPath={`url(#${clipId})`}
            preserveAspectRatio="xMidYMid slice"
          />
        </>
      ) : (
        <text x={W - NODE_R} y={cy + 4} textAnchor="middle" fontSize="11.5" fontWeight="700" className="fill-ink">
          {initials(rightLabel)}
        </text>
      )}
      <text x={W} y={body + 16} textAnchor="end" fontSize="13" fontWeight="600" className="fill-ink">
        {rightLabel}
      </text>
    </svg>
  )
}
