/**
 * 一次性：在服务器上用 Suno（APIMart）生成婚礼内置配乐（纯音乐），
 * 写到 data/static/wedding-film/music/<id>.mp3。已存在的跳过。
 * 用法（backend 目录）：node_modules/.bin/tsx scripts/generate-wedding-music-library.ts
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { WEDDING_MUSIC_LIBRARY } from '../src/data/wedding-film-music.js'
import { submitSunoGeneration, waitForSunoTask } from '../src/services/apimart-suno.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STORAGE_ROOT = process.env.STORAGE_PATH || path.resolve(__dirname, '../../data/static')

const PROMPTS: Record<string, string> = {
  'guofeng-pipa': '古风婚礼纯音乐，琵琶与古筝为主，竹笛点缀，温柔深情，慢板，电影感',
  'zhongshi-xiqing': '中式婚礼纯音乐，笛子、笙、扬琴与轻打击乐，喜气洋洋但不吵闹，中速',
  'minguo-jazz': '民国老上海爵士纯音乐，钢琴、低音提琴与弱音小号，复古留声机质感，浪漫优雅',
  'modern-piano': '现代婚礼纯音乐，钢琴与弦乐，温暖感动，由轻柔逐渐推向高潮',
  'epic-strings': '史诗电影感纯音乐，宏大弦乐与无词合唱，宿命轮回，情绪饱满',
  'folk-guitar': '清新民谣纯音乐，木吉他与口琴，阳光甜蜜，轻快',
}

async function makeTrack(id: string, rel: string) {
  const abs = path.join(STORAGE_ROOT, rel.replace(/^static\//, ''))
  if (fs.existsSync(abs)) {
    console.log(`skip ${id}`)
    return
  }
  const { taskId } = await submitSunoGeneration({
    prompt: `${PROMPTS[id]}。纯器乐，无人声。`,
    instrumental: true,
  })
  const clips = await waitForSunoTask(taskId, { timeoutMs: 12 * 60_000 })
  const url = clips.find((clip) => clip.audio_url)?.audio_url
  if (!url) throw new Error('没有音轨')
  const resp = await fetch(url, { signal: AbortSignal.timeout(180_000) })
  if (!resp.ok) throw new Error(`下载 HTTP ${resp.status}`)
  const buf = Buffer.from(await resp.arrayBuffer())
  if (buf.byteLength < 10_000) throw new Error('音频过短')
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, buf)
  console.log(`ok ${id} ${(buf.byteLength / 1048576).toFixed(1)}MB`)
}

const results = await Promise.allSettled(
  WEDDING_MUSIC_LIBRARY.map((track) => makeTrack(track.id, track.path)),
)
results.forEach((r, i) => {
  if (r.status === 'rejected') console.error(`fail ${WEDDING_MUSIC_LIBRARY[i].id}: ${r.reason?.message || r.reason}`)
})
console.log(`done ${results.filter((r) => r.status === 'fulfilled').length}/${results.length}`)
process.exit(0)
