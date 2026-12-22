import { describe, expect, it, vi } from 'vitest'
import {
  createZenoClient,
  extractKey,
  formatZenoDate,
  parseLooseResponse,
  parseZenoDate,
  uploadTaskOutcome,
  ZenoError,
} from '@/supabase/functions/_shared/zeno'

function mockFetch(...responses: Array<{ status?: number; body?: unknown }>) {
  const calls: { url: string; init: RequestInit }[] = []
  const fn = vi.fn(async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} })
    const r = responses[Math.min(calls.length - 1, responses.length - 1)]
    const body = typeof r.body === 'string' ? r.body : JSON.stringify(r.body ?? '')
    return new Response(body, { status: r.status ?? 200 })
  })
  return { fn: fn as unknown as typeof fetch, calls }
}

describe('response parsing', () => {
  it('handles bare keys, JSON strings and objects', () => {
    expect(extractKey(parseLooseResponse('abc123'))).toBe('abc123')
    expect(extractKey(parseLooseResponse('"abc123"'))).toBe('abc123')
    expect(extractKey(parseLooseResponse('{"podcastKey":"k1"}'), 'podcastKey')).toBe('k1')
    expect(extractKey(parseLooseResponse('{"key":"k2"}'))).toBe('k2')
    expect(extractKey(parseLooseResponse(''))).toBeUndefined()
  })

  it('reads and writes Zeno dates as UTC', () => {
    expect(parseZenoDate('2026-12-07 13:53:04')?.toISOString()).toBe('2026-12-07T13:53:04.000Z')
    expect(parseZenoDate('2026-12-07T13:53:04Z')?.toISOString()).toBe('2026-12-07T13:53:04.000Z')
    expect(parseZenoDate('nonsense')).toBeUndefined()
    expect(parseZenoDate(undefined)).toBeUndefined()
    expect(formatZenoDate(new Date('2026-12-07T15:04:05.678Z'))).toBe('2026-12-07 15:04:05')
  })

  it('classifies upload task statuses', () => {
    expect(uploadTaskOutcome({ status: 'SUCCESS' })).toBe('done')
    expect(uploadTaskOutcome({ status: 'completed' })).toBe('done')
    expect(uploadTaskOutcome({ status: 'FAILURE' })).toBe('failed')
    expect(uploadTaskOutcome({ status: 'PROGRESS' })).toBe('running')
    expect(uploadTaskOutcome({ status: '' })).toBe('running')
  })
})

describe('createZenoClient', () => {
  it('sends the api key and builds URLs', async () => {
    const { fn, calls } = mockFetch({ body: [{ key: 'e1', title: 'Ep' }] })
    const z = createZenoClient({ apiKey: 'secret', fetch: fn, projectId: 23 })
    await z.listEpisodes('pod/1', 5, 10)
    expect(calls[0].url).toBe('https://podcast-mcp.zenomedia.com/api/v1/podcasts/pod%2F1/episodes?limit=5&offset=10')
    const headers = calls[0].init.headers as Record<string, string>
    expect(headers['x-api-key']).toBe('secret')
    expect(headers['X-Project-Id']).toBe('23')
  })

  it('creates a podcast as multipart with a JSON part and returns the key', async () => {
    const { fn, calls } = mockFetch({ body: 'newPodcastKey' })
    const z = createZenoClient({ apiKey: 'k', fetch: fn })
    const key = await z.createPodcast(
      { title: 'T', description: 'D', ownerName: 'O', ownerEmail: 'o@example.com', language: 'en' },
      new Blob(['img'], { type: 'image/png' }),
      'cover.png',
    )
    expect(key).toBe('newPodcastKey')
    const form = calls[0].init.body as FormData
    const part = form.get('podcast') as Blob
    expect(part.type).toBe('application/json')
    expect(JSON.parse(await part.text()).title).toBe('T')
    expect((form.get('logo') as File).name).toBe('cover.png')
  })

  it('never sends published:true when creating an episode', async () => {
    const { fn, calls } = mockFetch({ body: '{"key":"ep1"}' })
    const z = createZenoClient({ apiKey: 'k', fetch: fn })
    expect(await z.createEpisode('p', { title: 'x', published: true })).toBe('ep1')
    const part = (calls[0].init.body as FormData).get('episode') as Blob
    expect(JSON.parse(await part.text()).published).toBe(false)
  })

  it('retries GET on 502 but not POST', async () => {
    const get = mockFetch({ status: 502, body: 'bad gateway' }, { body: { title: 'ok' } })
    const z1 = createZenoClient({ apiKey: 'k', fetch: get.fn })
    await expect(z1.getPodcast('p')).resolves.toEqual({ title: 'ok' })
    expect(get.calls).toHaveLength(2)

    const post = mockFetch({ status: 502, body: 'bad gateway' })
    const z2 = createZenoClient({ apiKey: 'k', fetch: post.fn })
    await expect(z2.createEpisode('p', { title: 'x' })).rejects.toBeInstanceOf(ZenoError)
    expect(post.calls).toHaveLength(1)
  })

  it('maps Zeno ToolError bodies', async () => {
    const { fn } = mockFetch({ status: 403, body: { error: { code: 'forbidden', message: 'No access', hint: 'Use a full key' } } })
    const z = createZenoClient({ apiKey: 'k', fetch: fn, retries: 0 })
    const err = await z.publishEpisode('p', 'e').catch((e) => e)
    expect(err).toBeInstanceOf(ZenoError)
    expect(err).toMatchObject({ status: 403, code: 'forbidden', message: 'No access', hint: 'Use a full key' })
  })

  it('streams uploads with a correct multipart body and content-length', async () => {
    const { fn, calls } = mockFetch({ body: { task_id: 't1', status: 'PENDING', progress: 0 } })
    const z = createZenoClient({ apiKey: 'k', fetch: fn })
    const audio = new TextEncoder().encode('AUDIO-BYTES')
    const task = await z.uploadEpisodeStream('p', 'e', {
      stream: new Blob([audio]).stream(),
      fileName: 'ep.mp3',
      contentType: 'audio/mpeg',
      size: audio.length,
    })
    expect(task.task_id).toBe('t1')
    const headers = calls[0].init.headers as Record<string, string>
    const body = await new Response(calls[0].init.body as ReadableStream).text()
    expect(Number(headers['content-length'])).toBe(new TextEncoder().encode(body).length)
    const boundary = headers['content-type'].split('boundary=')[1]
    expect(body.startsWith(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="ep.mp3"`)).toBe(true)
    expect(body).toContain('\r\n\r\nAUDIO-BYTES\r\n')
    expect(body.endsWith(`--${boundary}--\r\n`)).toBe(true)
  })
})

describe('radio stations', () => {
  it('creates a station with JSON and an idempotency key, and returns its key', async () => {
    const { fn, calls } = mockFetch({ body: { stationKey: 'st1', name: 'X Radio' } })
    const z = createZenoClient({ apiKey: 'k', fetch: fn })
    const key = await z.createStation({ name: 'X Radio', genreId: 31, country: 'United States of America' }, 'idem-1')
    expect(key).toBe('st1')
    expect(calls[0].url).toBe('https://podcast-mcp.zenomedia.com/api/v1/stations')
    const headers = calls[0].init.headers as Record<string, string>
    expect(headers['Idempotency-Key']).toBe('idem-1')
    expect(headers['content-type']).toBe('application/json')
    expect(JSON.parse(calls[0].init.body as string)).toMatchObject({ name: 'X Radio', genreId: 31 })
  })

  it('confirms destructive calls with the preview token', async () => {
    const { fn, calls } = mockFetch(
      { status: 202, body: { preview: 'Delete 1 track', confirmationToken: 'tok-9' } },
      { body: { deleted: ['r1'] } },
    )
    const z = createZenoClient({ apiKey: 'k', fetch: fn })
    await expect(z.deleteAutoDjTracks('st', ['r1', 'r2'])).resolves.toEqual({ deleted: ['r1'] })
    expect(calls).toHaveLength(2)
    expect(calls[0].url).toContain('/stations/st/autodj/tracks?references=r1%2Cr2')
    expect((calls[0].init.headers as Record<string, string>)['X-Confirmation-Token']).toBeUndefined()
    expect((calls[1].init.headers as Record<string, string>)['X-Confirmation-Token']).toBe('tok-9')
    expect(calls[1].init.method).toBe('DELETE')
  })

  it('streams AutoDJ uploads with name fields before the file', async () => {
    const { fn, calls } = mockFetch({ body: { task_id: 'adj1', status: 'PROCESSING' } })
    const z = createZenoClient({ apiKey: 'k', fetch: fn })
    const audio = new TextEncoder().encode('MP3')
    const task = await z.uploadAutoDjTrackStream('st', {
      stream: new Blob([audio]).stream(),
      fileName: 'Episode "One".mp3',
      contentType: 'audio/mpeg',
      size: audio.length,
    })
    expect(task.task_id).toBe('adj1')
    expect(calls[0].url).toBe('https://podcast-mcp.zenomedia.com/api/v1/stations/st/autodj/tracks')
    const headers = calls[0].init.headers as Record<string, string>
    const body = await new Response(calls[0].init.body as ReadableStream).text()
    expect(Number(headers['content-length'])).toBe(new TextEncoder().encode(body).length)
    expect(body.indexOf('name="fileName"')).toBeLessThan(body.indexOf('name="file";'))
    expect(body).toContain('filename="Episode _One_.mp3"')
    expect(body).toContain('\r\n\r\nMP3\r\n')
  })

  it('reads the AutoDJ track limit from a bare number or an object', async () => {
    const a = createZenoClient({ apiKey: 'k', fetch: mockFetch({ body: 25 }).fn })
    expect(await a.getAutoDjMaxTracks('st')).toBe(25)
    const b = createZenoClient({ apiKey: 'k', fetch: mockFetch({ body: { maxTracks: 10 } }).fn })
    expect(await b.getAutoDjMaxTracks('st')).toBe(10)
  })

  it('classifies AutoDJ task statuses', () => {
    expect(uploadTaskOutcome({ status: 'SUCCESS' })).toBe('done')
    expect(uploadTaskOutcome({ status: 'ERROR' })).toBe('failed')
    expect(uploadTaskOutcome({ status: 'PROCESSING' })).toBe('running')
  })
})

describe('AutoDJ restart', () => {
  it('restarts with the confirmation round-trip as POST', async () => {
    const { fn, calls } = mockFetch(
      { body: { status: 'confirmation_required', confirmationToken: 'abc' } },
      { body: { restarted: true } },
    )
    const z = createZenoClient({ apiKey: 'k', fetch: fn })
    await expect(z.restartAutoDj('st')).resolves.toEqual({ restarted: true })
    expect(calls.map((c) => c.init.method)).toEqual(['POST', 'POST'])
    expect(calls[1].url).toContain('/stations/st/autodj/restart')
    expect((calls[1].init.headers as Record<string, string>)['X-Confirmation-Token']).toBe('abc')
  })
})
