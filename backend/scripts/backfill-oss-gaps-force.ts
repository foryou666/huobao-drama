/**
 * 强制补传缺口：绕过 lookupOssObjectKey 的旧映射，直接按项目路径上传并回写映射与实体表
 *   npx tsx scripts/backfill-oss-gaps-force.ts --dry-run
 *   npx tsx scripts/backfill-oss-gaps-force.ts
 */
import fs from 'fs'
import path from 'path'
import 'dotenv/config'
import { eq, or } from 'drizzle-orm'
import { db, schema } from '../src/db/index.js'
import { now } from '../src/utils/response.js'
import { isOssConfigured, putLocalFileToOss } from '../src/utils/oss-upload.js'
import { projectAssetObjectKey, resolveDramaIdForStaticPath } from '../src/utils/oss-path.js'
import { getAbsolutePath } from '../src/utils/storage.js'

const DB_PATH = process.env.DB_PATH || '/opt/hongguoduanju/data/huobao_drama.db'
const DATA_ROOT = process.env.STATIC_ROOT || '/opt/hongguoduanju/data'
const OSS_LIST = process.env.OSS_LIST || '/tmp/oss-keys.txt'
const dryRun = process.argv.includes('--dry-run')

function fmt(n: number) {
  if (n < 1024) return n + ' B'
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB'
  if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB'
  return (n / 1073741824).toFixed(2) + ' GB'
}

async function main() {
  if (!isOssConfigured()) { console.error('OSS 未配置'); process.exit(1) }

  const keys = new Set<string>()
  const byBase = new Map<string, string[]>()
  for (const line of fs.readFileSync(OSS_LIST, 'utf8').split('\n')) {
    if (!line) continue
    const k = line.slice(0, line.indexOf('\t'))
    keys.add(k)
    const b = path.basename(k)
    if (!byBase.has(b)) byBase.set(b, [])
    byBase.get(b)!.push(k)
  }

  const refs = new Map<string, string[]>()

  // 直接读 sqlite，避免 drizzle 表名映射差异
  const Database = (await import('better-sqlite3')).default
  const raw = new Database(DB_PATH, { readonly: true })
  const refsArr: string[] = []
  const tableCols: Record<string, string[]> = {
    video_generations: ['local_path'],
    characters: ['image_url', 'local_path'],
    scenes: ['image_url', 'local_path'],
    storyboards: ['first_frame_image', 'last_frame_image', 'blocking_image', 'composed_image'],
    assets: ['url', 'local_path'],
    video_upscale_jobs: ['source_video_path', 'output_video_path'],
    subtitle_erase_jobs: ['source_video_path', 'output_video_path'],
    episodes: ['video_url', 'cover_url'],
  }
  for (const [t, cols] of Object.entries(tableCols)) {
    try { raw.prepare(`select 1 from ${t} limit 1`).get() } catch { continue }
    for (const c of cols) {
      let rows: any[] = []
      try { rows = raw.prepare(`select ${c} v from ${t} where ${c} is not null and ${c} like 'static/%'`).all() } catch { continue }
      for (const r of rows) {
        const v = String(r.v || '').replace(/^\/+/, '')
        if (!refs.has(v)) refs.set(v, [])
        refs.get(v)!.push(`${t}.${c}`)
      }
    }
  }
  raw.close()

  const gaps: Array<{ p: string; size: number; dramaId: number | null }> = []
  for (const p of refs.keys()) {
    const ossHas = byBase.has(path.basename(p))
    if (ossHas) continue
    const abs = path.join(DATA_ROOT, p)
    if (!fs.existsSync(abs)) continue
    gaps.push({ p, size: fs.statSync(abs).size, dramaId: resolveDramaIdForStaticPath(p) })
  }
  console.log(`强制补传缺口: ${gaps.length} 个 / ${fmt(gaps.reduce((a, b) => a + b.size, 0))}`)
  for (const g of gaps) console.log(' ', g.p, fmt(g.size), 'dramaId=' + g.dramaId)

  if (dryRun) { console.log('[dry-run] 不执行'); return }

  let ok = 0, fail = 0
  const failed: string[] = []
  for (const g of gaps) {
    try {
      const abs = path.join(DATA_ROOT, g.p)
      const objectKey = g.dramaId
        ? projectAssetObjectKey(g.dramaId, g.p)
        : `unknown/asset/${g.p.replace(/^static\//, '')}`
      await putLocalFileToOss(abs, objectKey)
      const ts = now()
      db.insert(schema.ossStaticMappings)
        .values({ localPath: g.p, objectKey, updatedAt: ts })
        .onConflictDoUpdate({ target: schema.ossStaticMappings.localPath, set: { objectKey, updatedAt: ts } })
        .run()
      // 同步实体表，避免 lookupOssObjectKey 再返回旧键
      db.update(schema.characters)
        .set({ ossObjectKey: objectKey, updatedAt: ts })
        .where(or(eq(schema.characters.imageUrl, g.p), eq(schema.characters.localPath, g.p)))
        .run()
      db.update(schema.scenes)
        .set({ ossObjectKey: objectKey, updatedAt: ts })
        .where(or(eq(schema.scenes.imageUrl, g.p), eq(schema.scenes.localPath, g.p)))
        .run()
      ok++
      console.log('OK', g.p, '->', objectKey)
    } catch (e: any) {
      fail++
      failed.push(g.p + ' :: ' + (e?.message || e))
      console.log('FAIL', g.p, e?.message || e)
    }
  }
  console.log(JSON.stringify({ total: gaps.length, ok, fail }, null, 2))
  if (failed.length) console.log(failed.join('\n'))
}

main().catch(e => { console.error(e); process.exit(1) })
