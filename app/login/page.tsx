import type { Metadata } from 'next'
import { Logo } from '@/components/logo'
import { LoginForm } from './login-form'

export const metadata: Metadata = { title: 'Sign in' }

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const sp = await searchParams
  const next = typeof sp.next === 'string' ? sp.next : '/dashboard'
  const linkError = sp.error === 'link'

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="card p-6">
          <h1 className="font-display text-2xl text-fg">Tune in</h1>
          <p className="eyebrow mt-1 text-muted">Sign in or create an account</p>
          <p className="mt-3 text-sm text-muted">Get a sign-in link by email, or use your password.</p>
          {linkError && (
            <p className="mt-4 rounded-md border-2 border-danger bg-danger/10 px-3 py-2 text-sm text-danger">
              That sign-in link has expired or was already used. Request a new one.
            </p>
          )}
          <LoginForm next={next} />
        </div>
      </div>
    </main>
  )
}
