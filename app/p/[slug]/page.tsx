import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Rss } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { zeno } from '@/lib/zeno'
import { formatDuration, PLATFORMS } from '@/lib/podcast-meta'
import { Cover } from '@/components/ui'
import { CopyButton } from '@/components/copy-button'
import { SiteFooter } from '@/components/site-footer'
import type { Episode, Show } from '@/lib/types'

// Public, published-only view. Uses the service role with explicit filters,
// and selects only columns that are safe to show anyone.
const SHOW_COLUMNS = 'id, zeno_podcast_key, slug, title, description, author, category, cover_url, rss_url'
const EPISODE_COLUMNS = 'id, title, description, season, episode_number, duration_sec, audio_url, published_at'

type PublicShow = Pick<Show, 'id' | 'zeno_podcast_key' | 'slug' | 'title' | 'description' | 'author' | 'category' | 'cover_url' | 'rss_url'>
type PublicEpisode = Pick<Episode, 'id' | 'title' | 'description' | 'season' | 'episode_number' | 'duration_sec' | 'audio_url' | 'published_at'>

async function loadShow(slug: string) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null
  const db = createAdminClient()
  const { data } = await db.from('shows').select(SHOW_COLUMNS).eq('slug', slug).maybeSingle<PublicShow>()
  return data
}

export async function generateMetadata({ params }: PageProps<'/p/[slug]'>): Promise<Metadata> {
  const { slug } = await params
  const show = await loadShow(slug)
  if (!show) return { title: 'Show not found' }
  return {
    title: show.title,
    description: show.description.slice(0, 160),
    openGraph: { title: show.title, description: show.description.slice(0, 160), images: show.cover_url ? [show.cover_url] : [] },
    alternates: show.rss_url ? { types: { 'application/rss+xml': show.rss_url } } : undefined,
  }
}

export default async function PublicShowPage({ params }: PageProps<'/p/[slug]'>) {
  const { slug } = await params
  const show = await loadShow(slug)
  if (!show) notFound()

  const db = createAdminClient()
  const [{ data: episodes }, platforms] = await Promise.all([
    db
      .from('episodes')
      .select(EPISODE_COLUMNS)
      .eq('show_id', show.id)
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .returns<PublicEpisode[]>(),
    zeno()
      .listDistributionPlatforms(show.zeno_podcast_key)
      .then((p) => (Array.isArray(p) ? p.filter((x) => x.url) : []))
      .catch(() => []),
  ])

  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <header className="card relative overflow-hidden p-5 sm:p-6">
          <div className="retro-stripes absolute inset-x-0 top-0 h-3 border-b-2 border-border" aria-hidden />
          <div className="mt-3 flex flex-col gap-6 sm:flex-row sm:items-end">
            <Cover src={show.cover_url} alt={show.title} className="size-40 shrink-0 sm:size-48" />
            <div className="min-w-0">
              <p className="eyebrow text-muted">{show.category ? `${show.category} · podcast` : 'Podcast'}</p>
              <h1 className="mt-2 font-display text-4xl leading-tight text-fg sm:text-5xl">{show.title}</h1>
              {show.author && <p className="mt-2 font-semibold text-accent">{show.author}</p>}
            </div>
          </div>
          <p className="mt-6 whitespace-pre-line text-[15px] leading-relaxed">{show.description}</p>

          <div className="mt-6 flex flex-wrap gap-2">
            {platforms.map((p) => {
              const meta = PLATFORMS.find((m) => m.key === p.platformKey)
              return (
                <a key={p.platformKey} href={p.url} target="_blank" rel="noreferrer" className="btn-secondary">
                  {meta?.label ?? p.platformKey}
                </a>
              )
            })}
            {show.rss_url && (
              <div className="flex items-center gap-2">
                <a href={show.rss_url} className="btn-secondary">
                  <Rss className="size-4" aria-hidden /> RSS
                </a>
                <CopyButton value={show.rss_url} label="Copy feed URL" />
              </div>
            )}
          </div>
        </header>

        <section className="mt-12">
          <div className="mb-5 flex items-baseline gap-3">
            <h2 className="font-display text-3xl text-fg">Tracklist</h2>
            <span className="eyebrow text-muted">
              {episodes?.length ?? 0} episode{episodes?.length === 1 ? '' : 's'}
            </span>
          </div>
          {!episodes?.length ? (
            <p className="text-sm text-muted">No episodes yet. Check back soon.</p>
          ) : (
            <ol className="space-y-5">
              {episodes.map((ep, i) => (
                <li key={ep.id} className="card flex gap-4 p-5">
                  <span className="font-mono text-2xl leading-none text-accent" aria-hidden>
                    {String(episodes.length - i).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="eyebrow text-muted">
                      {[
                        ep.published_at && new Date(ep.published_at).toLocaleDateString(undefined, { dateStyle: 'medium' }),
                        ep.season && `Season ${ep.season}`,
                        ep.episode_number && `Ep. ${ep.episode_number}`,
                        ep.duration_sec && formatDuration(ep.duration_sec),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <h3 className="mt-1 text-lg font-bold">{ep.title}</h3>
                    <p className="mt-2 line-clamp-4 whitespace-pre-line text-sm text-muted">{ep.description}</p>
                    {ep.audio_url && (
                      <audio controls preload="none" src={ep.audio_url} className="mt-4 w-full">
                        Your browser can’t play this audio.
                      </audio>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </main>
      <SiteFooter label="Zeno Retro Podcasts" />
    </div>
  )
}
