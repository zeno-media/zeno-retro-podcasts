import { NextResponse } from 'next/server'
import { requireEpisodeOwner, HttpError } from '@/lib/auth/guards'
import { handle } from '@/lib/http'
import { zeno } from '@/lib/zeno'
import { episodeFieldsSchema } from '../shared'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ episodeId: string }> }

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const { episodeId } = await params
  const { show, episode, db } = await requireEpisodeOwner(episodeId)
  const body = episodeFieldsSchema.parse(await req.json())

  await zeno().updateEpisode(show.zeno_podcast_key, episode.zeno_episode_key, {
    title: body.title,
    description: body.description,
    summary: body.description.slice(0, 250),
    explicit: body.explicit,
  })

  const { data, error } = await db
    .from('episodes')
    .update({
      title: body.title,
      description: body.description,
      season: body.season ?? null,
      episode_number: body.episode_number ?? null,
      explicit: body.explicit,
    })
    .eq('id', episode.id)
    .select()
    .single()
  if (error) throw new HttpError(500, error.message)
  return NextResponse.json({ episode: data })
})

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const { episodeId } = await params
  const { show, episode, db } = await requireEpisodeOwner(episodeId)

  try {
    await zeno().deleteEpisode(show.zeno_podcast_key, episode.zeno_episode_key)
  } catch (e) {
    // Already gone in Zeno is fine; anything else stops the delete.
    if (!(e && typeof e === 'object' && 'status' in e && e.status === 404)) throw e
  }
  if (episode.storage_path) await db.storage.from('episode-uploads').remove([episode.storage_path])
  const { error } = await db.from('episodes').delete().eq('id', episode.id)
  if (error) throw new HttpError(500, error.message)
  return NextResponse.json({ ok: true })
})
