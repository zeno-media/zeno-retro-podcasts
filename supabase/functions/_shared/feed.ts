/**
 * Minimal podcast RSS reader for the radio feature.
 *
 * Shared by the zeno-worker Edge Function (Deno) and the Zeno Radio app (a copy
 * lives in its lib/feed.ts), so it stays dependency-free: fetch + regex.
 * It only needs what a radio station needs: show title/cover and each item's
 * guid, title and audio enclosure.
 */

export interface FeedItem {
  guid: string
  title: string
  audioUrl: string
  audioType?: string
  /** Bytes, when the feed says. */
  size?: number
  publishedAt?: string
}

export interface Feed {
  title: string
  description: string
  coverUrl?: string
  items: FeedItem[]
}

export const FEED_MAX_BYTES = 5 * 1024 * 1024
export const FEED_TIMEOUT_MS = 10_000

export class FeedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FeedError'
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decodeXml(raw: string): string {
  const cdata = raw.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/)
  const text = cdata ? cdata[1] : raw
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .trim()
}

function tag(xml: string, name: string): string | undefined {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i')
  const m = xml.match(re)
  return m ? decodeXml(m[1]) : undefined
}

function attr(xml: string, name: string, attribute: string): string | undefined {
  const el = xml.match(new RegExp(`<${name}\\s[^>]*>`, 'i'))?.[0]
  if (!el) return undefined
  const m = el.match(new RegExp(`\\s${attribute}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'))
  const v = m ? (m[2] ?? m[3]) : undefined
  return v !== undefined ? decodeXml(v) : undefined
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Parses an RSS 2.0 podcast feed. Items without an audio enclosure are skipped. */
export function parseFeed(xml: string): Feed {
  if (!/<rss[\s>]/i.test(xml) || !/<channel[\s>]/i.test(xml)) throw new FeedError('That URL is not a podcast RSS feed')
  const firstItem = xml.search(/<item[\s>]/i)
  const channelHead = firstItem === -1 ? xml : xml.slice(0, firstItem)

  const items: FeedItem[] = []
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const item = m[0]
    const audioUrl = attr(item, 'enclosure', 'url')
    if (!audioUrl || !/^https?:\/\//i.test(audioUrl)) continue
    const audioType = attr(item, 'enclosure', 'type')
    if (audioType && !/^audio\//i.test(audioType)) continue
    const length = Number(attr(item, 'enclosure', 'length'))
    const title = tag(item, 'title') || 'Untitled episode'
    items.push({
      guid: (tag(item, 'guid') || audioUrl).slice(0, 500),
      title: stripHtml(title).slice(0, 200),
      audioUrl,
      audioType,
      size: Number.isFinite(length) && length > 0 ? length : undefined,
      publishedAt: tag(item, 'pubDate'),
    })
  }

  return {
    title: stripHtml(tag(channelHead, 'title') || 'Untitled podcast').slice(0, 200),
    description: stripHtml(tag(channelHead, 'itunes:summary') || tag(channelHead, 'description') || '').slice(0, 2000),
    coverUrl: attr(channelHead, 'itunes:image', 'href') || tag(tag(channelHead, 'image') ?? '', 'url'),
    items,
  }
}

/** Only public https URLs; rejects obvious local/private hosts. */
export function assertPublicHttpsUrl(value: string): URL {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    throw new FeedError('Enter a full feed URL, starting with https://')
  }
  if (url.protocol !== 'https:') throw new FeedError('The feed URL must start with https://')
  const host = url.hostname.toLowerCase()
  if (
    host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host.startsWith('[') || /^\d+$/.test(host)
  ) {
    throw new FeedError('That feed URL points to a private address')
  }
  return url
}

/** Fetches and parses a feed: https only, 10 s timeout, 5 MB cap. */
export async function fetchFeed(value: string, doFetch: typeof fetch = fetch): Promise<Feed> {
  const url = assertPublicHttpsUrl(value)
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FEED_TIMEOUT_MS)
  try {
    const res = await doFetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: { accept: 'application/rss+xml, application/xml, text/xml, */*', 'user-agent': 'ZenoPodcastToRadio/1.0' },
    })
    if (!res.ok || !res.body) throw new FeedError(`The feed answered ${res.status}`)
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    for (;;) {
      const { done, value: chunk } = await reader.read()
      if (done) break
      total += chunk.length
      if (total > FEED_MAX_BYTES) {
        await reader.cancel()
        throw new FeedError('The feed is larger than 5 MB')
      }
      chunks.push(chunk)
    }
    const bytes = new Uint8Array(total)
    let off = 0
    for (const c of chunks) {
      bytes.set(c, off)
      off += c.length
    }
    return parseFeed(new TextDecoder().decode(bytes))
  } catch (e) {
    if (e instanceof FeedError) throw e
    if ((e as Error)?.name === 'AbortError') throw new FeedError('The feed took too long to answer')
    throw new FeedError('Could not read that feed')
  } finally {
    clearTimeout(timer)
  }
}
