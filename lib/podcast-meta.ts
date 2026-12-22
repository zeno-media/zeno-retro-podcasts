/** Apple Podcasts top-level categories (what directories accept). */
export const CATEGORIES = [
  'Arts',
  'Business',
  'Comedy',
  'Education',
  'Fiction',
  'Government',
  'Health & Fitness',
  'History',
  'Kids & Family',
  'Leisure',
  'Music',
  'News',
  'Religion & Spirituality',
  'Science',
  'Society & Culture',
  'Sports',
  'Technology',
  'True Crime',
  'TV & Film',
] as const

export const LANGUAGES: { code: string; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'it', label: 'Italian' },
  { code: 'he', label: 'Hebrew' },
  { code: 'ar', label: 'Arabic' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ja', label: 'Japanese' },
  { code: 'zh', label: 'Chinese' },
]

export const PLATFORMS = [
  { key: 'applePodcasts', label: 'Apple Podcasts', submitUrl: 'https://podcastsconnect.apple.com/' },
  { key: 'spotify', label: 'Spotify', submitUrl: 'https://creators.spotify.com/' },
  { key: 'amazonMusic', label: 'Amazon Music', submitUrl: 'https://podcasters.amazon.com/' },
  { key: 'podcastIndex', label: 'Podcast Index', submitUrl: 'https://podcastindex.org/add' },
  { key: 'castbox', label: 'Castbox', submitUrl: 'https://castbox.fm/creator' },
  { key: 'deezer', label: 'Deezer', submitUrl: 'https://podcasters.deezer.com/' },
  { key: 'podchaser', label: 'Podchaser', submitUrl: 'https://www.podchaser.com/creators' },
] as const

export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '')
}

export function formatDuration(sec: number | null | undefined): string {
  if (!sec || sec < 0) return '—'
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

const AUDIO_EXT: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/ogg': 'ogg',
  'audio/flac': 'flac',
}

export const ACCEPTED_AUDIO = Object.keys(AUDIO_EXT)
export const MAX_AUDIO_BYTES = 500 * 1024 * 1024

export function audioExtension(contentType: string, fileName?: string): string | undefined {
  const byType = AUDIO_EXT[contentType.toLowerCase()]
  if (byType) return byType
  const ext = fileName?.split('.').pop()?.toLowerCase()
  return ext && Object.values(AUDIO_EXT).includes(ext) ? ext : undefined
}
