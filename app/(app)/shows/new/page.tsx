import type { Metadata } from 'next'
import Link from 'next/link'
import { ShowForm } from '@/components/show-form'

export const metadata: Metadata = { title: 'New show' }

export default function NewShowPage() {
  return (
    <div className="max-w-4xl">
      <Link href="/dashboard" className="eyebrow text-muted hover:text-accent">
        ← Your shows
      </Link>
      <h1 className="mt-2 mb-6 font-display text-4xl text-fg">Start a new show</h1>
      <div className="card p-6">
        <ShowForm />
      </div>
    </div>
  )
}
