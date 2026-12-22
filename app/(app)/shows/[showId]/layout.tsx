import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import { getOwnedShow } from '@/lib/data'
import { Cover } from '@/components/ui'
import { CopyButton } from '@/components/copy-button'
import { ShowTabs } from './show-tabs'

export default async function ShowLayout({ children, params }: LayoutProps<'/shows/[showId]'>) {
  const { showId } = await params
  const show = await getOwnedShow(showId)

  return (
    <div>
      <Link href="/dashboard" className="eyebrow text-muted hover:text-accent">
        ← Your shows
      </Link>
      <div className="mt-3 flex flex-col gap-5 sm:flex-row sm:items-start">
        <Cover src={show.cover_url} alt={show.title} className="size-28 shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl leading-tight text-fg sm:text-4xl">{show.title}</h1>
          <p className="mt-2 line-clamp-2 text-sm text-muted">{show.description}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {show.rss_url ? (
              <div className="flex min-w-0 max-w-full items-center gap-2">
                <code className="truncate rounded-md border-2 border-border bg-surface-2 px-3 py-2 font-mono text-xs">{show.rss_url}</code>
                <CopyButton value={show.rss_url} label="Copy RSS" />
              </div>
            ) : (
              <span className="text-xs text-muted">RSS feed will appear here once Zeno issues it.</span>
            )}
            <Link href={`/p/${show.slug}`} target="_blank" className="btn-secondary">
              Public page <ExternalLink className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
      <ShowTabs showId={show.id} />
      <div className="mt-6">{children}</div>
    </div>
  )
}
