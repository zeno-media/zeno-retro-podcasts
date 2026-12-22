import { NextResponse } from 'next/server'
import { requireEpisodeOwner, HttpError } from '@/lib/auth/guards'
import { handle } from '@/lib/http'
import { zeno } from '@/lib/zeno'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ episodeId: string }> }

export const POST = handle(async (_req: Request, { params }: Ctx) => {
  const { episodeId } = await params
  const { show, episode, db } = await requireEpisodeOwner(episodeId)
  if (episode.status !== 'published') throw new HttpError(409, 'Episode is not published')

  await zeno().unpublishEpisode(show.zeno_podcast_key, episode.zeno_episode_key)
  const { data, error } = await db
    .from('episodes')
    .update({ status: 'unpublished' })
    .eq('id', episode.id)
    .select()
    .single()
  if (error) throw new HttpError(500, error.message)
  return NextResponse.json({ episode: data })
})
