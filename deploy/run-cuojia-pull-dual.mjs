/**
 * 启动两个并行下载进程：
 * 1) 第1–40集 → Z:\错嫁有喜\视频素材
 * 2) 第41–80集 → 同目录、同命名
 * 用法：node deploy/run-cuojia-pull-dual.mjs
 */
import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const logDir = path.join(root, 'data', 'tmp')
fs.mkdirSync(logDir, { recursive: true })

const jobs = [
  { name: '1-40', env: { CUOJIA_EP_START: '1', CUOJIA_EP_END: '40' }, log: 'cuojia-pull-1-40.log' },
  { name: '41-80', env: { CUOJIA_EP_START: '41', CUOJIA_EP_END: '80' }, log: 'cuojia-pull-41-80.log' },
]

for (const job of jobs) {
  const logPath = path.join(logDir, job.log)
  const out = fs.openSync(logPath, 'a')
  const child = spawn(process.execPath, [path.join(root, 'deploy', 'pull-cuojia-videos.mjs')], {
    cwd: root,
    env: { ...process.env, ...job.env },
    detached: true,
    stdio: ['ignore', out, out],
  })
  child.unref()
  fs.writeFileSync(path.join(logDir, `cuojia-pull-${job.name}.pid`), String(child.pid))
  console.log('started', job.name, 'pid', child.pid, 'log', logPath)
}

console.log('OUT', 'Z:\\错嫁有喜\\视频素材')
