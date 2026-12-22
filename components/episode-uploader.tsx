'use client'
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileAudio, UploadCloud } from 'lucide-react'
import * as tus from 'tus-js-client'
import { api } from '@/lib/api-client'
import { createClient } from '@/lib/supabase/client'
import { ACCEPTED_AUDIO, audioExtension, MAX_AUDIO_BYTES } from '@/lib/podcast-meta'
import type { Episode } from '@/lib/types'

type Phase = 'idle' | 'creating' | 'uploading' | 'handing-off' | 'error'

/**
 * Upload flow:
 * 1. POST /api/shows/:id/episodes  -> Zeno draft + row + Storage path
 * 2. TUS resumable upload of the file to Supabase Storage (as the user, RLS-checked)
 * 3. POST /api/episodes/:id/ingest -> worker streams it into Zeno
 */
export function EpisodeUploader({ showId }: { showId: string }) {
  const router = useRouter()
  const [file, setFile] = useState<File | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function pick(f: File | undefined) {
    setError(null)
    if (!f) return
    if (!audioExtension(f.type, f.name)) return setError('Use an MP3, M4A, AAC, WAV, OGG or FLAC file.')
    if (f.size > MAX_AUDIO_BYTES) return setError('Audio files must be under 500 MB.')
    setFile(f)
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!file) return setError('Choose an audio file first.')
    const form = new FormData(e.currentTarget)
    setError(null)
    setPhase('creating')
    try {
      const { episode, upload } = await api<{ episode: Episode; upload: { bucket: string; path: string } }>(
        `/api/shows/${showId}/episodes`,
        {
          method: 'POST',
          json: {
            title: form.get('title'),
            description: form.get('description'),
            season: form.get('season') || null,
            episode_number: form.get('episode_number') || null,
            explicit: form.get('explicit') === 'on',
            fileName: file.name,
            contentType: file.type || 'audio/mpeg',
            size: file.size,
          },
        },
      )

      setPhase('uploading')
      await uploadResumable(file, upload.bucket, upload.path, setProgress)

      setPhase('handing-off')
      await api(`/api/episodes/${episode.id}/ingest`, { method: 'POST' })
      router.push(`/shows/${showId}/episodes/${episode.id}`)
      router.refresh()
    } catch (err) {
      setPhase('error')
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const busy = phase === 'creating' || phase === 'uploading' || phase === 'handing-off'

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          pick(e.dataTransfer.files?.[0])
        }}
        onClick={() => !busy && inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border px-6 py-10 text-center transition ${
          dragging ? 'bg-accent-soft' : 'bg-surface-2 hover:bg-accent-soft'
        }`}
      >
        {file ? (
          <>
            <FileAudio className="size-8 text-accent" aria-hidden />
            <p className="font-medium">{file.name}</p>
            <p className="text-xs text-muted">{(file.size / 1024 / 1024).toFixed(1)} MB · click to change</p>
          </>
        ) : (
          <>
            <UploadCloud className="size-8 text-muted" aria-hidden />
            <p className="font-medium">Drop your audio here, or click to choose</p>
            <p className="text-xs text-muted">MP3, M4A, AAC, WAV, OGG or FLAC, up to 500 MB</p>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={[...ACCEPTED_AUDIO, '.mp3', '.m4a', '.wav', '.flac', '.ogg', '.aac'].join(',')}
          className="sr-only"
          onChange={(e) => pick(e.target.files?.[0])}
        />
      </div>

      <div>
        <label htmlFor="title" className="label">
          Episode title
        </label>
        <input id="title" name="title" required minLength={2} maxLength={300} className="input" disabled={busy} />
      </div>
      <div>
        <label htmlFor="description" className="label">
          Show notes
        </label>
        <textarea id="description" name="description" required rows={6} maxLength={10000} className="input" disabled={busy} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="season" className="label">
            Season <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="season" name="season" type="number" min={1} className="input" disabled={busy} />
        </div>
        <div>
          <label htmlFor="episode_number" className="label">
            Episode # <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="episode_number" name="episode_number" type="number" min={1} className="input" disabled={busy} />
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="explicit" className="size-4 accent-[var(--accent)]" disabled={busy} />
          Explicit
        </label>
      </div>

      {busy && (
        <div className="space-y-1">
          <div className="h-5 overflow-hidden rounded-sm border-2 border-border bg-surface-2">
            <div
              className="h-full border-r-2 border-border bg-[repeating-linear-gradient(-45deg,var(--accent)_0_8px,var(--mustard)_8px_16px)] transition-all"
              style={{ width: `${phase === 'creating' ? 2 : phase === 'handing-off' ? 100 : progress}%` }}
            />
          </div>
          <p className="text-xs text-muted">
            {phase === 'creating' && 'Creating the episode…'}
            {phase === 'uploading' && `Uploading audio… ${progress}%`}
            {phase === 'handing-off' && 'Sending to Zeno for processing…'}
          </p>
        </div>
      )}
      {error && <p className="rounded-md border-2 border-danger bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

      <button className="btn-primary" disabled={busy || !file}>
        {busy ? 'Uploading…' : 'Upload episode'}
      </button>
      <p className="hint">The episode stays unpublished until you publish it.</p>
    </form>
  )
}

async function uploadResumable(file: File, bucket: string, path: string, onProgress: (pct: number) => void) {
  const supabase = createClient()
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Your session expired. Sign in again.')

  const endpoint = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/upload/resumable`
  await new Promise<void>((resolve, reject) => {
    const upload = new tus.Upload(file, {
      endpoint,
      retryDelays: [0, 2000, 5000, 10000, 20000],
      headers: {
        authorization: `Bearer ${token}`,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        'x-upsert': 'false',
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: 6 * 1024 * 1024, // Supabase requires exactly 6 MB chunks
      metadata: {
        bucketName: bucket,
        objectName: path,
        contentType: file.type || 'audio/mpeg',
        cacheControl: '3600',
      },
      onError: (err) => reject(new Error(`Upload failed: ${err.message}`)),
      onProgress: (sent, total) => onProgress(Math.round((sent / total) * 100)),
      onSuccess: () => resolve(),
    })
    upload.findPreviousUploads().then((prev) => {
      if (prev.length) upload.resumeFromPreviousUpload(prev[0])
      upload.start()
    })
  })
}
