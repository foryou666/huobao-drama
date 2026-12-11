import { enqueueFfmpegOp, waitFfmpegLanJob } from '../services/ffmpeg-lan-queue.js'
import { ensureLocalMediaPath } from './media-path.js'

export async function extractAudioWav(relativeVideoPath: string): Promise<string> {
  const inputPath = await ensureLocalMediaPath(relativeVideoPath)
  if (!inputPath) throw new Error('无法定位视频文件')
  const source = String(relativeVideoPath || '').replace(/^\/+/, '')
  const id = enqueueFfmpegOp({
    title: '抽取音轨',
    spec: { op: 'audio-extract', sources: [source], output_dir: 'audio/repaint' },
  })
  return waitFfmpegLanJob(id, 12 * 60 * 1000)
}
