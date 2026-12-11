import { enqueueFfmpegOp, waitFfmpegLanJob } from '../services/ffmpeg-lan-queue.js'
import { logTaskError } from './task-logger.js'
import { ensureLocalMediaPath } from './media-path.js'

export interface DetectedShot {
  id: string
  start_sec: number
  end_sec: number
  duration_sec: number
}

const MIN_SHOT_SEC = 0.8
const MAX_SHOTS = 80
const DEFAULT_THRESHOLD = 0.32

function roundSec(value: number) {
  return Math.round(value * 100) / 100
}

function buildShotsFromCutPoints(cutPoints: number[], totalDuration: number): DetectedShot[] {
  const points = cutPoints.filter(t => t > 0 && t < totalDuration)
  const boundaries = [0, ...points, totalDuration]
  const raw: DetectedShot[] = []

  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = roundSec(boundaries[i])
    const end = roundSec(boundaries[i + 1])
    const duration = roundSec(end - start)
    if (duration < MIN_SHOT_SEC) continue
    raw.push({
      id: `s${raw.length + 1}`,
      start_sec: start,
      end_sec: end,
      duration_sec: duration,
    })
  }

  if (!raw.length) {
    return [{
      id: 's1',
      start_sec: 0,
      end_sec: roundSec(totalDuration),
      duration_sec: roundSec(totalDuration),
    }]
  }

  // 合并过短镜头
  const merged: DetectedShot[] = []
  for (const shot of raw) {
    if (merged.length && shot.duration_sec < MIN_SHOT_SEC) {
      const prev = merged[merged.length - 1]
      prev.end_sec = shot.end_sec
      prev.duration_sec = roundSec(prev.end_sec - prev.start_sec)
    } else if (merged.length && shot.duration_sec < 1.2 && prevTooShort(merged[merged.length - 1])) {
      const prev = merged[merged.length - 1]
      prev.end_sec = shot.end_sec
      prev.duration_sec = roundSec(prev.end_sec - prev.start_sec)
    } else {
      merged.push({ ...shot })
    }
  }

  return merged.slice(0, MAX_SHOTS).map((shot, idx) => ({
    ...shot,
    id: `s${idx + 1}`,
  }))
}

function prevTooShort(shot: DetectedShot) {
  return shot.duration_sec < 1.5
}

export async function detectVideoShots(
  relativeVideoPath: string,
  totalDuration: number,
  threshold = DEFAULT_THRESHOLD,
): Promise<DetectedShot[]> {
  const filePath = await ensureLocalMediaPath(relativeVideoPath)
  if (!filePath) throw new Error('无法定位视频文件')
  const source = String(relativeVideoPath || '').replace(/^\/+/, '')

  try {
    const id = enqueueFfmpegOp({
      title: '切镜',
      spec: { op: 'scene-detect', sources: [source], threshold },
    })
    const raw = await waitFfmpegLanJob(id, 12 * 60 * 1000)
    const parsed = JSON.parse(raw)
    const times = Array.isArray(parsed?.times) ? parsed.times.map(Number).filter((n: number) => Number.isFinite(n)) : []
    return buildShotsFromCutPoints(times, totalDuration)
  } catch (err: any) {
    logTaskError('ShotDetect', 'fallback-single', { error: err?.message || String(err) })
    return [{
      id: 's1',
      start_sec: 0,
      end_sec: roundSec(totalDuration),
      duration_sec: roundSec(totalDuration),
    }]
  }
}
