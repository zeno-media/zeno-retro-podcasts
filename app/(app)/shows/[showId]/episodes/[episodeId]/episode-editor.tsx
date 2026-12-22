'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { api } from '@/lib/api-client'
import { formatDuration } from '@/lib/podcast-meta'
import { StatusBadge } from '@/components/ui'
import { EpisodeActions, useEpisodePolling } from '@/components/episode-actions'
import type { Episode } from '@/lib/types'

const PROGRESS_TEXT: Partial<Record<Episode['status'], string>> = {
  draft: 'Waiting for the audio upload to finish.',
  uploading: 'Sending your audio to Zeno…',
  processing: 'Zeno is processing the audio. This usually takes a minute or two.',
}

export function EpisodeEditor({ showId, initial }: { showId: string; initial: Episode }) {
  const router = useRouter()
  const [episode, setEpisode] = useEpisodePolling(initial)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setSaving(true)
    setSaved(false)
    setError(null)
    try {
      const { episode: updated } = await api<{ episode: Episode }>(`/api/episodes/${episode.id}`, {
        method: 'PATCH',
        json: {
          title: form.get('title'),
          description: form.get('description'),
          season: form.get('season') || null,
          episode_number: form.get('episode_number') || null,
          explicit: form.get('explicit') === 'on',
        },
      })
      setEpisode(updated)
      setSaved(true)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  const pendingText = PROGRESS_TEXT[episode.status]

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href={`/shows/${showId}`} className="eyebrow text-muted hover:text-accent">
            ← All episodes
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl text-fg">{episode.title}</h2>
            <StatusBadge status={episode.status} progress={episode.progress} />
          </div>
          <p className="mt-1 text-xs text-muted">
            Duration {formatDuration(episode.duration_sec)}
            {episode.published_at && ` · Published ${new Date(episode.published_at).toLocaleString()}`}
          </p>
        </div>
        <EpisodeActions episode={episode} onChange={setEpisode} onDeleted={() => router.push(`/shows/${showId}`)} />
      </div>

      {pendingText && (
        <div className="card flex items-center gap-3 p-4 text-sm">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden />
          {pendingText}
          {episode.status === 'processing' && episode.progress > 0 && ` (${episode.progress}%)`}
        </div>
      )}
      {episode.status === 'failed' && (
        <div className="rounded-md border-2 border-danger bg-danger/10 p-4 text-sm text-danger">
          {episode.error || 'Something went wrong while processing this episode.'}
          {episode.storage_path ? ' Use Retry to send it again.' : ' Delete it and upload the audio again.'}
        </div>
      )}
      {episode.audio_url && (
        <audio controls preload="none" src={episode.audio_url} className="w-full">
          Your browser can’t play this audio.
        </audio>
      )}

      <form onSubmit={onSubmit} className="card space-y-4 p-6">
        <div>
          <label htmlFor="title" className="label">
            Title
          </label>
          <input id="title" name="title" required minLength={2} maxLength={300} defaultValue={episode.title} className="input" />
        </div>
        <div>
          <label htmlFor="description" className="label">
            Show notes
          </label>
          <textarea
            id="description"
            name="description"
            required
            rows={8}
            maxLength={10000}
            defaultValue={episode.description}
            className="input"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="season" className="label">
              Season
            </label>
            <input id="season" name="season" type="number" min={1} defaultValue={episode.season ?? ''} className="input" />
          </div>
          <div>
            <label htmlFor="episode_number" className="label">
              Episode #
            </label>
            <input
              id="episode_number"
              name="episode_number"
              type="number"
              min={1}
              defaultValue={episode.episode_number ?? ''}
              className="input"
            />
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="explicit" defaultChecked={episode.explicit} className="size-4 accent-[var(--accent)]" />
            Explicit
          </label>
        </div>
        {error && <p className="rounded-md border-2 border-danger bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="flex items-center gap-3">
          <button className="btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          {saved && <span className="text-sm text-success">Saved</span>}
        </div>
      </form>
    </div>
  )
}
