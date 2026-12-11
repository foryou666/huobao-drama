/**
 * WorkBuddy MCP OAuth 2.1 + PKCE
 */
import { randomBytes, randomInt } from 'crypto'
import { Hono } from 'hono'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { hashPassword, verifyPassword } from '../utils/password.js'
import { now } from '../utils/response.js'
import { getClientIp } from '../utils/client-ip.js'
import { isAliyunSmsConfigured, sendAliyunSmsCode } from '../services/aliyun-sms.js'
import { ensureUserCredits } from '../services/credits.js'
import { ensureUserPersonalTeam } from '../services/teams.js'
import { logActivity } from '../services/activity.js'
import { WORKBUDDY_SIGNUP_SOURCE } from '../constants/workbuddy-invite.js'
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
// RFC 9728：资源 URL 带 path 时，发现地址是 /.well-known/oauth-protected-resource + 原 path
oauthWellKnown.get('/oauth-protected-resource/*', (c) => c.json(oauthProtectedResourceMetadata()))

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

const PHONE_RE = /^1[3-9]\d{9}$/
const SMS_PURPOSE = 'oauth'
const CODE_TTL_MS = 5 * 60 * 1000
const SEND_COOLDOWN_MS = 60 * 1000
const MAX_VERIFY_ATTEMPTS = 5
const SMS_IP_HOURLY_LIMIT = 20
const smsIpHits = new Map<string, number[]>()

type OauthQuery = {
  clientId: string
  redirectUri: string
  responseType: string
  codeChallenge: string
  codeChallengeMethod: string
  state: string
  scope: string
}

function readOauthQuery(url: URL): OauthQuery {
  return {
    clientId: String(url.searchParams.get('client_id') || ''),
    redirectUri: String(url.searchParams.get('redirect_uri') || ''),
    responseType: String(url.searchParams.get('response_type') || ''),
    codeChallenge: String(url.searchParams.get('code_challenge') || ''),
    codeChallengeMethod: String(url.searchParams.get('code_challenge_method') || 'S256'),
    state: String(url.searchParams.get('state') || ''),
    scope: String(url.searchParams.get('scope') || 'mcp'),
  }
}

function oauthFormParams(q: OauthQuery): Record<string, string> {
  return {
    client_id: q.clientId,
    redirect_uri: q.redirectUri,
    response_type: q.responseType || 'code',
    code_challenge: q.codeChallenge,
    code_challenge_method: q.codeChallengeMethod,
    state: q.state,
    scope: q.scope,
  }
}

function oauthQueryError(q: OauthQuery): string | null {
  if (q.responseType !== 'code') return '仅支持 response_type=code'
  if (!q.clientId || !q.redirectUri || !q.codeChallenge) return '缺少 OAuth 参数'
  const client = getOauthClient(q.clientId)
  if (!client) return '未知客户端，请重新从 WorkBuddy 发起连接'
  if (!client.redirectUriList.includes(q.redirectUri)) return 'redirect_uri 未登记'
  return null
}

function checkSmsIpAllowed(ip: string): string | null {
  const key = ip || 'unknown'
  const nowMs = Date.now()
  const windowMs = 60 * 60 * 1000
  const prev = (smsIpHits.get(key) || []).filter((t) => nowMs - t < windowMs)
  smsIpHits.set(key, prev)
  if (prev.length >= SMS_IP_HOURLY_LIMIT) return '发送过于频繁，请稍后再试'
  return null
}

function recordSmsIpHit(ip: string) {
  const key = ip || 'unknown'
  const nowMs = Date.now()
  const windowMs = 60 * 60 * 1000
  const prev = (smsIpHits.get(key) || []).filter((t) => nowMs - t < windowMs)
  prev.push(nowMs)
  smsIpHits.set(key, prev)
}

function authorizeHtml(params: Record<string, string>, error?: string, phone = '') {
  const q = new URLSearchParams(params).toString()
  const err = error ? `<p class="err">${escapeHtml(error)}</p>` : ''
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>授权影光工场 · WorkBuddy</title>
<style>
body{font-family:system-ui,-apple-system,sans-serif;background:#0f0f0f;color:#f2f2f2;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}
.card{width:min(400px,92vw);background:#1a1a1a;border:1px solid #333;border-radius:14px;padding:28px}
h1{font-size:20px;margin:0 0 8px}p{color:#aaa;font-size:14px;line-height:1.5}
label{display:block;font-size:13px;margin:14px 0 6px;color:#ccc}
input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid #444;background:#111;color:#fff}
.code-row{display:flex;gap:8px}
.code-row input{flex:1}
.send{width:auto;margin:0;padding:10px 12px;border-radius:8px;border:1px solid #444;background:#2a2a2a;color:#f5c518;font-weight:600;white-space:nowrap;cursor:pointer}
.submit{margin-top:8px;width:100%;padding:12px;border:0;border-radius:8px;background:#f5c518;color:#111;font-weight:700;cursor:pointer}
.brand{color:#f5c518;font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:8px}
.hint{margin:14px 0 0}
.err{color:#ff8a80}
#sms-tip{min-height:1.2em;margin:8px 0 0}
</style></head><body><div class="card">
<div class="brand">Yingguang Studio</div>
<h1>授权 WorkBuddy 连接影光工场</h1>
<p>登录后，WorkBuddy 可代表你创建短剧项目、生成视频/图片。</p>
${err}
<form method="POST" action="/oauth/authorize?${q}">
<label>手机号</label>
<input name="phone" inputmode="numeric" autocomplete="tel" maxlength="11" value="${escapeHtml(phone)}" required />
<label>验证码</label>
<div class="code-row">
<input name="sms_code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required />
<button type="button" class="send" id="send-code">获取验证码</button>
</div>
<p id="sms-tip"></p>
<p class="hint">提交后会自动创建账号。</p>
<button class="submit" type="submit">授权并连接</button>
</form>
<script>
document.getElementById('send-code').addEventListener('click', async () => {
  const btn = document.getElementById('send-code')
  const tip = document.getElementById('sms-tip')
  const phone = document.querySelector('input[name=phone]').value.trim()
  btn.disabled = true
  try {
    const res = await fetch('/oauth/sms/send?${q}', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      tip.textContent = data.message || '验证码发送失败'
      btn.disabled = false
      return
    }
    tip.textContent = '验证码已发送'
    let left = Number(data.cooldown_seconds) || 60
    const timer = setInterval(() => {
      left -= 1
      if (left <= 0) {
        clearInterval(timer)
        btn.disabled = false
        btn.textContent = '获取验证码'
        return
      }
      btn.textContent = left + 's'
    }, 1000)
  } catch (e) {
    tip.textContent = '验证码发送失败'
    btn.disabled = false
  }
})
</script>
</div></body></html>`
}

function escapeHtml(s: string) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))
}

app.post('/sms/send', async (c) => {
  const q = readOauthQuery(new URL(c.req.url))
  const gate = oauthQueryError(q)
  if (gate) return c.json({ message: gate }, 400)
  if (!isAliyunSmsConfigured()) return c.json({ message: '短信服务未配置，请联系管理员' }, 500)

  const body = await c.req.json().catch(() => ({}))
  const phone = String(body.phone || '').trim().replace(/\s+/g, '')
  if (!PHONE_RE.test(phone)) return c.json({ message: '请输入有效的手机号' }, 400)

  const clientIp = getClientIp(c)
  const ipDeny = checkSmsIpAllowed(clientIp)
  if (ipDeny) return c.json({ message: ipDeny }, 400)

  const [latest] = db
    .select()
    .from(schema.smsCodes)
    .where(and(eq(schema.smsCodes.phone, phone), eq(schema.smsCodes.purpose, SMS_PURPOSE)))
    .orderBy(desc(schema.smsCodes.id))
    .limit(1)
    .all()
  if (latest) {
    const createdMs = Date.parse(latest.createdAt)
    if (Number.isFinite(createdMs) && Date.now() - createdMs < SEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((SEND_COOLDOWN_MS - (Date.now() - createdMs)) / 1000)
      return c.json({ message: `请 ${waitSec} 秒后再试` }, 400)
    }
  }

  const code = String(randomInt(100000, 1000000))
  const ts = now()
  try {
    await sendAliyunSmsCode(phone, code)
  } catch (e) {
    const msg = e instanceof Error ? e.message : '短信发送失败'
    console.error('[oauth-sms] send failed', phone, msg)
    return c.json({ message: msg.includes('频率') || msg.includes('限流') ? msg : '短信发送失败，请稍后重试' }, 500)
  }

  recordSmsIpHit(clientIp)
  db.insert(schema.smsCodes).values({
    phone,
    purpose: SMS_PURPOSE,
    codeHash: hashPassword(code),
    expiresAt: new Date(Date.now() + CODE_TTL_MS).toISOString(),
    consumedAt: null,
    attempts: 0,
    createdAt: ts,
  }).run()
  return c.json({ message: 'ok', cooldown_seconds: Math.floor(SEND_COOLDOWN_MS / 1000) })
})

app.get('/authorize', (c) => {
  const q = readOauthQuery(new URL(c.req.url))
  const gate = oauthQueryError(q)
  if (gate) return c.html(authorizeHtml(oauthFormParams(q), gate), 400)
  return c.html(authorizeHtml(oauthFormParams(q)))
})

app.post('/authorize', async (c) => {
  const q = readOauthQuery(new URL(c.req.url))
  const params = oauthFormParams(q)
  const gate = oauthQueryError(q)
  if (gate) return c.html(authorizeHtml(params, gate), 400)

  const body = await c.req.parseBody()
  const phone = String(body.phone || '').trim().replace(/\s+/g, '')
  const smsCode = String(body.sms_code || '').trim()
  if (!PHONE_RE.test(phone)) return c.html(authorizeHtml(params, '请输入有效的手机号', phone), 400)
  if (!/^\d{4,8}$/.test(smsCode)) return c.html(authorizeHtml(params, '请输入验证码', phone), 400)

  const [sms] = db
    .select()
    .from(schema.smsCodes)
    .where(and(
      eq(schema.smsCodes.phone, phone),
      eq(schema.smsCodes.purpose, SMS_PURPOSE),
      isNull(schema.smsCodes.consumedAt),
    ))
    .orderBy(desc(schema.smsCodes.id))
    .limit(1)
    .all()
  if (!sms) return c.html(authorizeHtml(params, '请先获取验证码', phone), 400)
  if (Date.parse(sms.expiresAt) < Date.now()) return c.html(authorizeHtml(params, '验证码已过期，请重新获取', phone), 400)
  if ((sms.attempts || 0) >= MAX_VERIFY_ATTEMPTS) {
    return c.html(authorizeHtml(params, '验证码错误次数过多，请重新获取', phone), 400)
  }
  if (!verifyPassword(smsCode, sms.codeHash)) {
    db.update(schema.smsCodes)
      .set({ attempts: (sms.attempts || 0) + 1 })
      .where(eq(schema.smsCodes.id, sms.id))
      .run()
    return c.html(authorizeHtml(params, '验证码错误', phone), 400)
  }

  const ts = now()
  db.update(schema.smsCodes).set({ consumedAt: ts }).where(eq(schema.smsCodes.id, sms.id)).run()

  let [row] = db.select().from(schema.users).where(eq(schema.users.username, phone)).all()
  if (row && !row.isActive) return c.html(authorizeHtml(params, '账号已冻结', phone), 403)
  if (!row) {
    const result = db.insert(schema.users).values({
      username: phone,
      passwordHash: hashPassword(randomBytes(24).toString('hex')),
      displayName: phone,
      role: 'user',
      isActive: true,
      creditsBalance: 0,
      accessTier: 'public',
      signupSource: WORKBUDDY_SIGNUP_SOURCE,
      createdAt: ts,
      updatedAt: ts,
    }).run()
    const userId = Number(result.lastInsertRowid)
    ;[row] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
    if (!row) return c.html(authorizeHtml(params, '创建账号失败', phone), 500)
    ensureUserCredits(row.id)
    ensureUserPersonalTeam(row.id, row.displayName || row.username)
    logActivity({
      id: row.id,
      username: row.username,
      displayName: row.displayName || row.username,
      role: 'user',
    }, {
      action: 'auth.register',
      summary: 'WorkBuddy 连接器短信自动创建账号',
      metadata: { phone, signup_source: WORKBUDDY_SIGNUP_SOURCE },
    })
  }

  try {
    const { code } = createAuthorizationCode({
      clientId: q.clientId,
      userId: row.id,
      redirectUri: q.redirectUri,
      codeChallenge: q.codeChallenge,
      codeChallengeMethod: q.codeChallengeMethod,
      scope: q.scope,
    })
    const target = new URL(q.redirectUri)
    target.searchParams.set('code', code)
    if (q.state) target.searchParams.set('state', q.state)
    return c.redirect(target.toString(), 302)
  } catch (err: any) {
    return c.html(authorizeHtml(params, err?.message || '授权失败', phone), 400)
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
