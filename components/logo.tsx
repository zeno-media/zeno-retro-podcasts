import Link from 'next/link'

/** Little cassette tape: the brand mark. Colors follow the theme tokens. */
export function CassetteMark({ className = 'h-7 w-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 28" className={className} aria-hidden>
      <rect x="1" y="1" width="38" height="26" rx="3" fill="var(--accent)" stroke="var(--border)" strokeWidth="2" />
      <rect x="6" y="5" width="28" height="11" rx="2" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.5" />
      <rect x="6" y="5" width="28" height="3.5" fill="var(--mustard)" />
      <circle cx="13.5" cy="11.5" r="2.6" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.5" />
      <circle cx="26.5" cy="11.5" r="2.6" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.5" />
      <path d="M10 27 L13 20 H27 L30 27" fill="var(--teal)" stroke="var(--border)" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="group flex items-center gap-2.5" aria-label="Zeno Retro Podcasts home">
      <CassetteMark className="h-7 w-10 transition-transform group-hover:-rotate-6" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-lg text-accent">Zeno Retro</span>
        <span className="eyebrow mt-0.5 text-[9px] text-muted">Podcasts · est. 2026</span>
      </span>
    </Link>
  )
}
