import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { splitScriptByEpisodeMarkers } from '../src/services/script-import-split.ts'

const root = path.dirname(fileURLToPath(import.meta.url))
const full = fs.readFileSync(path.join(root, '_tailor_script.txt'), 'utf8')
const idx = full.indexOf('第1集 夺店')
const body = idx >= 0 ? full.slice(idx) : full
const r = splitScriptByEpisodeMarkers(body)
console.log('ok', r.ok, 'reason', r.reason, 'eps', r.episodes?.length, 'preamble', r.preamble?.length)
if (r.episodes) {
  for (const ep of r.episodes) {
    console.log(`#${ep.episode_number} ${ep.title} chars=${ep.char_count} marker=${JSON.stringify(ep.marker)}`)
  }
}
