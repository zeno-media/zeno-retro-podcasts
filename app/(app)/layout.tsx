import { redirect } from 'next/navigation'
import { Logo } from '@/components/logo'
import { createClient } from '@/lib/supabase/server'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/login')

  return (
    <div className="flex flex-1 flex-col">
      <header className="bg-surface">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Logo href="/dashboard" />
          <div className="flex min-w-0 items-center gap-3 text-sm">
            <span className="eyebrow hidden truncate text-muted normal-case tracking-normal sm:inline">{data.user.email}</span>
            <form action="/auth/signout" method="post">
              <button className="btn-secondary px-3 py-1.5">Sign out</button>
            </form>
          </div>
        </div>
        <div className="retro-stripes h-2 border-y-2 border-border" aria-hidden />
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
    </div>
  )
}
