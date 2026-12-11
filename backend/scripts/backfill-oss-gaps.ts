/**
 * 只补传"业务引用 + 本地存在 + OSS 缺失"的文件
 *   npx tsx scripts/backfill-oss-gaps.ts --dry-run
 *   npx tsx scripts/backfill-oss-gaps.ts
 */
import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'
import 'dotenv/config'
import { isOssConfigured } from '../src/utils/oss-upload.js'
import { trySyncStaticToOss } from '../src/utils/oss-entity-sync.js'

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

function main() {
  if (!isOssConfigured()) {
    console.error('OSS 未配置')
    process.exit(1)
  }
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
  console.log('OSS keys:', keys.size)

  const db = new Database(DB_PATH, { readonly: true })
  const map = new Map<string, string>(
    db.prepare('select local_path, object_key from oss_static_mappings').all().map((r: any) => [r.local_path, r.object_key]),
  )

  const refs = new Map<string, string[]>()
  const collect = (t: string, c: string) => {
    let rows: any[] = []
    try {
      rows = db.prepare(`select ${c} v from ${t} where ${c} is not null and ${c} like 'static/%'`).all()
    } catch { return }
    for (const r of rows) {
      const v = String(r.v || '').replace(/^\/+/, '')
      if (!refs.has(v)) refs.set(v, [])
      refs.get(v)!.push(`${t}.${c}`)
    }
  }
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
    try { db.prepare(`select 1 from ${t} limit 1`).get() } catch { continue }
    for (const c of cols) collect(t, c)
  }
  db.close()
  console.log('DB 引用路径:', refs.size)

  const gaps: Array<{ p: string; size: number; where: string[] }> = []
  for (const [p, where] of refs) {
    const m = map.get(p)
    const ossHas = (m && keys.has(m)) || byBase.has(path.basename(p))
    if (ossHas) continue
    const abs = path.join(DATA_ROOT, p)
    if (!fs.existsSync(abs)) continue
    gaps.push({ p, size: fs.statSync(abs).size, where })
  }
  const total = gaps.reduce((a, b) => a + b.size, 0)
  console.log(`缺口文件: ${gaps.length} 个 / ${fmt(total)}`)
  const byDir: Record<string, { n: number; b: number }> = {}
  for (const g of gaps) {
    const d = g.p.split('/').slice(0, 2).join('/')
    if (!byDir[d]) byDir[d] = { n: 0, b: 0 }
    byDir[d].n++
    byDir[d].b += g.size
  }
  for (const [d, s] of Object.entries(byDir).sort((a, b) => b[1].b - a[1].b)) {
    console.log('  ' + d.padEnd(22), 'n=' + String(s.n).padStart(4), fmt(s.b))
  }

  if (dryRun) {
    console.log('\n[dry-run] 不实际上传')
    console.log('样本:', gaps.slice(0, 12).map(g => g.p + ' ' + fmt(g.size)).join('\n'))
    return
  }

  void (async () => {
    let ok = 0, skip = 0, fail = 0, bytes = 0
    const failed: string[] = []
    const started = Date.now()
    for (const g of gaps) {
      try {
        const key = await trySyncStaticToOss(g.p)
        if (key) { ok++; bytes += g.size } else { skip++ }
      } catch (e: any) {
        fail++
        failed.push(g.p + ' :: ' + (e?.message || e))
      }
      if ((ok + skip + fail) % 25 === 0) {
        console.log(`进度 ${ok + skip + fail}/${gaps.length} ok=${ok} skip=${skip} fail=${fail}`)
      }
    }
    console.log('\n=== 补传完成 ===')
    console.log(JSON.stringify({ total: gaps.length, ok, skip, fail, bytes: fmt(bytes), elapsedSec: ((Date.now() - started) / 1000).toFixed(1) }, null, 2))
    if (failed.length) {
      console.log('--- 失败明细 ---')
      console.log(failed.slice(0, 40).join('\n'))
    }
  })()
}

main()
