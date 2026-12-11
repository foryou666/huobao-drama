/**
 * 把最近几天通道4已完成的成片换成即梦下载接口的无水印原片。
 * 只改这些视频自己的文件和分镜上指向它们的地址，不覆盖数据库。
 */
import 'dotenv/config'
import { and, eq, gte, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { findJimengUnwatermarkedDownloadUrl } from '../services/jimeng-web-video.js'
import { downloadFile } from '../utils/storage.js'
import { ensureVideoPoster } from '../utils/video-poster.js'
import { now } from '../utils/response.js'

const DAYS = 7

function sameMedia(a: unknown, b: unknown): boolean {
  const left = String(a || '').trim().replace(/^\/+/, '')
  const right = String(b || '').trim().replace(/^\/+/, '')
  return !!left && left === right
}

async function main() {
  const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString()
  const rows = db.select({
    id: schema.videoGenerations.id,
    taskId: schema.videoGenerations.taskId,
    style: schema.videoGenerations.style,
    dramaId: schema.videoGenerations.dramaId,
    storyboardId: schema.videoGenerations.storyboardId,
    localPath: schema.videoGenerations.localPath,
    videoUrl: schema.videoGenerations.videoUrl,
  }).from(schema.videoGenerations)
    .where(and(
      eq(schema.videoGenerations.provider, 'jimeng_web'),
      eq(schema.videoGenerations.status, 'completed'),
      isNull(schema.videoGenerations.deletedAt),
      gte(schema.videoGenerations.createdAt, since),
    ))
    .all()

  console.log(`REWASH_START days=${DAYS} since=${since} count=${rows.length}`)
  let replaced = 0
  let skipped = 0
  let failed = 0

  for (const row of rows) {
    const historyId = String(row.taskId || '').trim()
    if (!historyId) {
      skipped += 1
      console.log(`SKIP id=${row.id} reason=no_task`)
      continue
    }
    try {
      const downloadUrl = await findJimengUnwatermarkedDownloadUrl(historyId, row.style)
      if (!downloadUrl) {
        skipped += 1
        console.log(`SKIP id=${row.id} reason=no_clean_url`)
        continue
      }
      const localPath = await downloadFile(downloadUrl, 'videos', { dramaId: row.dramaId, syncOss: true })
      const ts = now()
      db.update(schema.videoGenerations)
        .set({ localPath, videoUrl: localPath, updatedAt: ts })
        .where(eq(schema.videoGenerations.id, row.id))
        .run()
      if (row.storyboardId) {
        const [board] = db.select({ videoUrl: schema.storyboards.videoUrl })
          .from(schema.storyboards)
          .where(eq(schema.storyboards.id, row.storyboardId))
          .all()
        if (board && (sameMedia(board.videoUrl, row.localPath) || sameMedia(board.videoUrl, row.videoUrl))) {
          db.update(schema.storyboards)
            .set({ videoUrl: localPath, updatedAt: ts })
            .where(eq(schema.storyboards.id, row.storyboardId))
            .run()
        }
      }
      await ensureVideoPoster(localPath).catch(() => {})
      replaced += 1
      console.log(`OK id=${row.id}`)
    } catch (err: any) {
      failed += 1
      console.log(`FAIL id=${row.id} reason=${String(err?.message || err).slice(0, 180)}`)
    }
  }

  console.log(`REWASH_DONE replaced=${replaced} skipped=${skipped} failed=${failed}`)
}

main().catch((err) => {
  console.error(`REWASH_FATAL ${err?.message || err}`)
  process.exit(1)
})
