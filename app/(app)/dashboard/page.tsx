import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { Cover, EmptyState, PageTitle } from '@/components/ui'
import type { Show } from '@/lib/types'

export const metadata: Metadata = { title: 'Your shows' }

export default async function Dashboard() {
  const supabase = await createClient()
  const { data: shows } = await supabase
    .from('shows')
    .select('*, episodes(count)')
    .order('created_at', { ascending: false })
    .returns<(Show & { episodes: { count: number }[] })[]>()

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <PageTitle kicker="Your station">Your shows</PageTitle>
        {!!shows?.length && (
          <Link href="/shows/new" className="btn-primary">
            <Plus className="size-4" aria-hidden /> New show
          </Link>
        )}
      </div>

      {!shows?.length ? (
        <EmptyState title="No shows yet">
          <p className="max-w-sm text-sm text-muted">Create your first show. You’ll need a title, a description and square cover art.</p>
          <Link href="/shows/new" className="btn-primary mt-2">
            <Plus className="size-4" aria-hidden /> Create a show
          </Link>
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shows.map((show) => (
            <li key={show.id}>
              <Link href={`/shows/${show.id}`} className="card flex gap-4 p-4 transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5">
                <Cover src={show.cover_url} alt={show.title} className="size-20 shrink-0" />
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold">{show.title}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{show.description}</p>
                  <p className="eyebrow mt-2 text-muted">
                    {show.episodes?.[0]?.count ?? 0} episode{show.episodes?.[0]?.count === 1 ? '' : 's'}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
