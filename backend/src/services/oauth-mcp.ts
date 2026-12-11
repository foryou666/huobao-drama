/**
 * WorkBuddy MCP OAuth 2.1 + PKCE（公共客户端 + 动态注册）
 * Access Token 前缀 wo_，可与 yg_ Agent Key 并列用于 MCP / OpenAPI。
 */
import { createHash, randomBytes, timingSafeEqual } from 'crypto'
import { and, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { getPublicBaseUrl } from './partners.js'
import type { AuthUser, UserRole } from '../middleware/auth.js'

export const OAUTH_ACCESS_PREFIX = 'wo_'
export const OAUTH_REFRESH_PREFIX = 'wr_'

const ACCESS_TTL_SEC = 60 * 60
const REFRESH_TTL_SEC = 60 * 60 * 24 * 30
const CODE_TTL_SEC = 60 * 10

function normalizeRole(role: unknown): UserRole {
  const r = String(role || '').trim().toLowerCase()
  if (r === 'admin') return 'admin'
  if (r === 'partner') return 'partner'
  return 'user'
}

export function hashOauthToken(raw: string) {
  return createHash('sha256').update(String(raw)).digest('hex')
}

export function isOauthAccessToken(raw: string) {
  return String(raw || '').startsWith(OAUTH_ACCESS_PREFIX)
}

export function oauthIssuer() {
  return getPublicBaseUrl()
}

export function oauthResourceMetadataUrl() {
  return `${oauthIssuer()}/.well-known/oauth-protected-resource`
}

export function oauthAuthorizationServerMetadata() {
  const issuer = oauthIssuer()
  return {
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/oauth/token`,
    registration_endpoint: `${issuer}/oauth/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: ['mcp'],
  }
}

export function oauthProtectedResourceMetadata() {
  const issuer = oauthIssuer()
  return {
    resource: `${issuer}/api/v1/mcp`,
    authorization_servers: [issuer],
    bearer_methods_supported: ['header'],
    scopes_supported: ['mcp'],
  }
}

/** WorkBuddy 开放平台要求的动态注册白名单（client_name + 回调域名，含多级子域） */
const ALLOWED_CLIENT_NAMES = new Set(['WorkBuddy Connector', 'CodeBuddy'])
const ALLOWED_REDIRECT_HOSTS = new Set([
  'copilot.tencent.com',
  'staging-codebuddy.tencent.com',
])
const ALLOWED_REDIRECT_HOST_SUFFIXES = ['.workbuddy.cn', '.codebuddy.cn', '.workbuddy.ai']

export function assertOauthClientAllowed(clientName: string, redirectUris: string[]) {
  const name = String(clientName || '').trim()
  if (!ALLOWED_CLIENT_NAMES.has(name)) {
    throw new Error('client_name 不在白名单（仅允许 WorkBuddy Connector、CodeBuddy）')
  }
  for (const uri of redirectUris) {
    let parsed: URL
    try {
      parsed = new URL(uri)
    } catch {
      throw new Error('redirect_uri 无效')
    }
    if (parsed.protocol !== 'https:') throw new Error('redirect_uri 必须是 https')
    const host = parsed.hostname.toLowerCase()
    const suffixOk = ALLOWED_REDIRECT_HOST_SUFFIXES.some(
      suffix => host.endsWith(suffix) && host.length > suffix.length,
    )
    if (!ALLOWED_REDIRECT_HOSTS.has(host) && !suffixOk) {
      throw new Error(`redirect_uri 域名不在白名单: ${host}`)
    }
  }
}

function parseRedirectUris(raw: string | null | undefined): string[] {
  try {
    const parsed = JSON.parse(String(raw || '[]'))
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

export function registerOauthClient(input: {
  client_name?: string
  redirect_uris?: string[]
}) {
  const redirectUris = (input.redirect_uris || []).map(u => String(u || '').trim()).filter(Boolean)
  if (!redirectUris.length) throw new Error('redirect_uris required')
  const clientName = String(input.client_name || '').trim()
  assertOauthClientAllowed(clientName, redirectUris)
  const clientId = `wb_${randomBytes(16).toString('hex')}`
  const ts = now()
  db.insert(schema.oauthClients).values({
    clientId,
    clientName,
    redirectUris: JSON.stringify(redirectUris),
    createdAt: ts,
  }).run()
  return {
    client_id: clientId,
    client_name: clientName,
    redirect_uris: redirectUris,
    token_endpoint_auth_method: 'none',
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
  }
}

export function getOauthClient(clientId: string) {
  const [row] = db.select().from(schema.oauthClients).where(eq(schema.oauthClients.clientId, clientId)).all()
  if (!row) return null
  return { ...row, redirectUriList: parseRedirectUris(row.redirectUris) }
}

function assertRedirectAllowed(client: { redirectUriList: string[] }, redirectUri: string) {
  if (!client.redirectUriList.includes(redirectUri)) return false
  try {
    assertOauthClientAllowed('WorkBuddy Connector', [redirectUri])
    return true
  } catch {
    return false
  }
}

export function createAuthorizationCode(input: {
  clientId: string
  userId: number
  redirectUri: string
  codeChallenge: string
  codeChallengeMethod?: string
  scope?: string
}) {
  const client = getOauthClient(input.clientId)
  if (!client) throw new Error('unknown client')
  if (!assertRedirectAllowed(client, input.redirectUri)) throw new Error('redirect_uri mismatch')
  const method = String(input.codeChallengeMethod || 'S256').toUpperCase()
  if (method !== 'S256') throw new Error('only S256 PKCE supported')
  const code = randomBytes(24).toString('hex')
  const ts = now()
  const expiresAt = new Date(Date.now() + CODE_TTL_SEC * 1000).toISOString()
  db.insert(schema.oauthAuthCodes).values({
    code,
    clientId: input.clientId,
    userId: input.userId,
    redirectUri: input.redirectUri,
    codeChallenge: input.codeChallenge,
    codeChallengeMethod: method,
    scope: input.scope || 'mcp',
    expiresAt,
    createdAt: ts,
  }).run()
  return { code, expires_in: CODE_TTL_SEC }
}

function verifyPkce(verifier: string, challenge: string) {
  const digest = createHash('sha256').update(verifier).digest('base64url')
  const a = Buffer.from(digest)
  const b = Buffer.from(String(challenge || ''))
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function issueTokenPair(userId: number, clientId: string, scope?: string | null) {
  const accessRaw = `${OAUTH_ACCESS_PREFIX}${randomBytes(32).toString('hex')}`
  const refreshRaw = `${OAUTH_REFRESH_PREFIX}${randomBytes(32).toString('hex')}`
  const ts = now()
  const accessExp = new Date(Date.now() + ACCESS_TTL_SEC * 1000).toISOString()
  const refreshExp = new Date(Date.now() + REFRESH_TTL_SEC * 1000).toISOString()
  db.insert(schema.oauthTokens).values({
    tokenHash: hashOauthToken(accessRaw),
    tokenPrefix: accessRaw.slice(0, 11),
    kind: 'access',
    userId,
    clientId,
    scope: scope || 'mcp',
    expiresAt: accessExp,
    createdAt: ts,
  }).run()
  db.insert(schema.oauthTokens).values({
    tokenHash: hashOauthToken(refreshRaw),
    tokenPrefix: refreshRaw.slice(0, 11),
    kind: 'refresh',
    userId,
    clientId,
    scope: scope || 'mcp',
    expiresAt: refreshExp,
    createdAt: ts,
  }).run()
  return {
    access_token: accessRaw,
    refresh_token: refreshRaw,
    token_type: 'Bearer',
    expires_in: ACCESS_TTL_SEC,
    scope: scope || 'mcp',
  }
}

export function exchangeAuthorizationCode(input: {
  code: string
  clientId: string
  redirectUri: string
  codeVerifier: string
}) {
  const [row] = db.select().from(schema.oauthAuthCodes).where(eq(schema.oauthAuthCodes.code, input.code)).all()
  if (!row || row.usedAt) throw new Error('invalid_grant')
  if (row.clientId !== input.clientId) throw new Error('invalid_grant')
  if (row.redirectUri !== input.redirectUri) throw new Error('invalid_grant')
  if (Date.parse(row.expiresAt) < Date.now()) throw new Error('invalid_grant')
  if (!verifyPkce(input.codeVerifier, row.codeChallenge)) throw new Error('invalid_grant')
  db.update(schema.oauthAuthCodes).set({ usedAt: now() }).where(eq(schema.oauthAuthCodes.code, row.code)).run()
  return issueTokenPair(row.userId, row.clientId, row.scope)
}

export function refreshOauthToken(input: { refreshToken: string; clientId?: string }) {
  const raw = String(input.refreshToken || '').trim()
  if (!raw.startsWith(OAUTH_REFRESH_PREFIX)) throw new Error('invalid_grant')
  const hash = hashOauthToken(raw)
  const [row] = db.select().from(schema.oauthTokens)
    .where(and(eq(schema.oauthTokens.tokenHash, hash), eq(schema.oauthTokens.kind, 'refresh'), isNull(schema.oauthTokens.revokedAt)))
    .all()
  if (!row) throw new Error('invalid_grant')
  if (Date.parse(row.expiresAt) < Date.now()) throw new Error('invalid_grant')
  if (input.clientId && row.clientId !== input.clientId) throw new Error('invalid_grant')
  // 轮换：吊销旧 refresh
  db.update(schema.oauthTokens).set({ revokedAt: now() }).where(eq(schema.oauthTokens.id, row.id)).run()
  return issueTokenPair(row.userId, row.clientId, row.scope)
}

export function resolveOauthAccessToken(raw: string): { user: AuthUser } | null {
  const token = String(raw || '').trim()
  if (!isOauthAccessToken(token)) return null
  const hash = hashOauthToken(token)
  const [row] = db.select().from(schema.oauthTokens)
    .where(and(eq(schema.oauthTokens.tokenHash, hash), eq(schema.oauthTokens.kind, 'access'), isNull(schema.oauthTokens.revokedAt)))
    .all()
  if (!row) return null
  if (Date.parse(row.expiresAt) < Date.now()) return null
  const [user] = db.select().from(schema.users).where(eq(schema.users.id, row.userId)).all()
  if (!user || !user.isActive) return null
  return {
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName || user.username,
      role: normalizeRole(user.role),
    },
  }
}
