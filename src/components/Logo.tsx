import { useState } from 'react'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

// Startup logo in a bordered rounded square; falls back to initials if the image is missing.
export default function Logo({ src, name, className = 'size-10' }: { src: string | null; name: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-panel border border-rule bg-sheet text-[0.8125rem] font-bold text-graphite ${className}`}
    >
      {src && !failed ? (
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className="size-full object-contain p-1" />
      ) : (
        initials(name)
      )}
    </span>
  )
}
