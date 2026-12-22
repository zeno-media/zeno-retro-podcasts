import Link from 'next/link'
import { Plus } from 'lucide-react'
import { getOwnedShow, getShowEpisodes } from '@/lib/data'
import { EmptyState } from '@/components/ui'
import { EpisodeList } from '@/components/episode-list'

export default async function ShowEpisodesPage({ params }: PageProps<'/shows/[showId]'>) {
  const { showId } = await params
  const [show, episodes] = await Promise.all([getOwnedShow(showId), getShowEpisodes(showId)])

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="font-display text-2xl text-fg">Episodes</h2>
        {episodes.length > 0 && (
          <Link href={`/shows/${show.id}/episodes/new`} className="btn-primary">
            <Plus className="size-4" aria-hidden /> New episode
          </Link>
        )}
      </div>
      {episodes.length === 0 ? (
        <EmptyState title="No episodes yet">
          <p className="max-w-sm text-sm text-muted">Upload your first episode. It stays private until you publish it.</p>
          <Link href={`/shows/${show.id}/episodes/new`} className="btn-primary mt-2">
            <Plus className="size-4" aria-hidden /> Upload an episode
          </Link>
        </EmptyState>
      ) : (
        <EpisodeList showId={show.id} initial={episodes} />
      )}
    </div>
  )
}
