import { CassetteMark } from '@/components/logo'

export function SiteFooter({ label = 'Zeno Retro Podcasts' }: { label?: string }) {
  return (
    <footer className="mt-auto">
      <div className="retro-stripes h-3 border-y-2 border-border" aria-hidden />
      <div className="bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 text-sm">
          <span className="flex items-center gap-2">
            <CassetteMark className="h-5 w-7" />
            <span className="font-display text-accent">{label}</span>
          </span>
          <span className="eyebrow text-muted">Hosted on Zeno</span>
        </div>
      </div>
    </footer>
  )
}
