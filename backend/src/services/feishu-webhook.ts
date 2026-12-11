/**
 * 飞书自定义机器人 Webhook（text / post）
 * https://open.feishu.cn/document/client-docs/bot-v3/add-custom-bot
 */

export type FeishuSendResult = {
  ok: boolean
  status: number
  message: string
}

export async function sendFeishuWebhookText(
  webhookUrl: string,
  text: string,
): Promise<FeishuSendResult> {
  const url = String(webhookUrl || '').trim()
  const body = String(text || '').trim()
  if (!url) return { ok: false, status: 0, message: '未配置飞书 Webhook' }
  if (!body) return { ok: false, status: 0, message: '通知内容为空' }
  if (!/^https:\/\/(open\.feishu\.cn|open\.larksuite\.com)\//i.test(url)) {
    return { ok: false, status: 0, message: 'Webhook 地址无效（仅支持飞书/Lark）' }
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        msg_type: 'text',
        content: { text: body.slice(0, 4000) },
      }),
    })
    const raw = await res.text()
    let parsed: any = null
    try { parsed = JSON.parse(raw) } catch { /* ignore */ }
    const code = Number(parsed?.code ?? parsed?.StatusCode)
    const ok = res.ok && (code === 0 || Number.isNaN(code))
    return {
      ok,
      status: res.status,
      message: ok
        ? 'ok'
        : String(parsed?.msg || parsed?.StatusMessage || raw || `HTTP ${res.status}`).slice(0, 300),
    }
  } catch (err: any) {
    return { ok: false, status: 0, message: String(err?.message || err || '飞书推送失败').slice(0, 300) }
  }
}
