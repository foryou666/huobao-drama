/**
 * Infer original episode for videos 7292 / 7298 before bind_episode edits.
 */
import { db, schema } from '../src/db/index.ts'
import { and, desc, eq, inArray, like, or } from 'drizzle-orm'

const TARGETS = [7292, 7298]

const videos = db.select().from(schema.videoGenerations)
  .where(inArray(schema.videoGenerations.id, TARGETS))
  .all()

for (const v of videos) {
  console.log('\n=== video', v.id, '===')
  console.log({
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
    dramaId: v.dramaId,
    storyboardId: v.storyboardId,
    prompt: String(v.prompt || '').slice(0, 80),
  })

  const logs = db.select().from(schema.activityLogs)
    .where(eq(schema.activityLogs.resourceId, v.id))
    .orderBy(desc(schema.activityLogs.createdAt))
    .limit(30)
    .all()
  for (const r of logs) {
    let meta = null
    try { meta = r.metadata ? JSON.parse(r.metadata) : null } catch { meta = r.metadata }
    console.log('log', r.createdAt, r.action, r.summary, meta)
  }

  if (v.storyboardId) {
    const [sb] = db.select().from(schema.storyboards).where(eq(schema.storyboards.id, v.storyboardId)).all()
    console.log('storyboard', sb)
  }

  // nearby videos same drama around creation time
  const nearby = db.select().from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.dramaId, v.dramaId))
    .orderBy(desc(schema.videoGenerations.id))
    .limit(40)
    .all()
    .filter(x => Math.abs(Number(x.id) - v.id) <= 8)

  const sbIds = [...new Set(nearby.map(x => x.storyboardId).filter(Boolean))]
  const sbs = sbIds.length
    ? db.select().from(schema.storyboards).where(inArray(schema.storyboards.id, sbIds)).all()
    : []
  const sbMap = new Map(sbs.map(s => [s.id, s]))
  const epIds = [...new Set(sbs.map(s => s.episodeId).filter(Boolean))]
  const eps = epIds.length
    ? db.select().from(schema.episodes).where(inArray(schema.episodes.id, epIds)).all()
    : []
  const epMap = new Map(eps.map(e => [e.id, e]))

  console.log('nearby')
  for (const x of nearby) {
    const sb = x.storyboardId ? sbMap.get(x.storyboardId) : null
    const ep = sb?.episodeId ? epMap.get(sb.episodeId) : null
    console.log({
      id: x.id,
      storyboardId: x.storyboardId,
      episodeNumber: ep?.episodeNumber ?? null,
      createdAt: x.createdAt,
    })
  }
}
