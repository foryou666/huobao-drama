/**
 * Find recent video.bind_episode logs and print current storyboard episode for those videos.
 */
import { db, schema } from '../src/db/index.ts'
import { desc, eq, inArray, like } from 'drizzle-orm'

const logs = db.select().from(schema.activityLogs)
  .where(like(schema.activityLogs.action, '%bind_episode%'))
  .orderBy(desc(schema.activityLogs.createdAt))
  .limit(20)
  .all()

console.log('=== bind_episode logs ===')
for (const r of logs) {
  let meta = null
  try { meta = r.metadata ? JSON.parse(r.metadata) : null } catch { meta = r.metadata }
  console.log(JSON.stringify({
    id: r.id,
    summary: r.summary,
    resourceId: r.resourceId,
    dramaId: r.dramaId,
    episodeId: r.episodeId,
    createdAt: r.createdAt,
    metadata: meta,
  }))
}

const videoIds = [...new Set(logs.map(r => Number(r.resourceId)).filter(n => Number.isFinite(n) && n > 0))]
if (!videoIds.length) {
  console.log('no videos')
  process.exit(0)
}

const videos = db.select().from(schema.videoGenerations)
  .where(inArray(schema.videoGenerations.id, videoIds))
  .all()

const sbIds = [...new Set(videos.map(v => v.storyboardId).filter(Boolean))]
const sbs = sbIds.length
  ? db.select().from(schema.storyboards).where(inArray(schema.storyboards.id, sbIds)).all()
  : []
const sbMap = new Map(sbs.map(s => [s.id, s]))
const epIds = [...new Set(sbs.map(s => s.episodeId).filter(Boolean))]
const eps = epIds.length
  ? db.select().from(schema.episodes).where(inArray(schema.episodes.id, epIds)).all()
  : []
const epMap = new Map(eps.map(e => [e.id, e]))

console.log('=== current binding ===')
for (const v of videos) {
  const sb = v.storyboardId ? sbMap.get(v.storyboardId) : null
  const ep = sb?.episodeId ? epMap.get(sb.episodeId) : null
  console.log(JSON.stringify({
    videoId: v.id,
    dramaId: v.dramaId,
    storyboardId: v.storyboardId,
    clipSource: sb?.clipSource || null,
    episodeId: ep?.id || null,
    episodeNumber: ep?.episodeNumber || null,
    updatedAt: v.updatedAt,
  }))
}
