import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireShowOwner, HttpError } from '@/lib/auth/guards'
import { handle } from '@/lib/http'
import { zeno } from '@/lib/zeno'
import { audioExtension, MAX_AUDIO_BYTES } from '@/lib/podcast-meta'
import { episodeFieldsSchema } from '@/app/api/episodes/shared'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ showId: string }> }

const bodySchema = episodeFieldsSchema.extend({
  fileName: z.string().min(1).max(300),
  contentType: z.string().min(1).max(100),
  size: z.number().int().positive().max(MAX_AUDIO_BYTES, 'audio must be under 500 MB'),
})

/**
 * Step 1 of an upload: create the draft in Zeno and the row here, and tell the
 * browser where to put the file in Storage. The browser then uploads (TUS) and
 * calls POST /api/episodes/:id/ingest.
 */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const { showId } = await params
  const { user, show, db } = await requireShowOwner(showId)
  const body = bodySchema.parse(await req.json())

  const ext = audioExtension(body.contentType, body.fileName)
  if (!ext) throw new HttpError(400, 'Unsupported audio format: use MP3, M4A, AAC, WAV, OGG or FLAC')

  const episodeKey = await zeno().createEpisode(show.zeno_podcast_key, {
    title: body.title,
    description: body.description,
    summary: body.description.slice(0, 250),
    explicit: body.explicit,
    author: show.author,
  })

  const id = crypto.randomUUID()
  const storagePath = `${user.id}/${id}.${ext}`
  const { data: episode, error } = await db
    .from('episodes')
    .insert({
      id,
      show_id: show.id,
      zeno_episode_key: episodeKey,
      title: body.title,
      description: body.description,
      season: body.season ?? null,
      episode_number: body.episode_number ?? null,
      explicit: body.explicit,
      status: 'draft',
      storage_path: storagePath,
    })
    .select()
    .single()

  if (error) {
    await zeno()
      .deleteEpisode(show.zeno_podcast_key, episodeKey)
      .catch((e) => console.error('orphan Zeno episode left behind', episodeKey, e))
    throw new HttpError(500, `Could not save the episode: ${error.message}`)
  }

  return NextResponse.json({ episode, upload: { bucket: 'episode-uploads', path: storagePath } }, { status: 201 })
})
