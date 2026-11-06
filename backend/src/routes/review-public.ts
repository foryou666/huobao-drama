import { Hono } from 'hono'
import { success, badRequest, notFound } from '../utils/response.js'
import {
  createPublicReviewComment,
  getPublicReviewByToken,
} from '../services/episode-review.js'

/** 免登审片公开接口：挂在 requireAuth 之前 */
const app = new Hono()

// GET /review/public/:token?password=
app.get('/:token', (c) => {
  const token = c.req.param('token')
  const password = c.req.query('password')
  try {
    return success(c, getPublicReviewByToken(token, {
      password: password != null ? String(password) : null,
      bumpView: true,
    }))
  } catch (err: any) {
    const msg = err?.message || '加载失败'
    if (/不存在|失效|过期|删除|上限/.test(msg)) return notFound(c, msg)
    return badRequest(c, msg)
  }
})

// POST /review/public/:token/unlock
app.post('/:token/unlock', async (c) => {
  const token = c.req.param('token')
  const body = await c.req.json().catch(() => ({}))
  try {
    const data = getPublicReviewByToken(token, {
      password: body.password != null ? String(body.password) : null,
      bumpView: true,
    })
    if (data.locked) return badRequest(c, '密码错误')
    return success(c, data)
  } catch (err: any) {
    const msg = err?.message || '解锁失败'
    if (/不存在|失效|过期|删除|上限/.test(msg)) return notFound(c, msg)
    return badRequest(c, msg)
  }
})

// POST /review/public/:token/comments
app.post('/:token/comments', async (c) => {
  const token = c.req.param('token')
  const body = await c.req.json().catch(() => ({}))
  try {
    const item = createPublicReviewComment({
      token,
      timeSec: Number(body.time_sec),
      body: String(body.body || ''),
      drawingJson: body.drawing_json != null ? String(body.drawing_json) : null,
      authorName: body.author_name != null ? String(body.author_name) : null,
      password: body.password != null ? String(body.password) : null,
      parentId: body.parent_id != null ? Number(body.parent_id) : null,
    })
    return success(c, { item })
  } catch (err: any) {
    const msg = err?.message || '批注失败'
    if (/不存在|失效|过期|删除|上限/.test(msg)) return notFound(c, msg)
    return badRequest(c, msg)
  }
})

export default app
