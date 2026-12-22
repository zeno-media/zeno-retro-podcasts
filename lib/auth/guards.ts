import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Episode, Show } from '@/lib/types'

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function requireUser(): Promise<User> {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) throw new HttpError(401, 'Sign in first')
  return data.user
}

/** Pure check, kept separate so it can be unit-tested. */
export function assertOwner(show: Pick<Show, 'owner_id'> | null, userId: string): asserts show is Show {
  // 404 rather than 403: don't reveal that someone else's show exists.
  if (!show || show.owner_id !== userId) throw new HttpError(404, 'Show not found')
}

export async function requireShowOwner(showId: string) {
  const user = await requireUser()
  const db = createAdminClient()
  const { data } = await db.from('shows').select('*').eq('id', showId).maybeSingle<Show>()
  assertOwner(data, user.id)
  return { user, show: data, db }
}

export async function requireEpisodeOwner(episodeId: string) {
  const user = await requireUser()
  const db = createAdminClient()
  const { data } = await db
    .from('episodes')
    .select('*, show:shows!inner(*)')
    .eq('id', episodeId)
    .maybeSingle<Episode & { show: Show }>()
  if (!data) throw new HttpError(404, 'Episode not found')
  assertOwner(data.show, user.id)
  const { show, ...episode } = data
  return { user, show, episode: episode as Episode, db }
}
