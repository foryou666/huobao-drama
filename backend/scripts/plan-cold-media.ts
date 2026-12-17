/**
 * 冷热分层清理 —— 只产出清单，不删除任何文件
 *
 *   npx tsx scripts/plan-cold-media.ts                 # 默认 30 天为冷数据
 *   npx tsx scripts/plan-cold-media.ts --days=60
 *   npx tsx scripts/plan-cold-media.ts --manifest=/tmp/cold-media.txt
 *
 * 判定为"可删候选"必须同时满足：
 *   1) 未被最近 N 天修改（冷数据）
 *   2) OSS 上确有对应对象（映射命中，或同 basename 在 OSS 清单里）
 *   3) 不是缓存目录 / 不是正在进行中的任务产物
 */
import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'

const DB_PATH = process.env.DB_PATH || '/opt/hongguoduanju/data/huobao_drama.db'
const DATA_ROOT = process.env.STATIC_ROOT || '/opt/hongguoduanju/data'
const STATIC_ROOT = path.join(DATA_ROOT, 'static')
const OSS_LIST = process.env.OSS_LIST || '/tmp/oss-keys.txt'

const argDays = process.argv.find(a => a.startsWith('--days='))
const COLD_DAYS = Number(argDays?.split('=')[1] || 30)
const argManifest = process.argv.find(a => a.startsWith('--manifest='))
const MANIFEST = argManifest?.split('=')[1] || '/tmp/cold-media-manifest.txt'

function fmt(n: number) {
  if (n < 1024) return n + ' B'
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB'
  if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB'
  return (n / 1073741824).toFixed(2) + ' GB'
}

function walk(dir: string, out: string[]) {
  let entries: fs.Dirent[]
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const e of entries) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.isFile()) out.push(p)
  }
}

function main() {
  if (!fs.existsSync(OSS_LIST)) {
    console.error('缺少 OSS 清单:', OSS_LIST)
    process.exit(1)
  }
  const keys = new Set<string>()
  // 与运行时 findExistingOssObjectKey 的候选规则保持一致：
  // {dramaId}/asset/{basename}、reference/{basename}、tool/subtitle-removed/{basename}、unknown/asset/{相对路径}
  const assetBasenames = new Set<string>()
  const referenceBasenames = new Set<string>()
  const subtitleBasenames = new Set<string>()
  const unknownRel = new Set<string>()
  for (const line of fs.readFileSync(OSS_LIST, 'utf8').split('\n')) {
    if (!line) continue
    const k = line.slice(0, line.indexOf('\t'))
    keys.add(k)
    const parts = k.split('/')
    const base = parts[parts.length - 1]
    if (parts.length >= 3 && parts[parts.length - 2] === 'asset') assetBasenames.add(base)
    else if (parts.length >= 2 && parts[parts.length - 2] === 'reference') referenceBasenames.add(base)
    else if (parts.length >= 3 && parts[parts.length - 2] === 'subtitle-removed' && parts[parts.length - 3] === 'tool') subtitleBasenames.add(base)
    if (k.startsWith('unknown/asset/')) unknownRel.add(k.slice('unknown/asset/'.length))
  }
  console.log('OSS keys:', keys.size, '| asset 后缀', assetBasenames.size, '| reference', referenceBasenames.size)

  const db = new Database(DB_PATH, { readonly: true })
  const mapping = new Map<string, string>(
    db.prepare('select local_path, object_key from oss_static_mappings').all().map((r: any) => [r.local_path, r.object_key]),
  )

  // 进行中的任务产物，禁止纳入清理
  const busy = new Set<string>()
  const takeBusy = (sql: string) => {
    try {
      for (const r of db.prepare(sql).all() as any[]) {
        for (const v of Object.values(r)) {
          const s = String(v || '').replace(/^\/+/, '')
          if (s) busy.add(s)
        }
      }
    } catch { /* 表结构不存在则跳过 */ }
  }
  takeBusy("select source_video_path, output_video_path from video_upscale_jobs where status in ('pending','processing','running')")
  takeBusy("select source_video_path, output_video_path from subtitle_erase_jobs where status in ('pending','processing','running')")
  db.close()

  const files: string[] = []
  walk(STATIC_ROOT, files)
  console.log('本地文件:', files.length)

  const now = Date.now()
  const COLD_MS = COLD_DAYS * 86400000
  const buckets = [7, 30, 60, 90, 180]
  const freeAt: Record<number, { n: number; b: number }> = {}
  for (const d of buckets) freeAt[d] = { n: 0, b: 0 }

  type Row = { abs: string; rel: string; size: number; mtime: number; covered: boolean; kind: string }
  const coldCovered: Row[] = []
  const coldUncovered: Row[] = []
  const hot: Row[] = []
  let totalBytes = 0
  const dirStat: Record<string, { n: number; b: number; coveredB: number }> = {}

  for (const abs of files) {
    let st: fs.Stats
    try { st = fs.statSync(abs) } catch { continue }
    const rel = path.relative(DATA_ROOT, abs).split(path.sep).join('/')
    if (rel.startsWith('.oss-cache/')) continue
    if (!rel.startsWith('static/')) continue
    const kind = rel.split('/').slice(0, 2).join('/')
    const base = path.basename(rel)
    const mappedKey = mapping.get(rel)
    const covered = !!(
      (mappedKey && keys.has(mappedKey))
      || unknownRel.has(rel.replace(/^static\//, ''))
      || assetBasenames.has(base)
      || referenceBasenames.has(base)
      || subtitleBasenames.has(base)
    )
    const ageMs = now - st.mtimeMs

    totalBytes += st.size
    if (!dirStat[kind]) dirStat[kind] = { n: 0, b: 0, coveredB: 0 }
    dirStat[kind].n++
    dirStat[kind].b += st.size
    if (covered) dirStat[kind].coveredB += st.size

    const row: Row = { abs, rel, size: st.size, mtime: st.mtimeMs, covered, kind }
    if (ageMs < COLD_MS) { hot.push(row); continue }
    if (busy.has(rel)) { hot.push(row); continue }
    if (covered) coldCovered.push(row)
    else coldUncovered.push(row)

    if (covered) {
      for (const d of buckets) {
        if (ageMs >= d * 86400000) {
          freeAt[d].n++
          freeAt[d].b += st.size
        }
      }
    }
  }

  console.log('\n=== 目录盘点 ===')
  for (const [d, s] of Object.entries(dirStat).sort((a, b) => b[1].b - a[1].b)) {
    const pct = s.b ? ((s.coveredB / s.b) * 100).toFixed(0) : '0'
    console.log(
      '  ' + d.padEnd(26),
      'n=' + String(s.n).padStart(6),
      fmt(s.b).padStart(10),
      ' OSS覆盖 ' + pct + '%',
    )
  }
  console.log('  ' + '合计'.padEnd(24), fmt(totalBytes))

  console.log(`\n=== 冷数据（>${COLD_DAYS} 天）分层可释放量 ===`)
  for (const d of buckets) {
    console.log('  超过 ' + String(d).padStart(3) + ' 天可删: n=' + String(freeAt[d].n).padStart(6), fmt(freeAt[d].b).padStart(10))
  }

  console.log('\n=== 本次候选（>' + COLD_DAYS + ' 天 且 OSS 已有） ===')
  const candBytes = coldCovered.reduce((a, b) => a + b.size, 0)
  const byKind: Record<string, { n: number; b: number }> = {}
  for (const r of coldCovered) {
    if (!byKind[r.kind]) byKind[r.kind] = { n: 0, b: 0 }
    byKind[r.kind].n++
    byKind[r.kind].b += r.size
  }
  for (const [d, s] of Object.entries(byKind).sort((a, b) => b[1].b - a[1].b)) {
    console.log('  ' + d.padEnd(26), 'n=' + String(s.n).padStart(6), fmt(s.b).padStart(10))
  }
  console.log('  合计 n=' + coldCovered.length, fmt(candBytes))

  const keepBytes = coldUncovered.reduce((a, b) => a + b.size, 0)
  const keepByKind: Record<string, { n: number; b: number }> = {}
  for (const r of coldUncovered) {
    if (!keepByKind[r.kind]) keepByKind[r.kind] = { n: 0, b: 0 }
    keepByKind[r.kind].n++
    keepByKind[r.kind].b += r.size
  }
  console.log('\n=== 不可删（冷数据但 OSS 无副本，需先补传或保留） ===')
  for (const [d, s] of Object.entries(keepByKind).sort((a, b) => b[1].b - a[1].b)) {
    console.log('  ' + d.padEnd(26), 'n=' + String(s.n).padStart(6), fmt(s.b).padStart(10))
  }
  console.log('  合计 n=' + coldUncovered.length, fmt(keepBytes))

  const hotBytes = hot.reduce((a, b) => a + b.size, 0)
  console.log('\n=== 热数据（保留） ===')
  console.log('  n=' + hot.length, fmt(hotBytes))

  const lines = coldCovered
    .sort((a, b) => b.size - a.size)
    .map(r => `${r.rel}\t${r.size}\t${new Date(r.mtime).toISOString().slice(0, 10)}\t${r.covered ? 'oss' : 'none'}`)
  fs.writeFileSync(MANIFEST, lines.join('\n') + '\n')
  console.log('\n清单已写入:', MANIFEST, '(' + lines.length + ' 行)')
  console.log('\n[dry-run] 未删除任何文件')
}

main()
