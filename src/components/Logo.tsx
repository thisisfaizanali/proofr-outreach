import { useState } from 'react'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

// Startup logo for a stamp face; falls back to initials if the image is missing.
export default function Logo({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(false)
  return src && !failed ? (
    <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className="size-[72%] rounded-[3px] object-contain" />
  ) : (
    <span className="font-serif text-[1.25em] text-sheet-ink">{initials(name)}</span>
  )
}
