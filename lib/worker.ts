import 'server-only'
import { serverEnv } from '@/lib/env'

/** Calls the zeno-worker Edge Function (see supabase/functions/zeno-worker). */
export async function callWorker(action: 'ingest' | 'sync', episodeId?: string) {
  const res = await fetch(serverEnv.workerUrl(), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-worker-secret': serverEnv.workerSecret() },
    body: JSON.stringify({ action, episodeId }),
    cache: 'no-store',
  })
  if (!res.ok) {
    throw new Error(`zeno-worker ${action} failed (${res.status}): ${await res.text().catch(() => '')}`)
  }
  return res.json().catch(() => ({}))
}
