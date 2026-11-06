import { getInternalApiBase, getPublicBaseUrl, publicMediaUrl } from '../services/partners.js'

export function mcpPublicBaseUrl() {
  return getPublicBaseUrl()
}

export function mcpMediaUrl(input?: string | null) {
  return publicMediaUrl(input)
}

export async function internalApi(
  accessToken: string,
  method: string,
  path: string,
  body?: unknown,
  init?: { formData?: FormData },
): Promise<{ ok: boolean; status: number; code?: number; message?: string; data: any }> {
  const url = `${getInternalApiBase()}/api/v1${path.startsWith('/') ? path : `/${path}`}`
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: 'application/json',
  }
  let payload: BodyInit | undefined
  if (init?.formData) {
    payload = init.formData
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  let resp: Response
  try {
    resp = await fetch(url, { method, headers, body: payload })
  } catch (err: any) {
    return { ok: false, status: 502, message: `内部调用失败: ${err?.message || err}`, data: null }
  }
  const text = await resp.text()
  let json: any
  try { json = text ? JSON.parse(text) : null } catch { json = { raw: text } }
  const code = Number(json?.code || resp.status)
  const ok = resp.ok && (!json?.code || json.code < 400)
  return {
    ok,
    status: resp.status,
    code,
    message: json?.message || (!ok ? text.slice(0, 400) : undefined),
    data: json?.data ?? json,
  }
}
