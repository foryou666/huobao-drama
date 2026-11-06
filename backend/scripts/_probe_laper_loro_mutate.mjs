import fs from 'node:fs'
import { LoroDoc } from 'loro-crdt'

const session = JSON.parse(fs.readFileSync(`${process.env.TEMP}/laper-auth-token.json`, 'utf8'))
const access = session.access_token
const projectId = '4a51ea1d-0863-4e4e-8708-a4abae9772f6'

const res = await fetch('https://lorosync.laper.ai/api/v1/loro/snapshot', {
  method: 'POST',
  headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ project_id: projectId }),
  signal: AbortSignal.timeout(60000),
})
const json = await res.json()
const bytes = Buffer.from(json.snapshot, 'base64')
const doc = new LoroDoc()
doc.import(bytes)

// explore container paths
console.log('peerId', doc.peerId)
const top = doc.toJSON()
console.log('keys', Object.keys(top))
const ep0 = top.episodes[0]
console.log('ep0 keys', Object.keys(ep0))
console.log('plate keys', Object.keys(ep0.plateScript || {}))
const child0 = ep0.plateScript?.children?.[0]
console.log('child0', JSON.stringify(child0, null, 2)?.slice(0, 500))

// try getByPath style
try {
  const map = doc.getMap('root')
  console.log('root map', map?.toJSON?.())
} catch (e) {
  console.log('no root map', e.message)
}

// shallow dump of doc frontiers / version
console.log('oplog frontiers', doc.oplogFrontiers?.())
console.log('version', doc.version?.())

// Try accessing via getList
for (const key of ['episodes', 'Episodes', 'state']) {
  try {
    const list = doc.getList(key)
    console.log('getList', key, list?.length, typeof list?.toJSON)
    if (list) console.log(JSON.stringify(list.toJSON?.() ?? list, null, 2).slice(0, 300))
  } catch (e) {
    console.log('getList fail', key, e.message)
  }
}
