/** Restore video #7298 to episode 60 (drama 34). #7292 already on 60. */
import { rebindVideoGenerationEpisode } from '../src/utils/studio-video-episode.ts'

const dramaId = 34
const episodeNumber = 60

for (const videoId of [7298, 7292]) {
  const result = rebindVideoGenerationEpisode(videoId, {
    dramaId,
    episodeNumber,
  })
  console.log(JSON.stringify({
    videoId,
    episode_id: result.episode_id,
    episode_number: result.episode_number,
    storyboard_id: result.storyboard_id,
  }))
}
