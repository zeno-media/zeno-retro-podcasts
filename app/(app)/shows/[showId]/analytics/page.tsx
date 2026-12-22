import { getOwnedShow } from '@/lib/data'
import { zeno, type ZenoStatsRow } from '@/lib/zeno'
import { DownloadsChart } from './downloads-chart'

const RANGES = { '7': 7, '30': 30, '90': 90 } as const

function isoDay(d: Date) {
  return d.toISOString().slice(0, 10)
}

export default async function AnalyticsPage({ params, searchParams }: PageProps<'/shows/[showId]/analytics'>) {
  const { showId } = await params
  const sp = await searchParams
  const rangeKey = (typeof sp.range === 'string' && sp.range in RANGES ? sp.range : '30') as keyof typeof RANGES
  const days = RANGES[rangeKey]
  const show = await getOwnedShow(showId)

  const to = new Date()
  const from = new Date(to.getTime() - (days - 1) * 86400000)

  let error: string | null = null
  let daily: { date: string; downloads: number; listeners: number }[] = []
  let summary: ZenoStatsRow | undefined
  let episodes: ZenoStatsRow[] = []
  try {
    const stats = await zeno().getStatsPeriod(isoDay(from), isoDay(to), [show.zeno_podcast_key])
    summary = stats.summaryStats
    const byDay = new Map((stats.periodDateStats ?? []).map((r) => [r.date?.slice(0, 10), r]))
    // Fill gaps so the chart shows zero days honestly.
    daily = Array.from({ length: days }, (_, i) => {
      const date = isoDay(new Date(from.getTime() + i * 86400000))
      const row = byDay.get(date)
      return { date, downloads: row?.downloads ?? 0, listeners: row?.uniqueListeners ?? 0 }
    })
    const perEpisode = new Map<string, ZenoStatsRow>()
    for (const r of stats.episodeDateStats ?? []) {
      const key = r.episodeKey || r.episodeName || '?'
      const acc = perEpisode.get(key) ?? { episodeName: r.episodeName, downloads: 0, uniqueListeners: 0 }
      acc.downloads = (acc.downloads ?? 0) + (r.downloads ?? 0)
      acc.uniqueListeners = (acc.uniqueListeners ?? 0) + (r.uniqueListeners ?? 0)
      perEpisode.set(key, acc)
    }
    episodes = [...perEpisode.values()].sort((a, b) => (b.downloads ?? 0) - (a.downloads ?? 0)).slice(0, 10)
  } catch (e) {
    console.error('stats failed', e)
    error = 'Zeno statistics are unavailable right now. Try again in a few minutes.'
  }

  const total = summary?.downloads ?? daily.reduce((s, d) => s + d.downloads, 0)
  const listeners = summary?.uniqueListeners ?? null
  const fmt = new Intl.NumberFormat()

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl text-fg">Analytics</h2>
        <nav className="flex gap-1 rounded-md border-2 border-border bg-surface p-1 retro-shadow-sm" aria-label="Date range">
          {Object.keys(RANGES).map((k) => (
            <a
              key={k}
              href={`?range=${k}`}
              aria-current={k === rangeKey ? 'page' : undefined}
              className={`eyebrow rounded-sm px-3 py-1.5 ${k === rangeKey ? 'bg-accent text-accent-fg' : 'text-muted hover:text-fg'}`}
            >
              {k} days
            </a>
          ))}
        </nav>
      </div>

      {error ? (
        <p className="card p-6 text-sm text-muted">{error}</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Downloads" value={fmt.format(total)} />
            <Stat label="Unique listeners" value={listeners === null ? '—' : fmt.format(listeners)} />
            <Stat
              label="Downloads per listener"
              value={summary?.downloadsPerListener ? summary.downloadsPerListener.toFixed(1) : '—'}
            />
          </div>

          <div className="card p-5">
            <h3 className="eyebrow text-fg">Downloads per day</h3>
            <p className="text-xs text-muted">Last {days} days, UTC</p>
            <DownloadsChart data={daily} />
          </div>

          <div className="card overflow-x-auto">
            <h3 className="eyebrow px-5 pt-5 text-fg">Top episodes</h3>
            {episodes.length === 0 ? (
              <p className="px-5 pt-2 pb-5 text-sm text-muted">No downloads in this period yet.</p>
            ) : (
              <table className="mt-3 w-full text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr>
                    <th className="px-5 py-2 font-medium">Episode</th>
                    <th className="px-5 py-2 text-right font-medium">Downloads</th>
                    <th className="px-5 py-2 text-right font-medium">Listeners</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {episodes.map((e, i) => (
                    <tr key={i}>
                      <td className="px-5 py-2">{e.episodeName || 'Untitled'}</td>
                      <td className="px-5 py-2 text-right tabular-nums">{fmt.format(e.downloads ?? 0)}</td>
                      <td className="px-5 py-2 text-right tabular-nums">{fmt.format(e.uniqueListeners ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-5">
      <p className="eyebrow text-muted">{label}</p>
      <p className="mt-2 font-mono text-4xl font-medium tabular-nums text-fg">{value}</p>
    </div>
  )
}
