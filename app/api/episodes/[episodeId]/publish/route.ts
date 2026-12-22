import { NextResponse } from 'next/server'
import { requireEpisodeOwner, HttpError } from '@/lib/auth/guards'
import { handle } from '@/lib/http'
import { formatZenoDate, parseZenoDate, zeno } from '@/lib/zeno'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ episodeId: string }> }

export const POST = handle(async (_req: Request, { params }: Ctx) => {
  const { episodeId } = await params
  const { show, episode, db } = await requireEpisodeOwner(episodeId)
  if (!['ready', 'unpublished'].includes(episode.status)) {
    throw new HttpError(409, `Only episodes with processed audio can be published (this one is ${episode.status})`)
  }

  // Zeno keeps the draft's creation time as publish_date; feeds would show that
  // date, so stamp the real publish moment first.
  const now = new Date()
  await zeno().updateEpisode(show.zeno_podcast_key, episode.zeno_episode_key, { publish_date: formatZenoDate(now) })
  await zeno().publishEpisode(show.zeno_podcast_key, episode.zeno_episode_key)
  const info = await zeno().getEpisode(show.zeno_podcast_key, episode.zeno_episode_key).catch(() => null)

  const { data, error } = await db
    .from('episodes')
    .update({
      status: 'published',
      published_at: (parseZenoDate(info?.publish_date) ?? now).toISOString(),
      ...(info?.file_url ? { audio_url: info.file_url } : {}),
      ...(info?.duration ? { duration_sec: info.duration } : {}),
    })
    .eq('id', episode.id)
    .select()
    .single()
  if (error) throw new HttpError(500, error.message)
  return NextResponse.json({ episode: data })
})
