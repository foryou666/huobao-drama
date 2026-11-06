/**
 * 本地/线上 MCP 冒烟：GET 发现 + initialize + tools/list
 * 用法：
 *   node backend/scripts/smoke-mcp.mjs
 *   MCP_URL=https://ai.weikuaiche.cn/api/v1/mcp AGENT_KEY=yg_xxx node backend/scripts/smoke-mcp.mjs
 */
const base = String(process.env.MCP_URL || 'http://127.0.0.1:5679/api/v1/mcp').replace(/\/+$/, '')
const key = String(process.env.AGENT_KEY || '').trim()

async function main() {
  console.log('GET', base)
  const disc = await fetch(base)
  const discJson = await disc.json()
  console.log('discover', disc.status, discJson)

  if (!key) {
    console.log('跳过鉴权调用：请设置 AGENT_KEY=yg_…')
    return
  }

  const headers = {
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }

  for (const body of [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'smoke', version: '0' } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_account', arguments: {} } },
  ]) {
    const resp = await fetch(base, { method: 'POST', headers, body: JSON.stringify(body) })
    const json = await resp.json()
    console.log('\n→', body.method, resp.status)
    console.log(JSON.stringify(json, null, 2).slice(0, 1200))
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
