import { NextResponse } from 'next/server'
import { requireShowOwner, HttpError } from '@/lib/auth/guards'
import { handle } from '@/lib/http'
import { zeno, ZenoError } from '@/lib/zeno'
import { readCover, showFieldsSchema } from '../shared'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ showId: string }> }

/** Update show metadata (and optionally cover art). */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const { showId } = await params
  const { user, show, db } = await requireShowOwner(showId)
  const form = await req.formData()
  const fields = showFieldsSchema.parse(Object.fromEntries(form))
  const cover = await readCover(form.get('cover'), { required: false })

  // Zeno's update needs the full podcast object: start from what it has.
  const current = await zeno().getPodcast(show.zeno_podcast_key)
  const author = fields.author || show.author
  await zeno().updatePodcast(
    show.zeno_podcast_key,
    {
      ...current,
      title: fields.title,
      description: fields.description,
      summary: fields.description.slice(0, 250),
      author,
      ownerName: current.ownerName || author,
      ownerEmail: current.ownerEmail || user.email!,
      categories: fields.category ? [fields.category] : [],
      language: fields.language,
      explicit: fields.explicit,
    },
    cover?.blob,
    cover?.name,
  )

  const fresh = cover ? await zeno().getPodcast(show.zeno_podcast_key).catch(() => null) : null
  const { data, error } = await db
    .from('shows')
    .update({
      title: fields.title,
      description: fields.description,
      author,
      category: fields.category || null,
      language: fields.language,
      explicit: fields.explicit,
      ...(fresh?.coverArtUrl ? { cover_url: fresh.coverArtUrl } : {}),
    })
    .eq('id', show.id)
    .select()
    .single()
  if (error) throw new HttpError(500, error.message)
  return NextResponse.json({ show: data })
})

/** Delete the show in Zeno (episodes included) and here. */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const { showId } = await params
  const { show, db } = await requireShowOwner(showId)

  try {
    await zeno().deletePodcast(show.zeno_podcast_key)
  } catch (e) {
    // Already gone in Zeno (deleted there, or seed data) is fine; anything else stops the delete.
    if (!(e instanceof ZenoError && e.status === 404)) throw e
  }

  const { data: pending } = await db.from('episodes').select('storage_path').eq('show_id', show.id).not('storage_path', 'is', null)
  const paths = (pending ?? []).map((p) => p.storage_path as string)
  if (paths.length) await db.storage.from('episode-uploads').remove(paths)

  const { error } = await db.from('shows').delete().eq('id', show.id)
  if (error) throw new HttpError(500, error.message)
  return NextResponse.json({ ok: true })
})
