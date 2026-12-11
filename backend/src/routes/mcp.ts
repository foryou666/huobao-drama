/**
 * WorkBuddy MCP Server（streamableHttp）
 * POST /api/v1/mcp — JSON-RPC
 * 鉴权：Bearer yg_…（Access Key）或 wo_…（OAuth access token）
 */
import { Hono } from 'hono'
import { resolveAuthUserDetailed } from '../middleware/auth.js'
import { isAgentAccessToken } from '../services/agent-api-keys.js'
import { isOauthAccessToken, oauthResourceMetadataUrl } from '../services/oauth-mcp.js'
import { callMcpTool, MCP_TOOLS } from '../mcp/tools.js'

const PROTOCOL_VERSION = '2024-11-05'
const SERVER_INFO = { name: 'yingguang-drama', version: '1.1.0' }

type JsonRpcId = string | number | null
type JsonRpcReq = {
  jsonrpc?: string
  id?: JsonRpcId
  method?: string
  params?: any
}

const app = new Hono()

function parseBearer(header?: string) {
  if (!header?.startsWith('Bearer ')) return null
  return header.slice(7).trim() || null
}

function rpcResult(id: JsonRpcId, result: unknown) {
  return { jsonrpc: '2.0', id: id ?? null, result }
}

function rpcError(id: JsonRpcId, code: number, message: string, data?: unknown) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data !== undefined ? { data } : {}) } }
}

function unauthorizedMcp(c: any, message: string) {
  c.header(
    'WWW-Authenticate',
    `Bearer realm="yingguang", resource_metadata="${oauthResourceMetadataUrl()}"`,
  )
  return c.json({ jsonrpc: '2.0', id: null, error: { code: -32001, message } }, 401)
}

async function handleRpc(req: JsonRpcReq, accessToken: string) {
  const id = (req.id ?? null) as JsonRpcId
  const method = String(req.method || '')
  const params = req.params || {}

  if (method === 'initialize') {
    return rpcResult(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER_INFO,
      instructions:
        '影光工场 MCP：优先 create_session 发自然语言 → query_session 轮询。视频默认 Seedance 2.0 · 480p，画幅必问（仅 9:16/16:9）。剧本/人物资产生图前必问风格；人物统一 16:9 白底四视图。不要替用户扩写 prompt。',
    })
  }

  if (method === 'notifications/initialized' || method === 'initialized') {
    return null
  }

  if (method === 'ping') {
    return rpcResult(id, {})
  }

  if (method === 'tools/list') {
    return rpcResult(id, {
      tools: MCP_TOOLS.map(t => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      })),
    })
  }

  if (method === 'tools/call') {
    const name = String(params.name || '').trim()
    if (!name) return rpcError(id, -32602, 'tools/call requires params.name')
    const result = await callMcpTool(accessToken, name, params.arguments || {})
    return rpcResult(id, result)
  }

  if (method === 'resources/list') {
    return rpcResult(id, { resources: [] })
  }

  if (method === 'prompts/list') {
    return rpcResult(id, { prompts: [] })
  }

  return rpcError(id, -32601, `Method not found: ${method}`)
}

app.get('/', (c) => {
  return c.json({
    name: SERVER_INFO.name,
    version: SERVER_INFO.version,
    protocol: PROTOCOL_VERSION,
    transport: 'streamableHttp',
    auth: 'OAuth (WorkBuddy) 或 Bearer yg_/wo_',
    oauth_resource_metadata: oauthResourceMetadataUrl(),
    tools: MCP_TOOLS.map(t => t.name),
    openapi: '/api/v1/openapi/session',
  })
})

app.post('/', async (c) => {
  const raw = parseBearer(c.req.header('Authorization'))
  if (!raw) {
    return unauthorizedMcp(c, 'Unauthorized: missing Bearer token')
  }
  if (!isAgentAccessToken(raw) && !isOauthAccessToken(raw)) {
    return unauthorizedMcp(c, 'Unauthorized: 请使用 OAuth 令牌（wo_）或 Agent Access Key（yg_）')
  }
  const auth = await resolveAuthUserDetailed(raw)
  if (!auth.ok) {
    return unauthorizedMcp(
      c,
      auth.reason === 'frozen' ? '账号已冻结' : 'Token 无效、过期或已吊销',
    )
  }

  let body: any
  try {
    body = await c.req.json()
  } catch {
    return c.json(rpcError(null, -32700, 'Parse error'), 400)
  }

  const messages: JsonRpcReq[] = Array.isArray(body) ? body : [body]
  const responses: any[] = []
  for (const msg of messages) {
    if (!msg || typeof msg !== 'object') {
      responses.push(rpcError(null, -32600, 'Invalid Request'))
      continue
    }
    const isNotification = msg.id === undefined && String(msg.method || '').startsWith('notifications/')
    const out = await handleRpc(msg, raw)
    if (out == null) {
      if (!isNotification && msg.id !== undefined) continue
      continue
    }
    responses.push(out)
  }

  if (Array.isArray(body)) return c.json(responses)
  if (responses.length === 0) return c.body(null, 202)
  return c.json(responses[0])
})

export default app
