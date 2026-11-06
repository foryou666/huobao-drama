import { eq, inArray } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { toSnakeCase } from '../utils/transform.js'
import {
  MUSIC_LICENSE_CHANNEL,
  MUSIC_LICENSE_ISSUER,
  MUSIC_LICENSE_ISSUER_LEGAL,
  MUSIC_LICENSE_REGION,
  MUSIC_LICENSE_RIGHTS,
  MUSIC_LICENSE_USAGE,
  MUSIC_MEMBER_LEVEL_END,
  MUSIC_MEMBER_LEVEL_START,
  buildMusicOrderNo,
  formatCnDate,
  musicMemberLevelPeriodLabel,
} from '../constants/music-license.js'

/** private=本人可见 team=团队可见 public=全站可见 */
export const MUSIC_VISIBILITY_VALUES = ['private', 'team', 'public'] as const
export type MusicVisibility = (typeof MUSIC_VISIBILITY_VALUES)[number]
export const MUSIC_DEFAULT_VISIBILITY: MusicVisibility = 'private'

export function normalizeMusicVisibility(raw: unknown): MusicVisibility | null {
  const v = String(raw || '').trim().toLowerCase()
  if ((MUSIC_VISIBILITY_VALUES as readonly string[]).includes(v)) return v as MusicVisibility
  return null
}

export function rowMusicVisibility(row: typeof schema.musicGenerations.$inferSelect): MusicVisibility {
  return normalizeMusicVisibility(row.visibility) || MUSIC_DEFAULT_VISIBILITY
}

export function findMusicUser(userId: number) {
  const [u] = db.select().from(schema.users)
    .where(eq(schema.users.id, userId))
    .all()
  return u || null
}

function formatClip(clip: any) {
  if (!clip || typeof clip !== 'object') return clip
  return {
    ...clip,
    audio_url: clip.audio_path ? `/${clip.audio_path}` : (clip.audio_url || null),
    cover_url: clip.cover_path ? `/${clip.cover_path}` : (clip.image_url || null),
  }
}

function ensureOrderNo(row: typeof schema.musicGenerations.$inferSelect): string {
  if (row.orderNo) return row.orderNo
  const orderNo = buildMusicOrderNo(row.id, row.createdAt)
  db.update(schema.musicGenerations)
    .set({ orderNo, updatedAt: now() })
    .where(eq(schema.musicGenerations.id, row.id))
    .run()
  return orderNo
}

export function buildMusicCertificate(
  row: typeof schema.musicGenerations.$inferSelect,
  owner: { username: string; displayName?: string | null; role?: string | null } | null,
  defaultModelLabel?: string,
) {
  const orderNo = ensureOrderNo(row)
  const licensee = owner?.displayName || owner?.username || `用户#${row.userId}`
  const workName = row.title?.trim() || `影光配乐 #${row.id}`
  const issuedAt = row.createdAt?.slice(0, 10) || MUSIC_MEMBER_LEVEL_START
  const issuedAtLabel = formatCnDate(issuedAt)
  return {
    order_no: orderNo,
    issuer: MUSIC_LICENSE_ISSUER,
    issuer_legal: MUSIC_LICENSE_ISSUER_LEGAL,
    licensee,
    member_level: '付费会员',
    member_level_start: MUSIC_MEMBER_LEVEL_START,
    member_level_end: MUSIC_MEMBER_LEVEL_END,
    member_level_period: musicMemberLevelPeriodLabel(),
    project_name: `《${workName}》短剧配乐授权`,
    client_name: licensee,
    work_name: workName,
    usage_scene: MUSIC_LICENSE_USAGE,
    region: MUSIC_LICENSE_REGION,
    channel: MUSIC_LICENSE_CHANNEL,
    rights: MUSIC_LICENSE_RIGHTS,
    period_start: issuedAt,
    period_end: null,
    period_end_label: null,
    period_label: issuedAtLabel,
    issued_at: issuedAt,
    issued_at_label: issuedAtLabel,
    album_name: '影光工场 · AI 配乐',
    authors: '影光工场（AI 生成作品，权属由平台依协议管理）',
    instrumental: Boolean(row.instrumental),
    model: row.version || defaultModelLabel || row.provider || 'suno',
    prompt: row.prompt,
  }
}

export function formatMusicGenerationRow(
  row: typeof schema.musicGenerations.$inferSelect,
  owner?: { username: string; displayName?: string | null; role?: string | null } | null,
  defaultModelLabel?: string,
) {
  let clips: any[] = []
  if (row.clipsJson) {
    try {
      const parsed = JSON.parse(row.clipsJson)
      clips = Array.isArray(parsed) ? parsed.map(formatClip) : []
    } catch {
      clips = []
    }
  }
  const orderNo = row.orderNo || buildMusicOrderNo(row.id, row.createdAt)
  const certOwner = owner === undefined ? findMusicUser(row.userId) : owner
  return toSnakeCase({
    ...row,
    orderNo,
    visibility: rowMusicVisibility(row),
    audio_url: row.audioPath ? `/${row.audioPath}` : null,
    cover_url: row.coverPath ? `/${row.coverPath}` : null,
    clips,
    certificate: buildMusicCertificate({ ...row, orderNo }, certOwner, defaultModelLabel),
  })
}

export function canAccessMusicGeneration(
  row: typeof schema.musicGenerations.$inferSelect,
  user: { id: number; role: string },
  teamId: number | null,
) {
  if (user.role === 'admin' || row.userId === user.id) return true
  const visibility = rowMusicVisibility(row)
  if (visibility === 'public') return true
  if (visibility === 'team') return teamId != null && row.teamId === teamId
  return false
}

export function matchesMusicProvider(
  row: typeof schema.musicGenerations.$inferSelect,
  provider: string,
) {
  const p = String(row.provider || '').trim().toLowerCase()
  const want = String(provider || '').trim().toLowerCase()
  if (!want) return true
  return p === want
}

export function buildDramaTitleMap(dramaIds: number[]) {
  const map = new Map<number, string>()
  if (!dramaIds.length) return map
  const dramas = db.select({
    id: schema.dramas.id,
    title: schema.dramas.title,
  }).from(schema.dramas)
    .where(inArray(schema.dramas.id, dramaIds))
    .all()
  for (const d of dramas) {
    if (d.id != null && d.title) map.set(d.id, d.title)
  }
  return map
}

export function withMusicProjectFields(
  formatted: Record<string, unknown>,
  row: typeof schema.musicGenerations.$inferSelect,
  dramaTitle?: string | null,
) {
  return {
    ...formatted,
    drama_title: dramaTitle ?? null,
    scene_note: row.sceneNote ?? null,
  }
}
