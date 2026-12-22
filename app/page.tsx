import Link from 'next/link'
import { BarChart3, Radio, Rss, UploadCloud } from 'lucide-react'
import { Logo } from '@/components/logo'
import { SiteFooter } from '@/components/site-footer'
import { createClient } from '@/lib/supabase/server'

const TRACKS = [
  { icon: UploadCloud, title: 'Upload & publish', text: 'Drop in an audio file, add show notes, put it on air when you’re ready.' },
  { icon: Rss, title: 'One feed, every app', text: 'Your RSS feed plays in Apple Podcasts, Spotify, Amazon Music and the rest.' },
  { icon: BarChart3, title: 'Know your listeners', text: 'Downloads and unique listeners, by day and by episode.' },
  { icon: Radio, title: 'Powered by Zeno', text: 'Audio is hosted and delivered on Zeno’s podcast infrastructure.' },
]

/** Setting sun over striped horizon. Pure decoration. */
function Sunset() {
  const bands = [0, 1, 2, 3, 4]
  return (
    <svg viewBox="0 0 320 220" className="w-full max-w-md" aria-hidden>
      <defs>
        <clipPath id="sun">
          <circle cx="160" cy="150" r="118" />
        </clipPath>
      </defs>
      <g clipPath="url(#sun)">
        <rect x="0" y="0" width="320" height="220" fill="var(--mustard)" />
        <rect x="0" y="60" width="320" height="160" fill="var(--accent)" />
        {bands.map((i) => (
          <rect key={i} x="0" y={92 + i * 14} width="320" height={4 + i * 1.6} fill="var(--bg)" />
        ))}
      </g>
      <circle cx="160" cy="150" r="118" fill="none" stroke="var(--border)" strokeWidth="3" />
      <rect x="0" y="168" width="320" height="52" fill="var(--teal)" stroke="var(--border)" strokeWidth="3" />
      <path d="M0 186 H320 M0 200 H320" stroke="var(--border)" strokeWidth="1.5" opacity="0.35" />
    </svg>
  )
}

export default async function Home() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const signedIn = Boolean(data.user)

  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5">
        <Logo />
        <Link href={signedIn ? '/dashboard' : '/login'} className="btn-secondary">
          {signedIn ? 'Dashboard' : 'Sign in'}
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4">
        <section className="grid items-center gap-10 py-12 sm:py-20 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <p className="eyebrow inline-block rounded-sm border-2 border-border bg-mustard px-2 py-1 text-on-mustard retro-shadow-sm">
              Now broadcasting · 98.6 FM
            </p>
            <h1 className="mt-6 font-display text-5xl leading-[1.05] text-fg sm:text-7xl">
              Far-out podcast <span className="text-accent">hosting.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted">
              Create a show, upload episodes and get a feed for every podcast app. No fuss, all groove.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={signedIn ? '/shows/new' : '/login'} className="btn-primary px-6 py-3 text-base">
                Start your podcast
              </Link>
              {signedIn && (
                <Link href="/dashboard" className="btn-secondary px-6 py-3 text-base">
                  Go to dashboard
                </Link>
              )}
            </div>
          </div>
          <div className="flex justify-center lg:justify-end">
            <Sunset />
          </div>
        </section>

        <section className="pb-20">
          <div className="mb-5 flex items-baseline gap-3">
            <h2 className="font-display text-3xl text-fg">Side A</h2>
            <span className="eyebrow text-muted">4 tracks</span>
          </div>
          <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TRACKS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="card p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm text-muted">{String(i + 1).padStart(2, '0')}</span>
                  <span className="grid size-9 place-items-center rounded-full border-2 border-border bg-mustard">
                    <Icon className="size-4 text-on-mustard" aria-hidden />
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold">{title}</h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
