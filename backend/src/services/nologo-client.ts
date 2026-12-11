/**
 * nologo 无水印解析（https://nologo.code24.top）— 抖音等短视频备用上游
 * 文档：飞书「单次解析无水印视频/图片」
 */
export const NOLOGO_PARSE_URL =
  process.env.NOLOGO_PARSE_URL || 'https://nologo.code24.top/api/water-mask/parse'

export type NologoParseData = {
  type?: string | null
  url?: string | null
  urls?: string[]
  title?: string | null
  desc?: string | null
  usage?: {
    totalLimit?: number
    usedCount?: number
    remainingCount?: number
  }
}

export type NologoParseResult = {
  data: NologoParseData
  remainingCount?: number
}

function getApiToken(): string {
  const token = String(process.env.NOLOGO_API_TOKEN || '').trim()
  if (!token) throw new Error('未配置备用视频解析密钥（NOLOGO_API_TOKEN）')
  return token
}

/** 解析分享链接，返回无水印直链（需立即转存） */
export async function parseShareUrlNologo(shareUrl: string): Promise<NologoParseResult> {
  const url = String(shareUrl || '').trim()
  if (!url) throw new Error('请提供视频链接')

  const endpoint = new URL(NOLOGO_PARSE_URL)
  endpoint.searchParams.set('url', url)

  const resp = await fetch(endpoint.toString(), {
    method: 'GET',
    headers: {
      Authorization: getApiToken(),
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(45_000),
  })

  const text = await resp.text()
  let json: any
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`备用视频解析接口返回非 JSON（HTTP ${resp.status}）`)
  }

  const code = json?.code
  if (code === 401 || resp.status === 401) throw new Error('备用视频解析 Token 无效或未传递')
  if (code === 403 || resp.status === 403) throw new Error('备用视频解析 Token 禁用或次数用尽')
  if (code === 429 || resp.status === 429) throw new Error('备用视频解析调用过于频繁，请稍后重试')
  if (code !== 200 && code !== '200') {
    throw new Error(String(json?.message || `备用视频解析失败（code=${code}）`))
  }

  const data = (json?.data || {}) as NologoParseData
  const videoUrl = String(data.url || '').trim()
  if (!videoUrl) {
    if (Array.isArray(data.urls) && data.urls.length) {
      throw new Error('该链接是图集作品，暂不支持复刻（需要视频）')
    }
    throw new Error('备用解析未返回视频地址')
  }

  return {
    data: { ...data, url: videoUrl },
    remainingCount:
      data.usage?.remainingCount != null ? Number(data.usage.remainingCount) : undefined,
  }
}
