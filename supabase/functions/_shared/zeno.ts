/**
 * Zeno podcast REST client.
 *
 * Shared by the Next.js server (Node) and the zeno-worker Edge Function (Deno),
 * so it must stay dependency-free: only fetch, FormData, Blob and URL.
 *
 * API docs: https://podcast-mcp.zenomedia.com/swagger-ui/index.html
 * Auth:     `x-api-key` header (a project key made at
 *           https://podcast-mcp.zenomedia.com/api-key). Publishing and deleting
 *           need a full-access key.
 */

export const ZENO_DEFAULT_BASE_URL = 'https://podcast-mcp.zenomedia.com/api/v1'

export interface ZenoConfig {
  apiKey: string
  baseUrl?: string
  /** Only needed when the key's user can reach several projects. */
  projectId?: string | number
  fetch?: typeof fetch
  /** Retries for idempotent requests (GET/PUT/DELETE) on 429/5xx. Default 2. */
  retries?: number
}

export interface ZenoPodcast {
  key?: string
  title: string
  coverArtUrl?: string
  summary?: string
  description: string
  author?: string
  ownerName: string
  ownerEmail: string
  categories?: string[]
  language: string
  link?: string
  explicit?: boolean
  rssFeed?: string
  interviewPodcastKey?: string
}

export interface ZenoEpisode {
  podcast?: string
  key?: string
  explicit?: boolean
  published?: boolean
  /** Seconds. */
  duration?: number
  size?: number
  author?: string
  image?: string
  link?: string
  title?: string
  subtitle?: string
  summary?: string
  description?: string
  publish_date?: string
  upload_status?: string
  file_url?: string
}

export interface ZenoUploadTask {
  status: string
  status_url?: string
  task_id: string
  progress?: number
}

export type ZenoPlatformKey =
  | 'amazonMusic'
  | 'applePodcasts'
  | 'castbox'
  | 'deezer'
  | 'podcastIndex'
  | 'podchaser'
  | 'spotify'

export interface ZenoDistributionPlatform {
  platformKey: ZenoPlatformKey
  url?: string
}

export interface ZenoStatsRow {
  episodeKey?: string
  episodeName?: string
  podcastKey?: string
  podcastName?: string
  downloads?: number
  uniqueListeners?: number
  totalDuration?: number
  streamedDuration?: number
  downloadsPerListener?: number
  downloadPercentage?: number
  date?: string
}

export interface ZenoPeriodStats {
  summaryStats?: ZenoStatsRow
  periodDateStats?: ZenoStatsRow[]
  episodeDateStats?: ZenoStatsRow[]
}

export interface ZenoStationLimit {
  maxStations: number | null
  stations: number
  remaining: number | null
  paidSlots?: number
}

export interface ZenoStationInput {
  name: string
  /** 0=Various, 30=Music, 31=News/Talk, 32=Sports, 33=Religious, 36=Children, 37=Comedy, 38=General, 39=College */
  genreId: number
  /** A country name from listStationCountries, e.g. "United States of America". */
  country: string
  logoBase64?: string
  logoMimeType?: string
}

export interface ZenoStreamEndpoint {
  stationKey?: string
  name?: string
  streamUrl?: string
  pageUrl?: string
  suspended?: boolean
  message?: string
}

export interface ZenoAutoDjTask {
  status: string
  progress?: number
  task_id?: string
  /** Track metadata once processed; `reference` identifies it in the playlist. */
  data?: { reference?: string; title?: string; duration?: number; [k: string]: unknown } | null
  error?: string
  message?: string
}

export interface ZenoCurrentTrack {
  onAir: boolean
  reference?: string
  track?: { reference?: string; title?: string; artist?: string; album?: string; duration?: number } | null
}

export interface ZenoStreamFile {
  stream: ReadableStream<Uint8Array>
  fileName: string
  contentType: string
  size?: number
}

export class ZenoError extends Error {
  readonly status: number
  readonly code?: string
  readonly hint?: string

  constructor(status: number, message: string, code?: string, hint?: string) {
    super(message)
    this.name = 'ZenoError'
    this.status = status
    this.code = code
    this.hint = hint
  }
}

/** Upload-task statuses Zeno reports once the work is over (podcast and AutoDJ tasks). */
export function uploadTaskOutcome(task: Pick<ZenoUploadTask, 'status'>): 'done' | 'failed' | 'running' {
  const s = (task.status || '').toLowerCase()
  if (['success', 'succeeded', 'completed', 'complete', 'done', 'finished', 'ready'].includes(s)) return 'done'
  if (['failure', 'failed', 'error', 'errored', 'cancelled', 'canceled', 'revoked'].includes(s)) return 'failed'
  return 'running'
}

/**
 * Zeno answers several create/upload calls with a bare string whose shape
 * varies: a key, a JSON-encoded string, or a JSON object. Normalise it.
 */
export function parseLooseResponse(text: string): unknown {
  const trimmed = text.trim()
  if (!trimmed) return ''
  try {
    return JSON.parse(trimmed)
  } catch {
    return trimmed
  }
}

export function extractKey(body: unknown, ...fields: string[]): string | undefined {
  if (typeof body === 'string') return body || undefined
  if (body && typeof body === 'object') {
    const rec = body as Record<string, unknown>
    for (const f of [...fields, 'key', 'id']) {
      const v = rec[f]
      if (typeof v === 'string' && v) return v
      if (typeof v === 'number') return String(v)
    }
  }
  return undefined
}

/** Zeno dates look like "2026-12-07 13:53:04" and are UTC. */
export function parseZenoDate(value: string | undefined | null): Date | undefined {
  if (!value) return undefined
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? value.replace(' ', 'T') + 'Z' : value
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? undefined : d
}

export function formatZenoDate(date: Date): string {
  return date.toISOString().slice(0, 19).replace('T', ' ')
}

function jsonPart(value: unknown): Blob {
  return new Blob([JSON.stringify(value)], { type: 'application/json' })
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function toUploadTask(res: unknown): ZenoUploadTask {
  if (res && typeof res === 'object') {
    const r = res as Partial<ZenoUploadTask> & { taskId?: string }
    const taskId = r.task_id || r.taskId
    if (taskId) return { status: r.status || 'pending', status_url: r.status_url, task_id: taskId, progress: r.progress }
  }
  const taskId = extractKey(res, 'task_id', 'taskId')
  if (!taskId) throw new ZenoError(502, 'Zeno did not return an upload task id')
  return { status: 'pending', task_id: taskId }
}

export function createZenoClient(config: ZenoConfig) {
  if (!config.apiKey) throw new Error('Zeno API key is missing (ZENO_API_KEY)')
  const baseUrl = (config.baseUrl || ZENO_DEFAULT_BASE_URL).replace(/\/+$/, '')
  const doFetch = config.fetch ?? fetch
  const retries = config.retries ?? 2

  async function request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    opts: {
      query?: Record<string, string | number | undefined>
      json?: unknown
      form?: FormData
      headers?: Record<string, string>
    } = {},
  ): Promise<T> {
    const url = new URL(baseUrl + path)
    for (const [k, v] of Object.entries(opts.query ?? {})) {
      if (v !== undefined && v !== '') url.searchParams.set(k, String(v))
    }
    const headers: Record<string, string> = { 'x-api-key': config.apiKey, accept: 'application/json, */*' }
    if (config.projectId !== undefined) headers['X-Project-Id'] = String(config.projectId)
    Object.assign(headers, opts.headers)
    let body: BodyInit | undefined
    if (opts.form) body = opts.form
    else if (opts.json !== undefined) {
      headers['content-type'] = 'application/json'
      body = JSON.stringify(opts.json)
    }

    // POST is not idempotent on Zeno's REST API: never retry it.
    const maxAttempts = method === 'POST' ? 1 : retries + 1
    for (let attempt = 1; ; attempt++) {
      const res = await doFetch(url, { method, headers, body })
      const text = await res.text()
      if (res.ok) return parseLooseResponse(text) as T

      const retryable = res.status === 429 || res.status >= 500
      if (retryable && attempt < maxAttempts) {
        await sleep(500 * 2 ** (attempt - 1))
        continue
      }
      const parsed = parseLooseResponse(text) as { error?: { code?: string; message?: string; hint?: string }; message?: string }
      const err = parsed && typeof parsed === 'object' ? parsed.error : undefined
      const message =
        err?.message || (parsed && typeof parsed === 'object' ? parsed.message : undefined) ||
        (typeof parsed === 'string' && parsed) || `Zeno ${method} ${path} failed (${res.status})`
      throw new ZenoError(res.status, message, err?.code, err?.hint)
    }
  }

  const enc = encodeURIComponent

  /**
   * POSTs one file as multipart/form-data (field "file") without buffering it:
   * the multipart body is built by hand around the source stream.
   */
  async function streamMultipart(path: string, file: ZenoStreamFile, fields: Record<string, string> = {}): Promise<unknown> {
    const boundary = '----zenopodcast' + crypto.randomUUID().replace(/-/g, '')
    const te = new TextEncoder()
    const safeName = file.fileName.replace(/["\r\n]/g, '_')
    let prefix = ''
    for (const [k, v] of Object.entries(fields)) {
      prefix += `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`
    }
    const head = te.encode(
      prefix +
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${safeName}"\r\n` +
        `Content-Type: ${file.contentType}\r\n\r\n`,
    )
    const tail = te.encode(`\r\n--${boundary}--\r\n`)
    const reader = file.stream.getReader()
    let sentHead = false
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (!sentHead) {
          sentHead = true
          controller.enqueue(head)
          return
        }
        const { done, value } = await reader.read()
        if (done) {
          controller.enqueue(tail)
          controller.close()
        } else controller.enqueue(value)
      },
      cancel(reason) {
        return reader.cancel(reason)
      },
    })
    const headers: Record<string, string> = {
      'x-api-key': config.apiKey,
      accept: 'application/json, */*',
      'content-type': `multipart/form-data; boundary=${boundary}`,
    }
    if (config.projectId !== undefined) headers['X-Project-Id'] = String(config.projectId)
    if (file.size !== undefined) headers['content-length'] = String(head.length + file.size + tail.length)

    const res = await doFetch(baseUrl + path, { method: 'POST', headers, body, duplex: 'half' } as RequestInit)
    const parsed = parseLooseResponse(await res.text())
    if (!res.ok) {
      const err = parsed && typeof parsed === 'object' ? (parsed as { error?: { code?: string; message?: string; hint?: string } }).error : undefined
      throw new ZenoError(res.status, err?.message || (typeof parsed === 'string' && parsed) || `Zeno upload failed (${res.status})`, err?.code, err?.hint)
    }
    return parsed
  }

  /**
   * Zeno's destructive calls are two-step: the first call changes nothing and
   * answers with a confirmationToken; the same call with the token does it.
   * Only for actions this server decided to take itself.
   */
  async function confirmed<T>(method: 'DELETE' | 'POST' | 'PUT', path: string, query?: Record<string, string>): Promise<T> {
    const preview = await request<{ confirmationToken?: string } & Record<string, unknown>>(method, path, { query })
    const token = preview && typeof preview === 'object' ? preview.confirmationToken : undefined
    if (!token) return preview as T
    return request<T>(method, path, { query, headers: { 'X-Confirmation-Token': token } })
  }

  return {
    // ----------------------------------------------------------- podcasts
    listPodcasts: (limit = 100, offset = 0) =>
      request<ZenoPodcast[]>('GET', '/podcasts', { query: { limit, offset } }),

    getPodcast: (podcastKey: string) => request<ZenoPodcast>('GET', `/podcasts/${enc(podcastKey)}`),

    /** Creates a podcast. Zeno requires cover art. Returns the new podcast key. */
    async createPodcast(podcast: ZenoPodcast, logo: Blob, logoName = 'cover.jpg'): Promise<string> {
      const form = new FormData()
      form.append('podcast', jsonPart(podcast))
      form.append('logo', logo, logoName)
      const res = await request<unknown>('POST', '/podcasts', { form })
      const key = extractKey(res, 'podcastKey')
      if (!key) throw new ZenoError(502, 'Zeno did not return a podcast key')
      return key
    },

    updatePodcast(podcastKey: string, podcast: ZenoPodcast, logo?: Blob, logoName = 'cover.jpg') {
      const form = new FormData()
      form.append('podcast', jsonPart(podcast))
      if (logo) form.append('logo', logo, logoName)
      return request<unknown>('PUT', `/podcasts/${enc(podcastKey)}`, { form })
    },

    deletePodcast: (podcastKey: string) => request<unknown>('DELETE', `/podcasts/${enc(podcastKey)}`),

    async getRssFeedUrl(podcastKey: string): Promise<string | undefined> {
      const res = await request<{ rssFeed?: string }>('GET', `/podcasts/${enc(podcastKey)}/rss-feed`)
      return res?.rssFeed || undefined
    },

    // ----------------------------------------------------------- episodes
    listEpisodes: (podcastKey: string, limit = 100, offset = 0) =>
      request<ZenoEpisode[]>('GET', `/podcasts/${enc(podcastKey)}/episodes`, { query: { limit, offset } }),

    getEpisode: (podcastKey: string, episodeKey: string) =>
      request<ZenoEpisode>('GET', `/podcasts/${enc(podcastKey)}/episodes/${enc(episodeKey)}`),

    /** Creates an unpublished draft. Returns the new episode key. */
    async createEpisode(podcastKey: string, episode: ZenoEpisode, image?: Blob, imageName = 'episode.jpg'): Promise<string> {
      const form = new FormData()
      form.append('episode', jsonPart({ ...episode, published: false }))
      if (image) form.append('logo', image, imageName)
      const res = await request<unknown>('POST', `/podcasts/${enc(podcastKey)}/episodes`, { form })
      const key = extractKey(res, 'episodeKey')
      if (!key) throw new ZenoError(502, 'Zeno did not return an episode key')
      return key
    },

    /** Fields left out keep their value. Cannot change published state. */
    updateEpisode(podcastKey: string, episodeKey: string, episode: ZenoEpisode, image?: Blob, imageName = 'episode.jpg') {
      const { published: _ignored, ...rest } = episode
      void _ignored
      const form = new FormData()
      form.append('episode', jsonPart(rest))
      if (image) form.append('logo', image, imageName)
      return request<unknown>('PUT', `/podcasts/${enc(podcastKey)}/episodes/${enc(episodeKey)}`, { form })
    },

    /** Sends the audio file. Returns the upload task (poll with getUploadTask). */
    async uploadEpisodeFile(podcastKey: string, episodeKey: string, file: Blob, fileName: string): Promise<ZenoUploadTask> {
      const form = new FormData()
      form.append('file', file, fileName)
      const res = await request<unknown>('POST', `/podcasts/${enc(podcastKey)}/episodes/${enc(episodeKey)}/upload`, { form })
      return toUploadTask(res)
    },

    /**
     * Same as uploadEpisodeFile, but streams the audio instead of holding it in
     * memory (Edge Functions have ~256 MB).
     */
    uploadEpisodeStream: (podcastKey: string, episodeKey: string, file: ZenoStreamFile): Promise<ZenoUploadTask> =>
      streamMultipart(`/podcasts/${enc(podcastKey)}/episodes/${enc(episodeKey)}/upload`, file).then(toUploadTask),

    getUploadTask: (taskId: string) => request<ZenoUploadTask>('GET', `/podcasts/upload-tasks/${enc(taskId)}`),

    publishEpisode: (podcastKey: string, episodeKey: string) =>
      request<unknown>('PUT', `/podcasts/${enc(podcastKey)}/episodes/${enc(episodeKey)}/publish`),

    unpublishEpisode: (podcastKey: string, episodeKey: string) =>
      request<unknown>('PUT', `/podcasts/${enc(podcastKey)}/episodes/${enc(episodeKey)}/unpublish`),

    deleteEpisode: (podcastKey: string, episodeKey: string) =>
      request<unknown>('DELETE', `/podcasts/${enc(podcastKey)}/episodes/${enc(episodeKey)}`),

    // ----------------------------------------------------------- distribution
    listDistributionPlatforms: (podcastKey: string) =>
      request<ZenoDistributionPlatform[]>('GET', `/podcasts/${enc(podcastKey)}/distributionPlatforms`),

    updateDistributionPlatform: (podcastKey: string, platform: ZenoDistributionPlatform) =>
      request<ZenoDistributionPlatform>('PUT', `/podcasts/${enc(podcastKey)}/distributionPlatforms`, { json: platform }),

    // ----------------------------------------------------------- stats
    /** Dates are YYYY-MM-DD. */
    getStatsPeriod: (fromDate: string, toDate: string, podcastKeys?: string[]) =>
      request<ZenoPeriodStats>('GET', '/accounts/stats/podcast/period', {
        query: { from_date: fromDate, to_date: toDate, podcast_keys: podcastKeys?.join(',') },
      }),

    // ----------------------------------------------------------- radio stations
    getStationLimit: () => request<ZenoStationLimit>('GET', '/stations/limit'),

    async listStationCountries(): Promise<string[]> {
      const res = await request<Array<{ name?: string } | string>>('GET', '/stations/countries')
      return (Array.isArray(res) ? res : []).map((c) => (typeof c === 'string' ? c : c?.name || '')).filter(Boolean)
    },

    /** Creates a station. Returns its key. */
    async createStation(station: ZenoStationInput, idempotencyKey?: string): Promise<string> {
      const res = await request<unknown>('POST', '/stations', {
        json: station,
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
      })
      const key = extractKey(res, 'stationKey')
      if (!key) throw new ZenoError(502, 'Zeno did not return a station key')
      return key
    },

    deleteStation: (stationKey: string) => confirmed<unknown>('DELETE', `/stations/${enc(stationKey)}`),

    getStreamEndpoint: (stationKey: string) =>
      request<ZenoStreamEndpoint>('GET', `/stations/${enc(stationKey)}/stream-endpoint`),

    setAutoDjShuffle: (stationKey: string, shuffle: boolean) =>
      request<unknown>('PUT', `/stations/${enc(stationKey)}/autodj/shuffle`, { json: { shuffle } }),

    async getAutoDjMaxTracks(stationKey: string): Promise<number | null> {
      const res = await request<unknown>('GET', `/stations/${enc(stationKey)}/autodj/max-tracks`)
      if (typeof res === 'number') return res
      if (res && typeof res === 'object') {
        for (const v of Object.values(res as Record<string, unknown>)) if (typeof v === 'number') return v
      }
      return null
    },

    /** Streams an audio file into the AutoDJ library. Poll with getAutoDjUploadTask. */
    uploadAutoDjTrackStream: (stationKey: string, file: ZenoStreamFile): Promise<ZenoUploadTask> =>
      streamMultipart(`/stations/${enc(stationKey)}/autodj/tracks`, file, {
        fileName: file.fileName,
        fileMimeType: file.contentType,
      }).then(toUploadTask),

    getAutoDjUploadTask: (taskId: string) => request<ZenoAutoDjTask>('GET', `/autodj/upload-tasks/${enc(taskId)}`),

    getAutoDjCurrentTrack: (stationKey: string) =>
      request<ZenoCurrentTrack>('GET', `/stations/${enc(stationKey)}/autodj/current-track`),

    /** Sets a track's metadata (what players show while it plays). */
    updateAutoDjTrack: (stationKey: string, reference: string, meta: { title?: string; artist?: string; album?: string }) =>
      request<unknown>('PUT', `/stations/${enc(stationKey)}/autodj/tracks/${enc(reference)}`, { json: meta }),

    /** Restarts the AutoDJ: a new station only starts playing its playlist after this. Interrupts listeners briefly. */
    restartAutoDj: (stationKey: string) => confirmed<unknown>('POST', `/stations/${enc(stationKey)}/autodj/restart`),

    deleteAutoDjTracks: (stationKey: string, references: string[]) =>
      confirmed<unknown>('DELETE', `/stations/${enc(stationKey)}/autodj/tracks`, { references: references.join(',') }),
  }
}

export type ZenoClient = ReturnType<typeof createZenoClient>
