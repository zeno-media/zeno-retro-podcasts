import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireUser, HttpError } from '@/lib/auth/guards'
import { createAdminClient } from '@/lib/supabase/admin'
import { handle } from '@/lib/http'
import { zeno } from '@/lib/zeno'
import { slugify } from '@/lib/podcast-meta'
import { readCover, showFieldsSchema } from './shared'

export const runtime = 'nodejs'

/** Create a show: Zeno podcast first, then the Supabase row that records ownership. */
export const POST = handle(async (req: Request) => {
  const user = await requireUser()
  const form = await req.formData()
  const fields = showFieldsSchema.parse(Object.fromEntries(form))
  const cover = await readCover(form.get('cover'), { required: true })
  const db = createAdminClient()

  const { data: profile } = await db.from('profiles').select('display_name').eq('id', user.id).maybeSingle()
  const ownerName = fields.author || profile?.display_name || user.email!.split('@')[0]

  const slug = await uniqueSlug(db, z.string().optional().parse(form.get('slug') || undefined) || fields.title)

  const podcastKey = await zeno().createPodcast(
    {
      title: fields.title,
      description: fields.description,
      summary: fields.description.slice(0, 250),
      author: ownerName,
      ownerName,
      ownerEmail: user.email!,
      categories: fields.category ? [fields.category] : [],
      language: fields.language,
      explicit: fields.explicit,
    },
    cover!.blob,
    cover!.name,
  )

  const [podcast, rssUrl] = await Promise.all([
    zeno().getPodcast(podcastKey).catch(() => null),
    zeno().getRssFeedUrl(podcastKey).catch(() => undefined),
  ])

  const { data: show, error } = await db
    .from('shows')
    .insert({
      owner_id: user.id,
      zeno_podcast_key: podcastKey,
      slug,
      title: fields.title,
      description: fields.description,
      author: ownerName,
      category: fields.category || null,
      language: fields.language,
      explicit: fields.explicit,
      cover_url: podcast?.coverArtUrl ?? null,
      rss_url: rssUrl ?? podcast?.rssFeed ?? null,
    })
    .select()
    .single()

  if (error) {
    // Don't leave an orphan podcast in Zeno.
    await zeno()
      .deletePodcast(podcastKey)
      .catch((e) => console.error('orphan Zeno podcast left behind', podcastKey, e))
    throw new HttpError(500, `Could not save the show: ${error.message}`)
  }

  return NextResponse.json({ show }, { status: 201 })
})

async function uniqueSlug(db: ReturnType<typeof createAdminClient>, base: string) {
  const root = slugify(base) || 'show'
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? root : `${root}-${i + 1}`
    const { count } = await db.from('shows').select('id', { count: 'exact', head: true }).eq('slug', candidate)
    if (!count) return candidate
  }
  return `${root}-${crypto.randomUUID().slice(0, 6)}`
}
