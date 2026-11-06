import Database from 'better-sqlite3'
import { getXyqWebSession } from '../src/services/xyq-web-session.js'
import { decodeXyqTaskId, xyqJsonRequest } from '../src/services/xyq-web-client.js'
import { resolveXyqSessionForStyle } from '../src/utils/xyq-web-video-options.js'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const row = db.prepare(`SELECT task_id, style, error_msg FROM video_generations WHERE id = 6793`).get()
db.close()

const session = resolveXyqSessionForStyle(row.style) || getXyqWebSession()
const decoded = decodeXyqTaskId(row.task_id)
console.log('task 6793 task_id:', row.task_id)
console.log('error_msg:', row.error_msg)

try {
  const data = await xyqJsonRequest(session, '/api/biz/v1/skill/get_thread', {
    thread_id: decoded.threadId,
    run_id: decoded.runId,
    after_seq: 0,
  })
  const runList = data?.thread?.run_list || []
  const run = runList.find(r => r.run_id === decoded.runId) || runList[0]
  console.log('\nget_thread OK, run.state:', run?.state)
  console.log('run.fail_reason:', run?.fail_reason)
} catch (err) {
  console.log('\nget_thread THREW:', err.message)
}
