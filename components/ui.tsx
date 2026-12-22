import clsx from 'clsx'
import type { EpisodeStatus } from '@/lib/types'

// Stamp-style labels: ink outline, mono caps. Text uses text tokens; the fill carries the state.
const STATUS_STYLE: Record<EpisodeStatus, { label: string; className: string }> = {
  draft: { label: 'Waiting for audio', className: 'bg-surface-2 text-muted' },
  uploading: { label: 'Uploading', className: 'bg-accent-soft text-fg' },
  processing: { label: 'Processing', className: 'bg-accent-soft text-fg' },
  ready: { label: 'Ready to publish', className: 'bg-mustard/35 text-fg' },
  published: { label: 'On air', className: 'bg-teal text-surface' },
  unpublished: { label: 'Off air', className: 'bg-surface-2 text-muted' },
  failed: { label: 'Failed', className: 'bg-danger/15 text-danger' },
}

export function StatusBadge({ status, progress }: { status: EpisodeStatus; progress?: number }) {
  const s = STATUS_STYLE[status]
  return (
    <span
      className={clsx(
        'eyebrow inline-flex items-center gap-1.5 rounded-sm border-[1.5px] border-border px-2 py-0.5 text-[10px] whitespace-nowrap',
        s.className,
      )}
    >
      {status === 'published' && <span className="size-1.5 animate-pulse rounded-full bg-current" aria-hidden />}
      {s.label}
      {status === 'processing' && progress ? ` · ${progress}%` : null}
    </span>
  )
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card relative flex flex-col items-center gap-3 overflow-hidden px-6 pt-16 pb-14 text-center">
      <div className="retro-stripes absolute inset-x-0 top-0 h-3" aria-hidden />
      <h3 className="font-display text-2xl text-accent">{title}</h3>
      {children}
    </div>
  )
}

const STRIPE_ORDERS = [
  ['var(--accent)', 'var(--mustard)', 'var(--teal)'],
  ['var(--teal)', 'var(--accent)', 'var(--mustard)'],
  ['var(--mustard)', 'var(--teal)', 'var(--accent)'],
  ['var(--accent)', 'var(--teal)', 'var(--mustard)'],
]

function hashString(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

function initials(title: string) {
  const words = title.replace(/^the\s+/i, '').split(/\s+/).filter(Boolean)
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase()
}

/** Placeholder art for shows without a cover: stripes plus a "record label" with initials. */
function PlaceholderCover({ title, className }: { title: string; className?: string }) {
  const h = hashString(title)
  const [a, b, c] = STRIPE_ORDERS[h % STRIPE_ORDERS.length]
  const angle = h % 2 ? 180 : 135
  return (
    <div
      role="img"
      aria-label={title}
      className={clsx('@container relative grid place-items-center overflow-hidden rounded-md border-2 border-border', className)}
      style={{ backgroundImage: `linear-gradient(${angle}deg, ${a} 0 33.3%, ${b} 33.3% 66.6%, ${c} 66.6% 100%)` }}
    >
      <span className="grid aspect-square w-[58%] place-items-center rounded-full border-2 border-border bg-surface">
        <span className="font-display text-[22cqw] leading-none text-fg">{initials(title)}</span>
      </span>
    </div>
  )
}

export function Cover({ src, alt, className }: { src?: string | null; alt: string; className?: string }) {
  if (!src) return <PlaceholderCover title={alt} className={className} />
  // Zeno serves cover art from its own CDN; plain <img> avoids next/image domain config.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={clsx('rounded-md border-2 border-border object-cover retro-shadow-sm', className)} />
}

/** Page title in the display face, with an optional mono kicker above it. */
export function PageTitle({ kicker, children }: { kicker?: string; children: React.ReactNode }) {
  return (
    <div>
      {kicker && <p className="eyebrow text-muted">{kicker}</p>}
      <h1 className="font-display text-3xl leading-tight text-fg sm:text-4xl">{children}</h1>
    </div>
  )
}
