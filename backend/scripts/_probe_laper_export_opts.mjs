import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-export.js`, 'utf8')
// find includeSceneNumbers / episode selection / filename
for (const n of [
  'includeSceneNumbers',
  'selectedEpisodes',
  'episodeIds',
  'allEpisodes',
  'filename',
  'fileName',
  'export.confirm',
  'handleConfirm',
  'onConfirm',
]) {
  let idx = 0
  let c = 0
  while (c < 3) {
    const i = s.indexOf(n, idx)
    if (i < 0) break
    console.log(`\n=== ${n} @${i} ===`)
    console.log(s.slice(Math.max(0, i - 100), i + 250).replace(/\n/g, ' '))
    idx = i + n.length
    c++
  }
}
