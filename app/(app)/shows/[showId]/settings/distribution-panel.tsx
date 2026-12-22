'use client'
import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { api } from '@/lib/api-client'
import { PLATFORMS } from '@/lib/podcast-meta'
import { CopyButton } from '@/components/copy-button'

type Platform = { platformKey: string; url?: string }

export function DistributionPanel({ showId, rssUrl }: { showId: string; rssUrl: string | null }) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<Record<string, string>>({})
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    api<{ platforms: Platform[] }>(`/api/shows/${showId}/distribution`)
      .then(({ platforms }) => setUrls(Object.fromEntries(platforms.map((p) => [p.platformKey, p.url ?? '']))))
      .catch((e) => setLoadError(e.message))
      .finally(() => setLoading(false))
  }, [showId])

  async function save(platformKey: string) {
    setStatus((s) => ({ ...s, [platformKey]: 'Saving…' }))
    try {
      await api(`/api/shows/${showId}/distribution`, { method: 'PUT', json: { platformKey, url: urls[platformKey] ?? '' } })
      setStatus((s) => ({ ...s, [platformKey]: 'Saved' }))
    } catch (e) {
      setStatus((s) => ({ ...s, [platformKey]: e instanceof Error ? e.message : 'Failed' }))
    }
  }

  return (
    <div className="card divide-y divide-border">
      {rssUrl && (
        <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
          <span className="text-sm font-medium sm:w-40">RSS feed</span>
          <code className="min-w-0 flex-1 truncate rounded-lg bg-surface-2 px-3 py-2 font-mono text-xs">{rssUrl}</code>
          <CopyButton value={rssUrl} />
        </div>
      )}
      {loadError && <p className="p-4 text-sm text-danger">{loadError}</p>}
      {PLATFORMS.map((p) => (
        <div key={p.key} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
          <div className="sm:w-40">
            <p className="text-sm font-medium">{p.label}</p>
            <a href={p.submitUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-accent">
              Submit feed <ExternalLink className="size-3" aria-hidden />
            </a>
          </div>
          <input
            type="url"
            placeholder={loading ? 'Loading…' : `Your ${p.label} listing URL`}
            disabled={loading}
            className="input flex-1"
            value={urls[p.key] ?? ''}
            onChange={(e) => setUrls((u) => ({ ...u, [p.key]: e.target.value }))}
          />
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary" disabled={loading} onClick={() => save(p.key)}>
              Save
            </button>
            {status[p.key] && <span className="text-xs text-muted">{status[p.key]}</span>}
          </div>
        </div>
      ))}
    </div>
  )
}
