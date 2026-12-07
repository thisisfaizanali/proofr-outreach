import { matchLevel } from '../lib/match'

const TONE = { Strong: 'text-gold', Good: 'text-air', Some: 'text-muted', Low: 'text-muted' }

// Match score as a small postmark-like ring: gold for Strong, air blue for Good, muted below.
export default function ScoreRing({ score, className = 'size-[74px]' }: { score: number; className?: string }) {
  const level = matchLevel(score)
  return (
    <svg role="img" aria-label={`${level} match, score ${score}`} viewBox="0 0 80 80" className={`shrink-0 ${TONE[level]} ${className}`}>
      <g fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="40" cy="40" r="34" />
        <circle cx="40" cy="40" r="25" strokeDasharray="2 3" />
      </g>
      <text x="40" y="44" textAnchor="middle" fontFamily="Newsreader, serif" fontSize="20" fill="currentColor">
        {score}
      </text>
      <text x="40" y="58" textAnchor="middle" fontFamily="Familjen Grotesk, sans-serif" fontSize="8" fontWeight="600" fill="currentColor">
        {level}
      </text>
    </svg>
  )
}
