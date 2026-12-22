import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireShowOwner } from '@/lib/auth/guards'
import { handle } from '@/lib/http'
import { zeno, type ZenoPlatformKey } from '@/lib/zeno'
import { PLATFORMS } from '@/lib/podcast-meta'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ showId: string }> }

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const { showId } = await params
  const { show } = await requireShowOwner(showId)
  const platforms = await zeno().listDistributionPlatforms(show.zeno_podcast_key)
  return NextResponse.json({ platforms: Array.isArray(platforms) ? platforms : [] })
})

const bodySchema = z.object({
  platformKey: z.enum(PLATFORMS.map((p) => p.key) as [ZenoPlatformKey, ...ZenoPlatformKey[]]),
  url: z.union([z.literal(''), z.string().url().max(500)]),
})

/** Save where the show is listed (e.g. its Apple Podcasts page). */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  const { showId } = await params
  const { show } = await requireShowOwner(showId)
  const body = bodySchema.parse(await req.json())
  const platform = await zeno().updateDistributionPlatform(show.zeno_podcast_key, body)
  return NextResponse.json({ platform })
})
