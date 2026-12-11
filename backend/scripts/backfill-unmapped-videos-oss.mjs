/**
 * 仅补传：video_generations 有 local_path(static/videos) 但无 oss_static_mappings 的成片
 *
 *   npx tsx scripts/backfill-unmapped-videos-oss.mjs --dry-run
 *   npx tsx scripts/backfill-unmapped-videos-oss.mjs
 */
import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { eq } from 'drizzle-orm'
import { db, schema } from '../src/db/index.js'
import { isOssConfigured, lookupOssObjectKey } from '../src/utils/oss-upload.js'
import { getAbsolutePath } from '../src/utils/storage.js'
import { trySyncStaticToOss } from '../src/utils/oss-entity-sync.js'

const dryRun = process.argv.includes('--dry-run')
const __dirname = path.dirname(fileURLToPath(import.meta.url))

function formatBytes(n) {
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(2)} GB`
}

async function main() {
  console.log('=== 补传未映射成片 → OSS ===')
  console.log('dryRun:', dryRun)

  if (!isOssConfigured()) {
    console.error('OSS 未配置')
    process.exit(1)
  }

  const rows = db
    .select({
      id: schema.videoGenerations.id,
      localPath: schema.videoGenerations.localPath,
      dramaId: schema.videoGenerations.dramaId,
      provider: schema.videoGenerations.provider,
    })
    .from(schema.videoGenerations)
    .all()
    .filter((r) => {
      const p = String(r.localPath || '').replace(/^\/+/, '')
      if (!p.startsWith('static/videos/')) return false
      return !lookupOssObjectKey(p)
    })

  // 去重 path（同一文件可能被多条引用）
  const byPath = new Map()
  for (const r of rows) {
    const p = String(r.localPath || '').replace(/^\/+/, '')
    if (!byPath.has(p)) byPath.set(p, r)
  }
  const targets = [...byPath.values()]
  console.log(`待处理: ${targets.length} 个路径（来自 ${rows.length} 条记录）`)

  let uploaded = 0
  let skippedMissing = 0
  let skippedMapped = 0
  let failed = 0
  let bytes = 0
  const failures = []
  const started = Date.now()

  for (let i = 0; i < targets.length; i++) {
    const row = targets[i]
    const localPath = String(row.localPath || '').replace(/^\/+/, '')
    const abs = getAbsolutePath(localPath)

    if (lookupOssObjectKey(localPath)) {
      skippedMapped++
      continue
    }
    if (!abs || !fs.existsSync(abs)) {
      skippedMissing++
      console.warn(`[missing] #${row.id} ${localPath}`)
      continue
    }

    const size = fs.statSync(abs).size
    if (dryRun) {
      console.log(`[dry-run] #${row.id} ${localPath} ${formatBytes(size)} provider=${row.provider || '?'}`)
      uploaded++
      bytes += size
      continue
    }

    try {
      const key = await trySyncStaticToOss(localPath, row.dramaId)
      if (key || lookupOssObjectKey(localPath)) {
        uploaded++
        bytes += size
        if (uploaded % 10 === 0 || i === targets.length - 1) {
          console.log(`进度 ${uploaded}/${targets.length} … #${row.id} ${path.basename(localPath)}`)
        }
      } else {
        failed++
        failures.push({ id: row.id, localPath, error: 'sync returned null' })
        console.warn(`[fail] #${row.id} ${localPath} sync returned null`)
      }
    } catch (err) {
      failed++
      const msg = err?.message || String(err)
      failures.push({ id: row.id, localPath, error: msg })
      console.warn(`[fail] #${row.id} ${localPath}`, msg)
    }
  }

  const still = db
    .select({ localPath: schema.videoGenerations.localPath })
    .from(schema.videoGenerations)
    .all()
    .filter((r) => {
      const p = String(r.localPath || '').replace(/^\/+/, '')
      return p.startsWith('static/videos/') && !lookupOssObjectKey(p)
    }).length

  console.log('\n=== 完成 ===')
  console.log(JSON.stringify({
    targets: targets.length,
    uploaded,
    skippedMissing,
    skippedMapped,
    failed,
    bytes: formatBytes(bytes),
    stillUnmappedInDb: still,
    elapsedSec: ((Date.now() - started) / 1000).toFixed(1),
    failures: failures.slice(0, 20),
  }, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
