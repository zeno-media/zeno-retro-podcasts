import { getOwnedEpisode, getOwnedShow } from '@/lib/data'
import { EpisodeEditor } from './episode-editor'

export default async function EpisodePage({ params }: PageProps<'/shows/[showId]/episodes/[episodeId]'>) {
  const { showId, episodeId } = await params
  const [show, episode] = await Promise.all([getOwnedShow(showId), getOwnedEpisode(showId, episodeId)])
  return <EpisodeEditor showId={show.id} initial={episode} />
}
