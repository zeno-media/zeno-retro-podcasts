'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import clsx from 'clsx'

export function ShowTabs({ showId }: { showId: string }) {
  const path = usePathname()
  const base = `/shows/${showId}`
  const tabs = [
    { href: base, label: 'Episodes', active: path === base || path.startsWith(`${base}/episodes`) },
    { href: `${base}/analytics`, label: 'Analytics', active: path.startsWith(`${base}/analytics`) },
    { href: `${base}/settings`, label: 'Settings', active: path.startsWith(`${base}/settings`) },
  ]
  return (
    <nav className="mt-8 flex gap-2 overflow-x-auto border-b-2 border-border" aria-label="Show sections">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? 'page' : undefined}
          className={clsx(
            'eyebrow -mb-[2px] rounded-t-md border-2 px-4 py-2.5 whitespace-nowrap',
            t.active ? 'border-border bg-mustard text-on-mustard' : 'border-transparent text-muted hover:bg-surface-2 hover:text-fg',
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
