/**
 * Probe 橙星 for Seedance 2.5 model ids (no token printed).
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'

const APP = '/opt/hongguoduanju'
process.chdir(path.join(APP, 'backend'))
function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    const k = m[1]
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(k in process.env) || !String(process.env[k] || '').trim()) process.env[k] = v
  }
}
loadEnvFile(path.join(APP, 'backend/.env'))

const { getFunshionWebSession } = await import(
  pathToFileURL(path.join(APP, 'backend/src/services/funshion-web-session.ts')).href
)
const { resolveFunshionApiBaseUrl, normalizeFunshionAuthHeader } = await import(
  pathToFileURL(path.join(APP, 'backend/src/constants/funshion-web.ts')).href
)

const session = getFunshionWebSession()
if (!session) {
  console.log('no session')
  process.exit(1)
}
const base = resolveFunshionApiBaseUrl(session.baseUrl)
const token = normalizeFunshionAuthHeader(session.token)
console.log('base', base, 'token_len', token.length, 'project', session.projectId || '')

async function req(pathName, init = {}) {
  const url = `${base}${pathName.startsWith('/') ? pathName : `/${pathName}`}`
  const headers = {
    Authorization: token,
    Accept: 'application/json, text/plain, */*',
    Origin: base,
    Referer: `${base}/ai-app/video`,
    'User-Agent': 'Mozilla/5.0',
    ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers || {}),
  }
  const resp = await fetch(url, { ...init, headers })
  const text = await resp.text()
  let payload = text
  try { payload = JSON.parse(text) } catch { /* keep text */ }
  return { status: resp.status, payload }
}

function snippet(payload, n = 400) {
  const s = typeof payload === 'string' ? payload : JSON.stringify(payload)
  return s.slice(0, n).replace(/Bearer\s+[A-Za-z0-9._-]+/g, 'Bearer <redacted>')
}

const paths = [
  '/service/workflow/common/model/list',
  '/service/workflow/project/appbox/video/models',
  '/service/workflow/project/appbox/video/options',
  '/service/ai/app/video/models',
  '/service/workflow/storyboard/ai/video/models',
  '/service/workflow/common/dict/video-model',
  '/service/workflow/project/appbox/config',
]

for (const p of paths) {
  try {
    const r = await req(p)
    console.log('GET', p, r.status, snippet(r.payload, 240))
  } catch (e) {
    console.log('GET', p, 'ERR', e.message)
  }
}

// homepage / video page scripts mentioning 2.5
try {
  const htmlResp = await fetch(`${base}/ai-app/video`, {
    headers: { Authorization: token, 'User-Agent': 'Mozilla/5.0' },
  })
  const html = await htmlResp.text()
  const scripts = [...html.matchAll(/src="([^"]+\.js[^"]*)"/g)].map(m => m[1]).slice(0, 20)
  console.log('html', htmlResp.status, 'scripts', scripts.length)
  const hits = []
  for (const src of scripts) {
    const url = src.startsWith('http') ? src : (src.startsWith('/') ? `${base}${src}` : `${base}/${src}`)
    try {
      const js = await (await fetch(url)).text()
      if (/2\.5|seedance|doubao-2/i.test(js)) {
        const m = js.match(/doubao[-_][a-zA-Z0-9._-]{0,40}|seedance[-_][a-zA-Z0-9._-]{0,40}|2\.5[^,]{0,40}/gi)
        hits.push({ src: url.slice(-80), uniq: [...new Set(m || [])].slice(0, 30) })
      }
    } catch { /* ignore */ }
  }
  console.log('js_hits', JSON.stringify(hits, null, 2))
} catch (e) {
  console.log('html err', e.message)
}
