'use client'
import Link from 'next/link'
import { StatusBadge } from '@/components/ui'
import { EpisodeActions, useEpisodePolling } from '@/components/episode-actions'
import { formatDuration } from '@/lib/podcast-meta'
import type { Episode } from '@/lib/types'

export function EpisodeList({ showId, initial }: { showId: string; initial: Episode[] }) {
  return (
    <ul className="card divide-y-2 divide-dashed divide-hairline">
      {initial.map((ep, i) => (
        <EpisodeRow key={ep.id} showId={showId} initial={ep} track={initial.length - i} />
      ))}
    </ul>
  )
}

function EpisodeRow({ showId, initial, track }: { showId: string; initial: Episode; track: number }) {
  const [episode, setEpisode] = useEpisodePolling(initial)
  const number = [episode.season && `S${episode.season}`, episode.episode_number && `E${episode.episode_number}`]
    .filter(Boolean)
    .join(' ')

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <span className="hidden font-mono text-xl text-accent sm:block" aria-hidden>
        {String(track).padStart(2, '0')}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/shows/${showId}/episodes/${episode.id}`} className="truncate font-bold hover:text-accent">
            {episode.title}
          </Link>
          <StatusBadge status={episode.status} progress={episode.progress} />
        </div>
        <p className="eyebrow mt-1 text-muted">
          {[number, formatDuration(episode.duration_sec), new Date(episode.created_at).toLocaleDateString()]
            .filter((x) => x && x !== '—')
            .join(' · ')}
        </p>
        {episode.status === 'failed' && episode.error && <p className="mt-1 text-xs text-danger">{episode.error}</p>}
      </div>
      <EpisodeActions episode={episode} onChange={setEpisode} compact />
    </li>
  )
}
