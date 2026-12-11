#!/usr/bin/env node
/**
 * 红果短剧 · 数据榜单日更上传（HTML L1 + jsonl L2）
 *
 * 用法:
 *   node upload.mjs 短剧数据总表-2026-11-13.html
 *   node upload.mjs ./今日.html --date 2026-11-13
 *   node upload.mjs --latest
 *   node upload.mjs dramas.jsonl --kind dramas
 *   node upload.mjs rank_snapshots.jsonl --kind ranks --date 2026-11-13
 *   node upload.mjs --l2 DIR          # 上传 DIR/dramas.jsonl + rank_snapshots.jsonl
 *
 * 环境变量（也可写同目录 .env）:
 *   DRAMA_RANKING_KEY   必填，后台「设置 → 数据榜单Key」生成的 drk_…
 *   DRAMA_RANKING_URL   可选，默认 https://ai.weikuaiche.cn/api/v1/drama-rankings/ingest
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function loadDotEnv() {
  const envPath = path.join(__dirname, '.env')
  if (!fs.existsSync(envPath)) return
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
    if (!m || process.env[m[1]] != null) continue
    process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
}

loadDotEnv()

const DEFAULT_URL = 'https://ai.weikuaiche.cn/api/v1/drama-rankings/ingest'

function parseArgs(argv) {
  const out = { file: null, date: null, latest: false, kind: null, l2: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--latest') out.latest = true
    else if (a === '--date' || a === '-d') out.date = String(argv[++i] || '').trim()
    else if (a === '--url') out.url = String(argv[++i] || '').trim()
    else if (a === '--key') out.key = String(argv[++i] || '').trim()
    else if (a === '--kind' || a === '-k') out.kind = String(argv[++i] || '').trim()
    else if (a === '--l2') out.l2 = String(argv[++i] || '').trim()
    else if (a === '--help' || a === '-h') out.help = true
    else if (!a.startsWith('-') && !out.file) out.file = a
  }
  return out
}

function findLatestHtml(dir) {
  const files = fs.readdirSync(dir)
    .filter((n) => (
      /^短剧数据总表-\d{4}-\d{2}-\d{2}\.html$/i.test(n)
      || /^红果短剧榜单总表-\d{4}-\d{2}-\d{2}\.html$/i.test(n)
      || /榜单.*\d{4}-\d{2}-\d{2}\.html$/i.test(n)
      || /数据总表.*\d{4}-\d{2}-\d{2}\.html$/i.test(n)
    ))
    .map((n) => {
      const full = path.join(dir, n)
      const m = n.match(/(\d{4}-\d{2}-\d{2})/)
      const prefer = /^短剧数据总表-/i.test(n) ? 2 : /^红果短剧榜单总表-/i.test(n) ? 1 : 0
      return { full, name: n, date: m?.[1] || '', mtime: fs.statSync(full).mtimeMs, prefer }
    })
    .sort((a, b) => (
      b.date.localeCompare(a.date)
      || b.prefer - a.prefer
      || b.mtime - a.mtime
    ))
  return files[0] || null
}

function extractDate(filePath, explicit) {
  if (explicit && /^\d{4}-\d{2}-\d{2}$/.test(explicit)) return explicit
  const m = path.basename(filePath).match(/(\d{4}-\d{2}-\d{2})/)
  if (m) return m[1]
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function detectKind(filePath, explicit) {
  if (explicit) {
    const k = explicit.toLowerCase()
    if (k === 'drama') return 'dramas'
    if (k === 'rank') return 'ranks'
    if (k === 'html' || k === 'dramas' || k === 'ranks') return k
  }
  const name = path.basename(filePath).toLowerCase()
  if (/\.html?$/.test(name)) return 'html'
  if (/drama/.test(name) && /\.(jsonl|json)$/.test(name)) return 'dramas'
  if (/rank/.test(name) && /\.(jsonl|json)$/.test(name)) return 'ranks'
  if (/\.(jsonl|json)$/.test(name)) return 'auto'
  return 'html'
}

function printHelp() {
  console.log(`数据榜单上传（HTML + L2 jsonl）

用法:
  node upload.mjs <html|jsonl> [--date YYYY-MM-DD] [--kind html|dramas|ranks]
  node upload.mjs --latest
  node upload.mjs --l2 <integration目录>

环境:
  DRAMA_RANKING_KEY   通讯 Key（drk_…）
  DRAMA_RANKING_URL   上传地址（可选）
`)
}

async function uploadOne({ url, key, filePath, date, kind }) {
  const buf = fs.readFileSync(filePath)
  if (buf.byteLength < 20) throw new Error(`文件过小: ${filePath}`)

  const resolvedKind = kind === 'auto' ? undefined : kind
  const mime = resolvedKind === 'html' || (!resolvedKind && /\.html?$/i.test(filePath))
    ? 'text/html; charset=utf-8'
    : 'application/x-ndjson; charset=utf-8'

  const form = new FormData()
  form.append('file', new Blob([buf], { type: mime }), path.basename(filePath))
  form.append('date', date)
  if (resolvedKind) form.append('kind', resolvedKind)

  console.log('上传中…', { url, date, kind: resolvedKind || 'auto', bytes: buf.byteLength, file: path.basename(filePath) })
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'X-Drama-Ranking-Key': key,
    },
    body: form,
  })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* raw */ }

  if (!res.ok || (json && json.code && json.code !== 200)) {
    throw new Error(`上传失败 ${res.status}: ${JSON.stringify(json || text.slice(0, 500))}`)
  }
  return json?.data || json
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    printHelp()
    return
  }

  const key = String(args.key || process.env.DRAMA_RANKING_KEY || '').trim()
  const url = String(args.url || process.env.DRAMA_RANKING_URL || DEFAULT_URL).trim()
  if (!key.startsWith('drk_')) {
    console.error('缺少有效通讯 Key。请在 .env 写 DRAMA_RANKING_KEY=drk_… 或传 --key')
    process.exit(1)
  }

  if (args.l2) {
    const dir = path.resolve(args.l2)
    const dramas = path.join(dir, 'dramas.jsonl')
    const ranks = path.join(dir, 'rank_snapshots.jsonl')
    if (!fs.existsSync(dramas)) {
      console.error('找不到 dramas.jsonl:', dramas)
      process.exit(1)
    }
    const date = args.date || extractDate(dramas, null)
    const r1 = await uploadOne({ url, key, filePath: dramas, date, kind: 'dramas' })
    console.log('剧目维表:', JSON.stringify(r1?.summary || r1, null, 2))
    if (fs.existsSync(ranks)) {
      const r2 = await uploadOne({ url, key, filePath: ranks, date, kind: 'ranks' })
      console.log('榜单快照:', JSON.stringify(r2?.summary || r2, null, 2))
    }
    console.log('L2 上传完成')
    return
  }

  let filePath = args.file ? path.resolve(args.file) : null
  if (args.latest || !filePath) {
    const hit = findLatestHtml(process.cwd()) || findLatestHtml(__dirname)
    if (!hit) {
      console.error('未找到榜单 HTML。请传入文件路径，或用 --l2 上传 integration')
      process.exit(1)
    }
    filePath = hit.full
    if (!args.date) args.date = hit.date
    console.log('选用文件:', filePath)
  }

  if (!fs.existsSync(filePath)) {
    console.error('文件不存在:', filePath)
    process.exit(1)
  }

  const date = extractDate(filePath, args.date)
  const kind = detectKind(filePath, args.kind)
  if (kind === 'html' && fs.statSync(filePath).size < 200) {
    console.error('文件过小，不像完整榜单 HTML')
    process.exit(1)
  }

  const data = await uploadOne({ url, key, filePath, date, kind })
  console.log('上传成功')
  console.log(JSON.stringify({
    message: data?.message,
    kind: data?.kind,
    created: data?.created,
    ranking_date: data?.meta?.ranking_date || data?.summary?.snapshot_date || data?.summary?.ranking_date || date,
    summary: data?.summary,
    html_url: data?.meta?.html_url,
  }, null, 2))
}

main().catch((err) => {
  console.error(err?.message || err)
  process.exit(1)
})
