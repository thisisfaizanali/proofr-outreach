import { STATUS_LABELS } from '../lib/outreach'
import type { OutreachStatus } from '../lib/outreach'

// Double ring: a 1.5px border plus an inset 1px ring, both in the status colour.
const CLS: Record<OutreachStatus, string> = {
  draft: 'border-dashed border-graphite text-graphite',
  sent: 'border-airmail text-airmail shadow-[inset_0_0_0_2px_var(--color-sheet),inset_0_0_0_3px_var(--color-airmail)]',
  replied: 'border-stamp text-stamp shadow-[inset_0_0_0_2px_var(--color-sheet),inset_0_0_0_3px_var(--color-stamp)]',
  'follow-up': 'border-amber text-amber shadow-[inset_0_0_0_2px_var(--color-sheet),inset_0_0_0_3px_var(--color-amber)]',
  closed: 'border-graphite text-graphite shadow-[inset_0_0_0_2px_var(--color-sheet),inset_0_0_0_3px_var(--color-graphite)]',
}

const DATED: OutreachStatus[] = ['sent', 'replied', 'follow-up']

export default function Postmark({ status, sentAt }: { status: OutreachStatus; sentAt?: string | null }) {
  const date =
    sentAt && DATED.includes(status)
      ? ` ${new Date(sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
      : ''
  return (
    <span
      className={`inline-flex -rotate-4 items-center whitespace-nowrap rounded-full border-[1.5px] bg-sheet px-3 py-1 text-xs font-bold leading-none ${CLS[status]}`}
    >
      {STATUS_LABELS[status]}
      {date}
    </span>
  )
}
