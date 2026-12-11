import { enqueueFfmpegOp, waitFfmpegLanJob } from '../services/ffmpeg-lan-queue.js'
import { ensureLocalMediaPath } from './media-path.js'

export async function extractVideoFramesAt(
  relativeVideoPath: string,
  times: number[],
): Promise<Array<{ time: number; path: string }>> {
  const marks = times.map((item) => Number(item)).filter((item) => Number.isFinite(item) && item >= 0)
  if (!marks.length) return []
  const inputPath = await ensureLocalMediaPath(relativeVideoPath)
  if (!inputPath) throw new Error('无法定位视频文件')
  const source = String(relativeVideoPath || '').replace(/^\/+/, '')
  const id = enqueueFfmpegOp({
    title: '抽帧',
    spec: { op: 'frames', sources: [source], times: marks, output_dir: 'frames/repaint' },
  })
  const raw = await waitFfmpegLanJob(id, 12 * 60 * 1000)
  const parsed = JSON.parse(raw)
  return Array.isArray(parsed?.frames) ? parsed.frames : []
}

/** 从视频中在指定时刻抽取一帧 JPEG */
export async function extractVideoFrameAt(
  relativeVideoPath: string,
  timeSec: number,
): Promise<string> {
  const frames = await extractVideoFramesAt(relativeVideoPath, [timeSec])
  const hit = frames.find((item) => Math.abs(Number(item.time) - timeSec) < 0.05) || frames[0]
  if (!hit?.path) throw new Error('抽帧失败')
  return hit.path
}
