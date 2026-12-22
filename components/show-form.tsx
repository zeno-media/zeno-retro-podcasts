'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ImagePlus } from 'lucide-react'
import { api } from '@/lib/api-client'
import { CATEGORIES, LANGUAGES } from '@/lib/podcast-meta'
import type { Show } from '@/lib/types'

export function ShowForm({ show }: { show?: Show }) {
  const router = useRouter()
  const [preview, setPreview] = useState<string | null>(show?.cover_url ?? null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setSaved(false)
    setSaving(true)
    try {
      const form = new FormData(e.currentTarget)
      if (show) {
        await api(`/api/shows/${show.id}`, { method: 'PATCH', body: form })
        setSaved(true)
        router.refresh()
      } else {
        const { show: created } = await api<{ show: Show }>('/api/shows', { method: 'POST', body: form })
        router.push(`/shows/${created.id}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6 md:grid-cols-[220px_1fr]">
      <div>
        <span className="label">Cover art</span>
        <label className="group relative flex aspect-square w-full max-w-[220px] cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-border bg-surface-2 hover:bg-accent-soft">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Cover preview" className="size-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-2 text-sm text-muted">
              <ImagePlus className="size-6" aria-hidden /> Add cover
            </span>
          )}
          <input
            type="file"
            name="cover"
            accept="image/jpeg,image/png"
            required={!show}
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) setPreview(URL.createObjectURL(f))
            }}
          />
        </label>
        <p className="hint">Square JPG or PNG, 1400–3000 px, under 4 MB.</p>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor="title" className="label">
            Show title
          </label>
          <input id="title" name="title" required minLength={2} maxLength={200} defaultValue={show?.title} className="input" />
        </div>
        <div>
          <label htmlFor="description" className="label">
            Description
          </label>
          <textarea
            id="description"
            name="description"
            required
            minLength={10}
            maxLength={4000}
            rows={5}
            defaultValue={show?.description}
            className="input"
          />
          <p className="hint">Shown in podcast apps. Say who it’s for and what listeners get.</p>
        </div>
        <div>
          <label htmlFor="author" className="label">
            Host or author
          </label>
          <input id="author" name="author" maxLength={200} defaultValue={show?.author} className="input" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="category" className="label">
              Category
            </label>
            <select id="category" name="category" defaultValue={show?.category ?? ''} className="input">
              <option value="">Choose…</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="language" className="label">
              Language
            </label>
            <select id="language" name="language" defaultValue={show?.language ?? 'en'} className="input">
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="explicit" defaultChecked={show?.explicit} className="size-4 accent-[var(--accent)]" />
          Contains explicit content
        </label>

        {error && <p className="rounded-md border-2 border-danger bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="flex items-center gap-3">
          <button className="btn-primary" disabled={saving}>
            {saving ? 'Saving…' : show ? 'Save changes' : 'Create show'}
          </button>
          {saved && <span className="text-sm text-success">Saved</span>}
        </div>
      </div>
    </form>
  )
}
