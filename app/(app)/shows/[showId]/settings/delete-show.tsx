'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api-client'

export function DeleteShow({ showId, title }: { showId: string; title: string }) {
  const router = useRouter()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onDelete() {
    setBusy(true)
    setError(null)
    try {
      await api(`/api/shows/${showId}`, { method: 'DELETE' })
      router.push('/dashboard')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <div className="card space-y-3 border-danger/40 p-6">
      <p className="text-sm">
        Deleting the show removes it and every episode from Zeno. Your RSS feed stops working and podcast apps will drop
        the show. This cannot be undone.
      </p>
      <label htmlFor="confirm-title" className="label">
        Type <strong>{title}</strong> to confirm
      </label>
      <input id="confirm-title" className="input max-w-md" value={typed} onChange={(e) => setTyped(e.target.value)} />
      {error && <p className="text-sm text-danger">{error}</p>}
      <button className="btn-danger" disabled={typed !== title || busy} onClick={onDelete}>
        {busy ? 'Deleting…' : 'Delete show permanently'}
      </button>
    </div>
  )
}
