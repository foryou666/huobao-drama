import { Hono } from 'hono'
import { denyUnlessAdmin, getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { douyinDownloadProviderViews, downloadDouyinShare } from '../services/douyin-download.js'
import { badRequest, forbidden, success } from '../utils/response.js'

const app = new Hono<{ Variables: AuthVariables }>()

function denyUnlessDouyinDownload(c: Parameters<typeof getAuthUser>[0]) {
  const user = getAuthUser(c)
  if (user.role === 'admin' || user.username === 'qiao1') return null
  return forbidden(c, '没有权限')
}

app.get('/providers', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  return success(c, { items: douyinDownloadProviderViews() })
})

app.post('/parse', async (c) => {
  const denied = denyUnlessDouyinDownload(c)
  if (denied) return denied
  const body = await c.req.json().catch(() => null)
  const url = String(body?.url || '').trim()
  if (!url) return badRequest(c, '请粘贴抖音分享链接')
  const raw = String(body?.provider || 'auto')
  const provider = raw === 'vidtidy' || raw === 'nologo' ? raw : 'auto'
  try {
    const item = await downloadDouyinShare(url, provider)
    return success(c, item)
  } catch (err) {
    const message = err instanceof Error ? err.message : '下载失败'
    return badRequest(c, message)
  }
})

export default app
