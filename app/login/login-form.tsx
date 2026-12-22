'use client'
import { useState } from 'react'
import { MailCheck } from 'lucide-react'
import clsx from 'clsx'
import { createClient } from '@/lib/supabase/client'

type Mode = 'link' | 'password'

export function LoginForm({ next }: { next: string }) {
  const [mode, setMode] = useState<Mode>('link')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'
  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setState('busy')
    const supabase = createClient()
    if (mode === 'password') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) {
        setError(error.message === 'Invalid login credentials' ? 'That email and password don’t match.' : error.message)
        setState('idle')
        return
      }
      // Full navigation so the server sees the new session cookie.
      window.location.assign(safeNext)
      return
    }
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } })
    if (error) {
      setError(error.message)
      setState('idle')
    } else setState('sent')
  }

  async function google() {
    setError(null)
    const { error } = await createClient().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectTo() },
    })
    if (error) setError(error.message)
  }

  if (state === 'sent') {
    return (
      <div className="mt-6 flex items-start gap-3 rounded-md border-2 border-border bg-accent-soft p-4 text-sm">
        <MailCheck className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
        <p>
          Check <strong>{email}</strong> for a sign-in link. You can close this tab.
        </p>
      </div>
    )
  }

  const busy = state === 'busy'

  return (
    <div className="mt-6 space-y-4">
      <div role="tablist" aria-label="Sign-in method" className="grid grid-cols-2 gap-1 rounded-md border-2 border-border bg-surface-2 p-1">
        {(
          [
            ['link', 'Email link'],
            ['password', 'Password'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => {
              setMode(value)
              setError(null)
            }}
            className={clsx(
              'eyebrow rounded-sm py-1.5',
              mode === value ? 'bg-accent text-accent-fg' : 'text-muted hover:text-fg',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <label htmlFor="email" className="label">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        {mode === 'password' && (
          <div>
            <label htmlFor="password" className="label">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        )}
        <button className="btn-primary w-full" disabled={busy}>
          {mode === 'password'
            ? busy
              ? 'Signing in…'
              : 'Sign in'
            : busy
              ? 'Sending…'
              : 'Email me a sign-in link'}
        </button>
      </form>
      <div className="flex items-center gap-3 text-xs text-muted">
        <span className="h-0.5 flex-1 bg-hairline" /> or <span className="h-0.5 flex-1 bg-hairline" />
      </div>
      <button type="button" onClick={google} className="btn-secondary w-full">
        Continue with Google
      </button>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  )
}
