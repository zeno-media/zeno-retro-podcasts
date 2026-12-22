import 'server-only'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Episode, Show } from '@/lib/types'

/** Show owned by the signed-in user (RLS enforces it), or a 404. */
export async function getOwnedShow(showId: string): Promise<Show> {
  if (!/^[0-9a-f-]{36}$/i.test(showId)) notFound()
  const supabase = await createClient()
  const { data } = await supabase.from('shows').select('*').eq('id', showId).maybeSingle<Show>()
  if (!data) notFound()
  return data
}

export async function getShowEpisodes(showId: string): Promise<Episode[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('episodes')
    .select('*')
    .eq('show_id', showId)
    .order('created_at', { ascending: false })
    .returns<Episode[]>()
  return data ?? []
}

export async function getOwnedEpisode(showId: string, episodeId: string): Promise<Episode> {
  if (!/^[0-9a-f-]{36}$/i.test(episodeId)) notFound()
  const supabase = await createClient()
  const { data } = await supabase
    .from('episodes')
    .select('*')
    .eq('id', episodeId)
    .eq('show_id', showId)
    .maybeSingle<Episode>()
  if (!data) notFound()
  return data
}
