export type EpisodeStatus =
  | 'draft'
  | 'uploading'
  | 'processing'
  | 'ready'
  | 'published'
  | 'unpublished'
  | 'failed'

export interface Show {
  id: string
  owner_id: string
  zeno_podcast_key: string
  slug: string
  title: string
  description: string
  author: string
  category: string | null
  language: string
  explicit: boolean
  cover_url: string | null
  rss_url: string | null
  created_at: string
  updated_at: string
}

export interface Episode {
  id: string
  show_id: string
  zeno_episode_key: string
  title: string
  description: string
  season: number | null
  episode_number: number | null
  explicit: boolean
  duration_sec: number | null
  audio_url: string | null
  status: EpisodeStatus
  progress: number
  zeno_upload_task_id: string | null
  storage_path: string | null
  error: string | null
  published_at: string | null
  created_at: string
  updated_at: string
}

export const PENDING_STATUSES: EpisodeStatus[] = ['uploading', 'processing']
