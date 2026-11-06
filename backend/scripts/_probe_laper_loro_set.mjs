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
const snap = await res.json()
const doc = new LoroDoc()
doc.import(Buffer.from(snap.snapshot, 'base64'))

const episodes = doc.getList('episodes')
console.log('episodes len', episodes.length)
const ep0 = episodes.get(0)
console.log('ep0 type', ep0?.constructor?.name, typeof ep0)
console.log('ep0 keys', ep0 && typeof ep0.keys === 'function' ? [...ep0.keys()] : Object.keys(ep0 || {}))

const title = ep0.get('title')
console.log('title', title, typeof title)

const plate = ep0.get('plateScript')
console.log('plate type', plate?.constructor?.name)
console.log('plate keys', plate && typeof plate.keys === 'function' ? [...plate.keys()] : null)

const children = plate.get('children')
console.log('children type', children?.constructor?.name, 'len', children?.length)

const c1 = children.get(1)
console.log('c1 type', c1?.constructor?.name)
console.log('c1 keys', c1 && typeof c1.keys === 'function' ? [...c1.keys()] : null)
console.log('c1 json', JSON.stringify(c1?.toJSON?.() ?? c1))

// try set text on a dialogue/action node
const n = children.length
for (let i = 0; i < Math.min(n, 20); i++) {
  const node = children.get(i)
  const json = node?.toJSON?.() ?? node
  const type = json?.nodeName
  const text = typeof json?.children === 'string' ? json.children : ''
  if (text && type && type !== 'tips') {
    console.log('sample', i, type, text.slice(0, 40))
    // try mutate
    if (typeof node.get === 'function') {
      const ch = node.get('children')
      console.log('children field type', ch?.constructor?.name, ch)
      if (typeof ch === 'string') {
        node.set('children', text + '【测试】')
        console.log('set string ok', node.get('children'))
      } else if (ch && typeof ch.toString === 'function') {
        console.log('ch methods', Object.getOwnPropertyNames(Object.getPrototypeOf(ch)).slice(0, 30))
      }
    }
    break
  }
}

doc.commit()
const exported = doc.export({ mode: 'snapshot' })
console.log('exported bytes', exported.byteLength)
