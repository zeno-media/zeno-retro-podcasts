/// <reference lib="deno.ns" />
// zeno-worker: moves episode audio from Supabase Storage into Zeno and keeps
// episode rows in step with Zeno's upload tasks.
//
// POST { action: 'ingest', episodeId }  -> stream the stored file to Zeno (background)
// POST { action: 'sync', episodeId? }   -> advance uploading/processing episodes
//
// Auth: the `x-worker-secret` header must equal WORKER_SECRET. Called by the
// Next.js server and by pg_cron (see migrations/..._worker_cron.sql).
// Deploy with verify_jwt = false (see supabase/config.toml).

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { createZenoClient, uploadTaskOutcome, ZenoError, type ZenoClient } from '../_shared/zeno.ts'

const BUCKET = 'episode-uploads'
const STUCK_UPLOAD_MINUTES = 20

type EpisodeRow = {
  id: string
  show_id: string
  zeno_episode_key: string
  status: string
  storage_path: string | null
  zeno_upload_task_id: string | null
  updated_at: string
  shows: { zeno_podcast_key: string } | null
}

const EPISODE_SELECT =
  'id, show_id, zeno_episode_key, status, storage_path, zeno_upload_task_id, updated_at, shows!inner(zeno_podcast_key)'

function env(name: string): string {
  const v = Deno.env.get(name)
  if (!v) throw new Error(`Missing env ${name}`)
  return v
}

type WorkerConfig = { workerSecret: string; zenoApiKey: string; zenoProjectId?: string; zenoApiUrl?: string }

let cachedConfig: { at: number; value: WorkerConfig } | undefined

/** Secrets come from Vault (public.get_worker_config); env vars override when set. */
async function loadConfig(db: SupabaseClient): Promise<WorkerConfig> {
  if (cachedConfig && Date.now() - cachedConfig.at < 60_000) return cachedConfig.value
  const { data, error } = await db.rpc('get_worker_config')
  if (error) throw new Error(`Could not load worker config: ${error.message}`)
  const vault = (data ?? {}) as Record<string, string>
  const value: WorkerConfig = {
    workerSecret: Deno.env.get('WORKER_SECRET') || vault.zeno_worker_secret || '',
    zenoApiKey: Deno.env.get('ZENO_API_KEY') || vault.zeno_api_key || '',
    zenoProjectId: Deno.env.get('ZENO_PROJECT_ID') || vault.zeno_project_id || undefined,
    zenoApiUrl: Deno.env.get('ZENO_API_URL') || vault.zeno_api_url || undefined,
  }
  cachedConfig = { at: Date.now(), value }
  return value
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

function errorText(e: unknown) {
  if (e instanceof ZenoError) return `Zeno: ${e.message}${e.hint ? ` (${e.hint})` : ''}`
  return e instanceof Error ? e.message : String(e)
}

async function setEpisode(db: SupabaseClient, id: string, patch: Record<string, unknown>) {
  const { error } = await db.from('episodes').update(patch).eq('id', id)
  if (error) console.error('episode update failed', id, error.message)
}

async function ingest(db: SupabaseClient, zeno: ZenoClient, episodeId: string) {
  const { data: ep, error } = await db.from('episodes').select(EPISODE_SELECT).eq('id', episodeId).single<EpisodeRow>()
  if (error || !ep) throw new Error(`Episode ${episodeId} not found`)
  if (ep.status !== 'uploading' || !ep.storage_path || !ep.shows) {
    console.log('ingest skipped', episodeId, ep.status)
    return
  }

  try {
    const { data: signed, error: signErr } = await db.storage.from(BUCKET).createSignedUrl(ep.storage_path, 600)
    if (signErr || !signed) throw new Error(`Could not read uploaded file: ${signErr?.message}`)
    const src = await fetch(signed.signedUrl)
    if (!src.ok || !src.body) throw new Error(`Could not read uploaded file (${src.status})`)

    const size = Number(src.headers.get('content-length')) || undefined
    const contentType = src.headers.get('content-type') || 'audio/mpeg'
    const fileName = ep.storage_path.split('/').pop() || 'episode.mp3'

    const task = await zeno.uploadEpisodeStream(ep.shows.zeno_podcast_key, ep.zeno_episode_key, {
      stream: src.body,
      fileName,
      contentType,
      size,
    })
    await setEpisode(db, ep.id, {
      status: 'processing',
      zeno_upload_task_id: task.task_id,
      progress: task.progress ?? 0,
      error: null,
    })
  } catch (e) {
    console.error('ingest failed', episodeId, e)
    await setEpisode(db, ep.id, { status: 'failed', error: errorText(e) })
  }
}

async function finishReady(db: SupabaseClient, zeno: ZenoClient, ep: EpisodeRow) {
  const info = await zeno.getEpisode(ep.shows!.zeno_podcast_key, ep.zeno_episode_key)
  await setEpisode(db, ep.id, {
    status: info.published ? 'published' : 'ready',
    progress: 100,
    duration_sec: info.duration ?? null,
    audio_url: info.file_url ?? null,
    storage_path: null,
    error: null,
  })
  if (ep.storage_path) {
    const { error } = await db.storage.from(BUCKET).remove([ep.storage_path])
    if (error) console.warn('temp file cleanup failed', ep.storage_path, error.message)
  }
}

async function syncOne(db: SupabaseClient, zeno: ZenoClient, ep: EpisodeRow) {
  if (!ep.shows) return
  if (ep.status === 'uploading') {
    const ageMin = (Date.now() - new Date(ep.updated_at).getTime()) / 60000
    if (ageMin > STUCK_UPLOAD_MINUTES) {
      await setEpisode(db, ep.id, { status: 'failed', error: 'Sending the file to Zeno timed out. Retry the upload.' })
    }
    return
  }
  if (ep.status !== 'processing') return

  try {
    if (!ep.zeno_upload_task_id) {
      // No task to follow: ask Zeno directly.
      const info = await zeno.getEpisode(ep.shows.zeno_podcast_key, ep.zeno_episode_key)
      if (info.file_url) await finishReady(db, zeno, ep)
      return
    }
    const task = await zeno.getUploadTask(ep.zeno_upload_task_id)
    const outcome = uploadTaskOutcome(task)
    if (outcome === 'done') await finishReady(db, zeno, ep)
    else if (outcome === 'failed') await setEpisode(db, ep.id, { status: 'failed', error: `Zeno could not process the audio (${task.status})` })
    else await setEpisode(db, ep.id, { progress: Math.max(0, Math.min(99, task.progress ?? 0)) })
  } catch (e) {
    console.error('sync failed', ep.id, e)
    // Transient errors leave the row as is; the next run retries.
    if (e instanceof ZenoError && e.status === 404) {
      await setEpisode(db, ep.id, { status: 'failed', error: errorText(e) })
    }
  }
}

async function sync(db: SupabaseClient, zeno: ZenoClient, episodeId?: string) {
  let q = db.from('episodes').select(EPISODE_SELECT).in('status', ['uploading', 'processing']).limit(50)
  if (episodeId) q = q.eq('id', episodeId)
  const { data, error } = await q.returns<EpisodeRow[]>()
  if (error) throw error
  for (const ep of data ?? []) await syncOne(db, zeno, ep)
  return data?.length ?? 0
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const config = await loadConfig(db)

  const secret = req.headers.get('x-worker-secret') ?? ''
  if (!config.workerSecret || !timingSafeEqual(secret, config.workerSecret)) return json({ error: 'unauthorized' }, 401)

  let body: { action?: string; episodeId?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid json' }, 400)
  }

  if (!config.zenoApiKey) return json({ error: 'Zeno API key not configured (npm run sync:secrets)' }, 503)
  const zeno = createZenoClient({
    apiKey: config.zenoApiKey,
    baseUrl: config.zenoApiUrl,
    projectId: config.zenoProjectId,
  })

  if (body.action === 'ingest' && body.episodeId) {
    // Streaming a long file can outlast the caller's patience: finish in background.
    const work = ingest(db, zeno, body.episodeId)
    const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime
    if (rt?.waitUntil) {
      rt.waitUntil(work)
      return json({ accepted: true }, 202)
    }
    await work
    return json({ done: true })
  }

  if (body.action === 'sync') {
    return json({ checked: await sync(db, zeno, body.episodeId) })
  }

  return json({ error: 'unknown action' }, 400)
})
