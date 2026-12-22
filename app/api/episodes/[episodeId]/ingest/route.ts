import { NextResponse } from 'next/server'
import { requireEpisodeOwner, HttpError } from '@/lib/auth/guards'
import { handle } from '@/lib/http'
import { callWorker } from '@/lib/worker'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ episodeId: string }> }

/** Step 2 of an upload: the file is in Storage; hand it to the worker to send to Zeno. */
export const POST = handle(async (_req: Request, { params }: Ctx) => {
  const { episodeId } = await params
  const { episode, db } = await requireEpisodeOwner(episodeId)

  if (!['draft', 'failed'].includes(episode.status)) {
    throw new HttpError(409, `Episode is already ${episode.status}`)
  }
  if (!episode.storage_path) throw new HttpError(409, 'No uploaded file for this episode; upload the audio again')

  const folder = episode.storage_path.split('/').slice(0, -1).join('/')
  const name = episode.storage_path.split('/').pop()!
  const { data: files } = await db.storage.from('episode-uploads').list(folder, { search: name, limit: 1 })
  if (!files?.some((f) => f.name === name)) throw new HttpError(409, 'The audio file has not finished uploading')

  // Only one caller wins the draft/failed -> uploading transition.
  const { data: claimed, error } = await db
    .from('episodes')
    .update({ status: 'uploading', error: null, progress: 0, zeno_upload_task_id: null })
    .eq('id', episode.id)
    .in('status', ['draft', 'failed'])
    .select()
    .maybeSingle()
  if (error) throw new HttpError(500, error.message)
  if (!claimed) throw new HttpError(409, 'Episode is already being uploaded')

  try {
    await callWorker('ingest', episode.id)
  } catch (e) {
    await db.from('episodes').update({ status: 'failed', error: 'Could not start the upload to Zeno' }).eq('id', episode.id)
    throw e
  }
  return NextResponse.json({ episode: claimed }, { status: 202 })
})
