import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-24 text-center">
      <h1 className="font-display text-4xl text-accent">Dead air</h1>
      <p className="text-sm text-muted">That page doesn’t exist, or you don’t have access to it.</p>
      <Link href="/" className="btn-secondary mt-2">
        Go home
      </Link>
    </main>
  )
}
