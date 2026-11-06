/**
 * 一次性：从样片原片提取背景音乐，写到 data/wedding-skill-prep/<skill>/music.m4a。
 * 与预切片段同一时间轴（从 0 秒起），线上按成片时长裁剪后混音。
 * 用法：node backend/scripts/extract-wedding-skill-music.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawnSync } from 'child_process'
import ffmpegStatic from 'ffmpeg-static'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const showcase = path.join(root, 'frontend', 'public', 'wedding-showcase')
const prep = path.join(root, 'data', 'wedding-skill-prep')
const skillsSrc = fs.readFileSync(path.join(root, 'backend', 'src', 'data', 'wedding-film-skills.ts'), 'utf8')

const skills = [...skillsSrc.matchAll(/id:\s*'([^']+)',[\s\S]*?file:\s*'([^']+)'/g)]
  .map((m) => ({ id: m[1], file: m[2] }))

let ok = 0
for (const { id, file } of skills) {
  const src = path.join(showcase, file)
  const dir = path.join(prep, id)
  if (!fs.existsSync(src) || !fs.existsSync(dir)) {
    console.log(`skip ${id}: source or prep dir missing`)
    continue
  }
  const probe = spawnSync(ffmpegStatic, ['-hide_banner', '-i', src], { encoding: 'utf8' })
  if (!/Stream #\d+:\d+.*Audio:/.test(probe.stderr || '')) {
    console.log(`skip ${id}: no audio track`)
    continue
  }
  const out = path.join(dir, 'music.m4a')
  const r = spawnSync(ffmpegStatic, ['-y', '-hide_banner', '-loglevel', 'error', '-i', src, '-vn', '-map', '0:a:0', '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-movflags', '+faststart', out], { encoding: 'utf8' })
  if (r.status !== 0 || !fs.existsSync(out)) {
    console.error(`fail ${id}: ${r.stderr}`)
    process.exitCode = 1
    continue
  }
  ok += 1
  console.log(`ok ${id} ${(fs.statSync(out).size / 1048576).toFixed(1)}MB`)
}
console.log(`extracted ${ok}/${skills.length}`)
