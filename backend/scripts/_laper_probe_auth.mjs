import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const tokenPath = path.join(os.tmpdir(), 'laper-auth-token.json')
const raw = process.env.LAPER_TOKEN_JSON
if (!raw) {
  console.error('missing LAPER_TOKEN_JSON')
  process.exit(1)
}
fs.writeFileSync(tokenPath, raw, 'utf8')
const session = JSON.parse(raw)
const access = session.access_token
const headers = {
  Authorization: `Bearer ${access}`,
  'Content-Type': 'application/json',
  Accept: 'application/json',
}

async function post(url, body) {
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body ?? {}) })
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch { json = { raw: text.slice(0, 500) } }
  return { status: res.status, json }
}

const list = await post('https://api.laper.ai/api/v1/projects/list', {})
console.log('list status', list.status)
console.log(JSON.stringify(list.json, null, 2).slice(0, 4000))

const profile = await post('https://api.laper.ai/api/v1/user/profile/detail', {})
console.log('\nprofile status', profile.status)
console.log(JSON.stringify(profile.json, null, 2).slice(0, 1500))

const credits = await post('https://api.laper.ai/api/v1/user/credits/balance', {})
console.log('\ncredits status', credits.status)
console.log(JSON.stringify(credits.json, null, 2).slice(0, 800))
