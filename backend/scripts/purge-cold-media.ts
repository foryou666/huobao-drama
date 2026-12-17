/**
 * 冷热分层清理执行器 —— 默认 dry-run，只有显式 --apply 才会删除
 *
 *   npx tsx scripts/purge-cold-media.ts                       # 只统计无损档
 *   npx tsx scripts/purge-cold-media.ts --tier=all            # 统计无损+有损
 *   npx tsx scripts/purge-cold-media.ts --days=60 --tier=all
 *   npx tsx scripts/purge-cold-media.ts --tier=exact --apply  # 真正删除
 *
 * 删除前逐条复查：OSS 上必须有该对象；tier=exact 还要求字节数与本地完全一致。
 * tier=lossy 表示 OSS 副本是上传时压缩过的图片（≤1920px / q78），删掉后
 * ensureLocalMediaPath 拉回来的是压缩版，不再有原始分辨率。
 */
import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'

const DB_PATH = process.env.DB_PATH || '/opt/hongguoduanju/data/huobao_drama.db'
const DATA_ROOT = process.env.STATIC_ROOT || '/opt/hongguoduanju/data'
const STATIC_ROOT = path.join(DATA_ROOT, 'static')
const OSS_LIST = process.env.OSS_LIST || '/tmp/oss-keys.txt'

const argOf = (name: string, def: string) => {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`))
  return hit ? hit.split('=').slice(1).join('=') : def
}
const COLD_DAYS = Number(argOf('days', '30'))
const TIER = argOf('tier', 'exact') as 'exact' | 'all'
const APPLY = process.argv.includes('--apply')
const LIMIT = Number(argOf('limit', '0'))
const MANIFEST = argOf('manifest', '')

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
  const ossSize = new Map<string, number>()
  const assetBase = new Map<string, string>()
  const refBase = new Map<string, string>()
  const subBase = new Map<string, string>()
  const unknownRel = new Map<string, string>()
  for (const line of fs.readFileSync(OSS_LIST, 'utf8').split('\n')) {
    if (!line) continue
    const i = line.indexOf('\t')
    const k = line.slice(0, i)
    ossSize.set(k, Number(line.slice(i + 1)) || 0)
    const p = k.split('/')
    const b = p[p.length - 1]
    if (p.length >= 3 && p[p.length - 2] === 'asset') assetBase.set(b, k)
    else if (p.length >= 2 && p[p.length - 2] === 'reference') refBase.set(b, k)
    else if (p.length >= 3 && p[p.length - 2] === 'subtitle-removed' && p[p.length - 3] === 'tool') subBase.set(b, k)
    if (k.startsWith('unknown/asset/')) unknownRel.set(k.slice('unknown/asset/'.length), k)
  }
  console.log('OSS keys:', ossSize.size)

  const db = new Database(DB_PATH, { readonly: true })
  const mapping = new Map<string, string>(
    db.prepare('select local_path, object_key from oss_static_mappings').all().map((r: any) => [r.local_path, r.object_key]),
  )
  const busy = new Set<string>()
  const takeBusy = (sql: string) => {
    try {
      for (const r of db.prepare(sql).all() as any[]) {
        for (const v of Object.values(r)) {
          const s = String(v || '').replace(/^\/+/, '')
          if (s) busy.add(s)
        }
      }
    } catch { /* ignore */ }
  }
  takeBusy("select source_video_path, output_video_path from video_upscale_jobs where status in ('pending','processing','running')")
  takeBusy("select source_video_path, output_video_path from subtitle_erase_jobs where status in ('pending','processing','running')")
  db.close()

  const only = MANIFEST && fs.existsSync(MANIFEST)
    ? new Set(fs.readFileSync(MANIFEST, 'utf8').split('\n').filter(Boolean).map(l => l.split('\t')[0]))
    : null

  const files: string[] = []
  walk(STATIC_ROOT, files)
  const now = Date.now()
  const coldMs = COLD_DAYS * 86400000

  const targets: Array<{ abs: string; rel: string; size: number; tier: string }> = []
  let scanned = 0
  for (const abs of files) {
    let st: fs.Stats
    try { st = fs.statSync(abs) } catch { continue }
    const rel = path.relative(DATA_ROOT, abs).split(path.sep).join('/')
    if (!rel.startsWith('static/')) continue
    if (only && !only.has(rel)) continue
    if (now - st.mtimeMs < coldMs) continue
    if (busy.has(rel)) continue
    scanned++

    const m = mapping.get(rel)
    const base = path.basename(rel)
    const cands: string[] = []
    if (m && !m.includes('unknown/asset/')) cands.push(m)
    else if (m) cands.push(m)
    const u = unknownRel.get(rel.replace(/^static\//, ''))
    if (u) cands.push(u)
    if (rel.startsWith('static/uploads/') && refBase.has(base)) cands.push(refBase.get(base)!)
    if (rel.startsWith('static/videos/subtitle-removed/') && subBase.has(base)) cands.push(subBase.get(base)!)
    if (assetBase.has(base)) cands.push(assetBase.get(base)!)
    const key = cands.find(k => ossSize.has(k))
    if (!key) continue

    const os = ossSize.get(key)!
    if (os > st.size) continue // 大小异常，保守跳过
    const tier = os === st.size ? 'exact' : 'lossy'
    if (TIER === 'exact' && tier !== 'exact') continue
    targets.push({ abs, rel, size: st.size, tier })
    if (LIMIT && targets.length >= LIMIT) break
  }

  const byKind: Record<string, { n: number; b: number }> = {}
  let bytes = 0
  for (const t of targets) {
    const kind = t.rel.split('/').slice(0, 2).join('/')
    if (!byKind[kind]) byKind[kind] = { n: 0, b: 0 }
    byKind[kind].n++
    byKind[kind].b += t.size
    bytes += t.size
  }
  console.log(`\n=== 目标（>${COLD_DAYS} 天，tier=${TIER}）===`)
  for (const [k, s] of Object.entries(byKind).sort((a, b) => b[1].b - a[1].b)) {
    console.log('  ' + k.padEnd(26), 'n=' + String(s.n).padStart(6), fmt(s.b).padStart(10))
  }
  console.log('  合计 n=' + targets.length, fmt(bytes))

  if (!APPLY) {
    console.log('\n[dry-run] 未删除。确认后加 --apply 执行。')
    return
  }

  let ok = 0, fail = 0, freed = 0
  const failed: string[] = []
  for (const t of targets) {
    try {
      const st = fs.statSync(t.abs)
      fs.unlinkSync(t.abs)
      ok++
      freed += st.size
    } catch (e: any) {
      fail++
      if (failed.length < 30) failed.push(t.rel + ' :: ' + (e?.message || e))
    }
    if ((ok + fail) % 1000 === 0) console.log(`进度 ${ok + fail}/${targets.length} ok=${ok} fail=${fail} freed=${fmt(freed)}`)
  }
  console.log('\n=== 完成 ===')
  console.log(JSON.stringify({ tier: TIER, coldDays: COLD_DAYS, total: targets.length, ok, fail, freed: fmt(freed) }, null, 2))
  if (failed.length) console.log('失败样本:\n' + failed.join('\n'))
}

main()
