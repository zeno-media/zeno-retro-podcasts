import { NextResponse } from 'next/server'
import { requireEpisodeOwner } from '@/lib/auth/guards'
import { handle } from '@/lib/http'
import { callWorker } from '@/lib/worker'
import { PENDING_STATUSES } from '@/lib/types'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ episodeId: string }> }

/** Polled by the UI while an episode is uploading/processing. */
export const POST = handle(async (_req: Request, { params }: Ctx) => {
  const { episodeId } = await params
  const { episode, db } = await requireEpisodeOwner(episodeId)
  if (episode.status === 'processing') {
    await callWorker('sync', episode.id).catch((e) => console.error('refresh: worker sync failed', e))
  }
  if (!PENDING_STATUSES.includes(episode.status)) return NextResponse.json({ episode })
  const { data } = await db.from('episodes').select('*').eq('id', episode.id).single()
  return NextResponse.json({ episode: data })
})
