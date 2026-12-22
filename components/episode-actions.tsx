'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api-client'
import { PENDING_STATUSES, type Episode } from '@/lib/types'

/** Keeps an episode fresh while it is uploading/processing. */
export function useEpisodePolling(initial: Episode, intervalMs = 4000) {
  const [episode, setEpisode] = useState(initial)
  const [seen, setSeen] = useState(initial)
  // Server sent newer data (router.refresh): adopt it. Adjusting state during render is React's recommended pattern.
  if (initial !== seen) {
    setSeen(initial)
    setEpisode(initial)
  }

  const id = episode.id
  useEffect(() => {
    if (!PENDING_STATUSES.includes(episode.status)) return
    let cancelled = false
    const timer = setInterval(async () => {
      try {
        const { episode: fresh } = await api<{ episode: Episode }>(`/api/episodes/${id}/refresh`, {
          method: 'POST',
        })
        if (!cancelled) setEpisode(fresh)
      } catch {
        // Transient: keep polling.
      }
    }, intervalMs)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [id, episode.status, intervalMs])

  return [episode, setEpisode] as const
}

export function EpisodeActions({
  episode,
  onChange,
  onDeleted,
  compact = false,
}: {
  episode: Episode
  onChange: (e: Episode) => void
  onDeleted?: () => void
  compact?: boolean
}) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(action: string, fn: () => Promise<void>) {
    setBusy(action)
    setError(null)
    try {
      await fn()
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  const post = (path: string) => api<{ episode: Episode }>(`/api/episodes/${episode.id}/${path}`, { method: 'POST' })

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        {(episode.status === 'ready' || episode.status === 'unpublished') && (
          <button
            className="btn-primary px-3 py-1.5"
            disabled={!!busy}
            onClick={() =>
              confirm(`Publish “${episode.title}”? It will appear in your RSS feed and podcast apps.`) &&
              run('publish', async () => onChange((await post('publish')).episode))
            }
          >
            {busy === 'publish' ? 'Publishing…' : 'Publish'}
          </button>
        )}
        {episode.status === 'published' && (
          <button
            className="btn-secondary px-3 py-1.5"
            disabled={!!busy}
            onClick={() =>
              confirm('Unpublish this episode? It will be removed from your feed.') &&
              run('unpublish', async () => onChange((await post('unpublish')).episode))
            }
          >
            {busy === 'unpublish' ? 'Unpublishing…' : 'Unpublish'}
          </button>
        )}
        {episode.status === 'failed' && episode.storage_path && (
          <button
            className="btn-secondary px-3 py-1.5"
            disabled={!!busy}
            onClick={() => run('retry', async () => onChange((await post('ingest')).episode))}
          >
            {busy === 'retry' ? 'Retrying…' : 'Retry'}
          </button>
        )}
        {!compact && (
          <button
            className="btn-danger px-3 py-1.5"
            disabled={!!busy || episode.status === 'uploading'}
            onClick={() =>
              confirm(`Delete “${episode.title}” permanently? This removes the audio from Zeno and cannot be undone.`) &&
              run('delete', async () => {
                await api(`/api/episodes/${episode.id}`, { method: 'DELETE' })
                onDeleted?.()
              })
            }
          >
            {busy === 'delete' ? 'Deleting…' : 'Delete'}
          </button>
        )}
      </div>
      {error && <p className="max-w-xs text-right text-xs text-danger">{error}</p>}
    </div>
  )
}
