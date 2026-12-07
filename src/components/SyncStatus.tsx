import { useEffect, useId, useRef, useState } from 'react'
import type { SyncStatus as Status } from '../lib/sync'

const LOOK: Record<Status, { dot: string; label: string }> = {
  synced: { dot: 'bg-green', label: 'Saved to cloud' },
  local: { dot: 'bg-muted', label: 'Saved in this browser' },
  syncing: { dot: 'bg-air', label: 'Syncing' },
  error: { dot: 'bg-post-soft', label: 'Sync failed, retrying' },
}

// Quiet save indicator for the top bar, plus the private link to open this workspace elsewhere.
export default function SyncStatus({ status, token }: { status: Status; token: string | null }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState<'yes' | 'blocked' | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const link = token ? `${location.origin}/#ws=${token}` : ''
  const look = LOOK[status]

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => setCopied('yes'),
      () => {
        input.current?.select()
        setCopied('blocked')
      },
    )

  return (
    <div ref={box} className="relative flex items-center gap-3 text-[0.8125rem]">
      <span role="status" className="flex items-center gap-2 whitespace-nowrap text-muted">
        <span aria-hidden="true" className={`dot ${look.dot}`} />
        {look.label}
      </span>
      {token && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          aria-label="Open on another device"
          onClick={() => {
            setOpen(!open)
            setCopied(null)
          }}
          className="link flex items-center gap-1.5 whitespace-nowrap text-fg max-sm:rounded-full max-sm:p-1 max-sm:no-underline"
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 sm:hidden" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-.9.9M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l.9-.9" />
          </svg>
          <span className="max-sm:sr-only">Open on another device</span>
        </button>
      )}
      {open && (
        <div id={id} role="dialog" aria-label="Open on another device" className="panel absolute right-0 top-full z-40 mt-3 w-[min(24rem,calc(100vw-2rem))] space-y-3 p-4 shadow-[0_24px_50px_-20px_rgb(0_0_0/0.7)] max-sm:-right-12">
          <label className="block space-y-1.5">
            <span className="font-medium text-fg">Your workspace link</span>
            <input ref={input} readOnly value={link} onFocus={(e) => e.target.select()} className="field text-[0.8125rem]" />
          </label>
          <div className="flex items-center gap-3">
            <button type="button" onClick={copy} className="btn btn-post px-3.5 py-2">
              Copy link
            </button>
            {copied && (
              <span role="status" className={copied === 'yes' ? 'text-green' : 'text-muted'}>
                {copied === 'yes' ? 'Copied' : 'Copy blocked. The link is selected, copy it by hand.'}
              </span>
            )}
          </div>
          <p className="text-muted">Anyone with this link can open your workspace. Keep it private.</p>
        </div>
      )}
    </div>
  )
}
