/**
 * WorkBuddy MCP OAuth 2.1 + PKCE
 */
import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { verifyPassword } from '../utils/password.js'
import {
  createAuthorizationCode,
  exchangeAuthorizationCode,
  getOauthClient,
  oauthAuthorizationServerMetadata,
  oauthProtectedResourceMetadata,
  refreshOauthToken,
  registerOauthClient,
} from '../services/oauth-mcp.js'

/** 发现文档：挂到 /.well-known */
export const oauthWellKnown = new Hono()
oauthWellKnown.get('/oauth-authorization-server', (c) => c.json(oauthAuthorizationServerMetadata()))
oauthWellKnown.get('/oauth-protected-resource', (c) => c.json(oauthProtectedResourceMetadata()))

/** OAuth 端点：挂到 /oauth */
const app = new Hono()

app.post('/register', async (c) => {
  let body: any
  try { body = await c.req.json() } catch { return c.json({ error: 'invalid_request' }, 400) }
  try {
    const client = registerOauthClient({
      client_name: body.client_name,
      redirect_uris: body.redirect_uris,
    })
    return c.json(client, 201)
  } catch (err: any) {
    return c.json({ error: 'invalid_client_metadata', error_description: err?.message || String(err) }, 400)
  }
})

function authorizeHtml(params: Record<string, string>, error?: string) {
  const q = new URLSearchParams(params).toString()
  const err = error ? `<p style="color:#c62828">${escapeHtml(error)}</p>` : ''
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>授权影光工场 · WorkBuddy</title>
<style>
body{font-family:system-ui,-apple-system,sans-serif;background:#0f0f0f;color:#f2f2f2;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}
.card{width:min(400px,92vw);background:#1a1a1a;border:1px solid #333;border-radius:14px;padding:28px}
h1{font-size:20px;margin:0 0 8px}p{color:#aaa;font-size:14px;line-height:1.5}
label{display:block;font-size:13px;margin:14px 0 6px;color:#ccc}
input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid #444;background:#111;color:#fff}
button{margin-top:18px;width:100%;padding:12px;border:0;border-radius:8px;background:#f5c518;color:#111;font-weight:700;cursor:pointer}
.brand{color:#f5c518;font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:8px}
</style></head><body><div class="card">
<div class="brand">Yingguang Studio</div>
<h1>授权 WorkBuddy 连接影光工场</h1>
<p>登录后，WorkBuddy 可代表你创建短剧项目、生成视频/图片。</p>
${err}
<form method="POST" action="/oauth/authorize?${q}">
<label>用户名 / 手机号</label>
<input name="username" autocomplete="username" required />
<label>密码</label>
<input name="password" type="password" autocomplete="current-password" required />
<button type="submit">授权并连接</button>
</form>
</div></body></html>`
}

function escapeHtml(s: string) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))
}

app.get('/authorize', (c) => {
  const clientId = String(c.req.query('client_id') || '')
  const redirectUri = String(c.req.query('redirect_uri') || '')
  const responseType = String(c.req.query('response_type') || '')
  const codeChallenge = String(c.req.query('code_challenge') || '')
  const codeChallengeMethod = String(c.req.query('code_challenge_method') || 'S256')
  const state = String(c.req.query('state') || '')
  const scope = String(c.req.query('scope') || 'mcp')

  if (responseType !== 'code') return c.html(authorizeHtml({}, '仅支持 response_type=code'), 400)
  if (!clientId || !redirectUri || !codeChallenge) return c.html(authorizeHtml({}, '缺少 OAuth 参数'), 400)
  const client = getOauthClient(clientId)
  if (!client) return c.html(authorizeHtml({}, '未知客户端，请重新从 WorkBuddy 发起连接'), 400)
  if (!client.redirectUriList.includes(redirectUri)) {
    return c.html(authorizeHtml({}, 'redirect_uri 未登记'), 400)
  }

  return c.html(authorizeHtml({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: responseType,
    code_challenge: codeChallenge,
    code_challenge_method: codeChallengeMethod,
    state,
    scope,
  }))
})

app.post('/authorize', async (c) => {
  const url = new URL(c.req.url)
  const clientId = String(url.searchParams.get('client_id') || '')
  const redirectUri = String(url.searchParams.get('redirect_uri') || '')
  const codeChallenge = String(url.searchParams.get('code_challenge') || '')
  const codeChallengeMethod = String(url.searchParams.get('code_challenge_method') || 'S256')
  const state = String(url.searchParams.get('state') || '')
  const scope = String(url.searchParams.get('scope') || 'mcp')

  const body = await c.req.parseBody()
  const username = String(body.username || '').trim()
  const password = String(body.password || '')
  const params = {
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    code_challenge: codeChallenge,
    code_challenge_method: codeChallengeMethod,
    state,
    scope,
  }

  if (!username || !password) return c.html(authorizeHtml(params, '请输入账号密码'), 400)
  const [row] = db.select().from(schema.users).where(eq(schema.users.username, username)).all()
  if (!row || !verifyPassword(password, row.passwordHash)) {
    return c.html(authorizeHtml(params, '用户名或密码错误'), 401)
  }
  if (!row.isActive) return c.html(authorizeHtml(params, '账号已冻结'), 403)

  try {
    const { code } = createAuthorizationCode({
      clientId,
      userId: row.id,
      redirectUri,
      codeChallenge,
      codeChallengeMethod,
      scope,
    })
    const target = new URL(redirectUri)
    target.searchParams.set('code', code)
    if (state) target.searchParams.set('state', state)
    return c.redirect(target.toString(), 302)
  } catch (err: any) {
    return c.html(authorizeHtml(params, err?.message || '授权失败'), 400)
  }
})

app.post('/token', async (c) => {
  const contentType = c.req.header('content-type') || ''
  let body: Record<string, string> = {}
  try {
    if (contentType.includes('application/json')) {
      body = await c.req.json()
    } else {
      const form = await c.req.parseBody()
      for (const [k, v] of Object.entries(form)) body[k] = String(v ?? '')
    }
  } catch {
    return c.json({ error: 'invalid_request' }, 400)
  }

  const grant = String(body.grant_type || '')
  try {
    if (grant === 'authorization_code') {
      return c.json(exchangeAuthorizationCode({
        code: String(body.code || ''),
        clientId: String(body.client_id || ''),
        redirectUri: String(body.redirect_uri || ''),
        codeVerifier: String(body.code_verifier || ''),
      }))
    }
    if (grant === 'refresh_token') {
      return c.json(refreshOauthToken({
        refreshToken: String(body.refresh_token || ''),
        clientId: String(body.client_id || '') || undefined,
      }))
    }
    return c.json({ error: 'unsupported_grant_type' }, 400)
  } catch (err: any) {
    return c.json({ error: 'invalid_grant', error_description: err?.message || String(err) }, 400)
  }
})

export default app
