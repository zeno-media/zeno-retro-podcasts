import { getOwnedShow } from '@/lib/data'
import { ShowForm } from '@/components/show-form'
import { DistributionPanel } from './distribution-panel'
import { DeleteShow } from './delete-show'

export default async function ShowSettingsPage({ params }: PageProps<'/shows/[showId]/settings'>) {
  const { showId } = await params
  const show = await getOwnedShow(showId)
  return (
    <div className="max-w-4xl space-y-8">
      <section>
        <h2 className="mb-4 font-display text-2xl text-fg">Show details</h2>
        <div className="card p-6">
          <ShowForm show={show} />
        </div>
      </section>
      <section>
        <h2 className="mb-1 font-display text-2xl text-fg">Distribution</h2>
        <p className="mb-4 text-sm text-muted">
          Submit your RSS feed to each directory, then paste the show’s listing link here so listeners can find it from your
          public page.
        </p>
        <DistributionPanel showId={show.id} rssUrl={show.rss_url} />
      </section>
      <section>
        <h2 className="mb-4 font-display text-2xl text-danger">Danger zone</h2>
        <DeleteShow showId={show.id} title={show.title} />
      </section>
    </div>
  )
}
