import fs from 'fs'
import { assertDialogueCoverage } from './_kongcheng_dialogue_coverage.mjs'

function shotsFrom(file) {
  const s = fs.readFileSync(file, 'utf8')
  const shots = []
  const re = /code:\s*'([^']+)'[\s\S]*?title:\s*'([^']+)'[\s\S]*?prompt:\s*`([\s\S]*?)`\s*,/g
  let m
  while ((m = re.exec(s))) shots.push({ code: m[1], title: m[2], prompt: m[3] })
  return shots
}

const coffee = shotsFrom(new URL('./kongcheng-ep1-coffee-patch-on-server.mjs', import.meta.url))
const ep2 = shotsFrom(new URL('./kongcheng-ep2-spark-on-server.mjs', import.meta.url))
const ep3 = shotsFrom(new URL('./kongcheng-ep3-spark-on-server.mjs', import.meta.url))
const ep4 = shotsFrom(new URL('./kongcheng-ep4-spark-on-server.mjs', import.meta.url))
console.log('coffee', coffee.map((s) => s.code).join(','))
console.log('ep2', ep2.map((s) => s.code).join(','))
console.log('ep3', ep3.map((s) => s.code).join(','))
console.log('ep4', ep4.map((s) => s.code).join(','))
assertDialogueCoverage(1, coffee, { extraKeys: ['scene1'] })
assertDialogueCoverage(2, ep2)
assertDialogueCoverage(3, ep3)
assertDialogueCoverage(4, ep4)
console.log('ALL_OK')
