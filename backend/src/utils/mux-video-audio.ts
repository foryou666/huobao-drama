import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { v4 as uuid } from 'uuid'
import ffmpeg from 'fluent-ffmpeg'
import { ensureFfmpegConfigured } from './ffmpeg-path.js'
import { ensureLocalMediaPath } from './media-path.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STORAGE_ROOT = process.env.STORAGE_PATH || path.resolve(__dirname, '../../../data/static')

function hasAudioStream(absPath: string): Promise<boolean> {
  ensureFfmpegConfigured()
  return new Promise((resolve) => {
    ffmpeg.ffprobe(absPath, (err, metadata) => {
      if (err) return resolve(false)
      const streams = Array.isArray(metadata?.streams) ? metadata.streams : []
      resolve(streams.some((s) => String(s?.codec_type || '').toLowerCase() === 'audio'))
    })
  })
}

/**
 * 把音源的音轨叠到画面上（不重画）。画面无音、音源有音时才处理。
 * 返回新的 static/ 相对路径；无需处理时返回原 videoRel。
 */
export async function muxAudioFromSource(videoRel: string, audioRel: string): Promise<string> {
  const videoPath = String(videoRel || '').replace(/^\/+/, '')
  const audioPath = String(audioRel || '').replace(/^\/+/, '')
  if (!videoPath || !audioPath) return videoPath
  const videoAbs = await ensureLocalMediaPath(videoPath)
  const audioAbs = await ensureLocalMediaPath(audioPath)
  if (!videoAbs || !audioAbs) return videoPath
  if (await hasAudioStream(videoAbs)) return videoPath
  if (!(await hasAudioStream(audioAbs))) return videoPath

  const outRel = `static/videos/${uuid()}-muxa.mp4`
  const outAbs = path.join(STORAGE_ROOT, outRel.replace(/^static\//, ''))
  fs.mkdirSync(path.dirname(outAbs), { recursive: true })
  ensureFfmpegConfigured()
  await new Promise<void>((resolve, reject) => {
    ffmpeg(videoAbs)
      .input(audioAbs)
      .outputOptions([
        '-map', '0:v:0',
        '-map', '1:a:0',
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-shortest',
        '-movflags', '+faststart',
      ])
      .on('end', () => resolve())
      .on('error', (err) => reject(err))
      .save(outAbs)
  })
  return fs.existsSync(outAbs) ? outRel : videoPath
}
