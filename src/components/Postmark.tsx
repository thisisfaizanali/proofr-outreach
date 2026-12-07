import { useEffect, useRef } from 'react'
import { STATUS_LABELS } from '../lib/outreach'
import type { OutreachStatus } from '../lib/outreach'

// Double ring on dark: a 1.5px border plus an inner 1px ring, both in the status colour.
const RING = 'outline outline-1 -outline-offset-[4.5px] outline-current'
const CLS: Record<OutreachStatus, string> = {
  draft: 'border-dashed text-muted',
  sent: `text-air ${RING}`,
  replied: `text-green ${RING}`,
  'follow-up': `text-gold ${RING}`,
  closed: `text-muted ${RING}`,
}

const DATED: OutreachStatus[] = ['sent', 'replied', 'follow-up']

export default function Postmark({ status, sentAt }: { status: OutreachStatus; sentAt?: string | null }) {
  const el = useRef<HTMLSpanElement>(null)
  const shown = useRef(status)

  // Re-stamp when the status changes while on screen.
  useEffect(() => {
    if (shown.current === status) return
    shown.current = status
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.current?.animate(
      [
        { transform: 'scale(1.3)', opacity: 0.4 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 150, easing: 'cubic-bezier(.3,1.4,.5,1)' },
    )
  }, [status])

  const date =
    sentAt && DATED.includes(status)
      ? ` ${new Date(sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
      : ''
  return (
    <span
      ref={el}
      className={`inline-flex -rotate-4 items-center whitespace-nowrap rounded-full border-[1.5px] border-current px-3 py-[7px] text-xs font-semibold leading-none ${CLS[status]}`}
    >
      {STATUS_LABELS[status]}
      {date}
    </span>
  )
}
