import { getOwnedShow } from '@/lib/data'
import { EpisodeUploader } from '@/components/episode-uploader'

export default async function NewEpisodePage({ params }: PageProps<'/shows/[showId]/episodes/new'>) {
  const { showId } = await params
  const show = await getOwnedShow(showId)
  return (
    <div className="max-w-3xl">
      <h2 className="mb-4 font-display text-2xl text-fg">New episode</h2>
      <div className="card p-6">
        <EpisodeUploader showId={show.id} />
      </div>
    </div>
  )
}
