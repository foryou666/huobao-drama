/**
 * 净影 API（https://api.vidtidy.cn）— 短视频链接解析 / 无水印直链
 * 失败时自动回退 nologo（NOLOGO_API_TOKEN），见 nologo-client.ts
 */
import { NOLOGO_PARSE_URL, parseShareUrlNologo } from './nologo-client.js'

const VIDTIDY_PARSE_URL = process.env.VIDTIDY_PARSE_URL || 'https://api.vidtidy.cn/api/v1/parse'

export type VidtidyParseData = {
  url?: string | null
  title?: string | null
  desc?: string | null
  authorName?: string | null
  authorAvatar?: string | null
  photo?: string | null
  picsList?: string[]
  videosList?: string[]
  encryption?: boolean
}

export type VidtidyParseResult = {
  data: VidtidyParseData
  cost?: string
  balance?: string
}

function getApiKey(): string {
  const key = String(process.env.VIDTIDY_API_KEY || '').trim()
  if (!key) {
    // 路由层会再脱敏；此处保留运维可检索关键词
    throw new Error('未配置视频解析服务密钥（VIDTIDY_API_KEY）')
  }
  return key
}

async function parseShareUrlVidtidy(shareUrl: string): Promise<VidtidyParseResult> {
  const endpoint = new URL(VIDTIDY_PARSE_URL)
  endpoint.searchParams.set('url', shareUrl)

  const resp = await fetch(endpoint.toString(), {
    method: 'GET',
    headers: {
      'X-API-KEY': getApiKey(),
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(45_000),
  })

  const text = await resp.text()
  let json: any
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`视频解析接口返回非 JSON（HTTP ${resp.status}）`)
  }

  if (resp.status === 401) throw new Error('视频解析服务密钥无效')
  if (resp.status === 402) throw new Error('视频解析服务余额不足，请充值后重试')
  if (resp.status === 429) throw new Error('视频解析调用过于频繁，请稍后重试')

  const code = json?.code
  if (code !== 200 && code !== '200') {
    throw new Error(String(json?.msg || `视频解析失败（code=${code}）`))
  }

  const data = (json?.data || {}) as VidtidyParseData
  const videoUrl = String(data.url || data.videosList?.[0] || '').trim()
  if (!videoUrl) {
    if (Array.isArray(data.picsList) && data.picsList.length) {
      throw new Error('该链接是图集作品，暂不支持复刻（需要视频）')
    }
    throw new Error('未解析到视频地址，请换一条公开可播的抖音链接')
  }

  return {
    data: { ...data, url: videoUrl },
    cost: json?.cost != null ? String(json.cost) : undefined,
    balance: json?.balance != null ? String(json.balance) : undefined,
  }
}

export type DouyinDownloadProviderId = 'vidtidy' | 'nologo'

function maskSecret(value: string) {
  const text = String(value || '').trim()
  if (!text) return ''
  if (text.length <= 8) return '••••'
  return `${text.slice(0, 4)}…${text.slice(-4)}`
}

/** 后台可见的两套抖音下载上游。只返回是否配置和打码后的密钥。 */
export function listDouyinDownloadProviders() {
  const vidtidyKey = String(process.env.VIDTIDY_API_KEY || '').trim()
  const nologoToken = String(process.env.NOLOGO_API_TOKEN || '').trim()
  return [
    {
      id: 'vidtidy' as const,
      name: '净影',
      role: '主用',
      endpoint: VIDTIDY_PARSE_URL,
      configured: Boolean(vidtidyKey),
      keyMasked: maskSecret(vidtidyKey),
    },
    {
      id: 'nologo' as const,
      name: 'nologo',
      role: '备用',
      endpoint: NOLOGO_PARSE_URL,
      configured: Boolean(nologoToken),
      keyMasked: maskSecret(nologoToken),
    },
  ]
}

/** 指定上游解析；auto 先净影，失败再走 nologo */
export async function parseDouyinShare(
  shareUrl: string,
  provider: 'auto' | DouyinDownloadProviderId = 'auto',
): Promise<{ provider: DouyinDownloadProviderId; data: VidtidyParseData }> {
  const url = String(shareUrl || '').trim()
  if (!url) throw new Error('请提供视频链接')
  if (provider === 'vidtidy') {
    const parsed = await parseShareUrlVidtidy(url)
    return { provider: 'vidtidy', data: parsed.data }
  }
  if (provider === 'nologo') {
    const parsed = await parseShareUrlNologo(url)
    return {
      provider: 'nologo',
      data: {
        url: parsed.data.url,
        title: parsed.data.title || null,
        desc: parsed.data.desc || null,
      },
    }
  }
  try {
    const parsed = await parseShareUrlVidtidy(url)
    return { provider: 'vidtidy', data: parsed.data }
  } catch (primaryErr) {
    if (!String(process.env.NOLOGO_API_TOKEN || '').trim()) throw primaryErr
    try {
      const parsed = await parseShareUrlNologo(url)
      return {
        provider: 'nologo',
        data: {
          url: parsed.data.url,
          title: parsed.data.title || null,
          desc: parsed.data.desc || null,
        },
      }
    } catch {
      throw primaryErr
    }
  }
}

/** 解析抖音等平台分享链接，返回无水印直链（需立即转存）；净影失败则回退 nologo */
export async function parseShareUrl(shareUrl: string): Promise<VidtidyParseResult> {
  const url = String(shareUrl || '').trim()
  if (!url) throw new Error('请提供视频链接')

  try {
    return await parseShareUrlVidtidy(url)
  } catch (primaryErr) {
    if (!String(process.env.NOLOGO_API_TOKEN || '').trim()) throw primaryErr
    try {
      const backup = await parseShareUrlNologo(url)
      return {
        data: {
          url: backup.data.url,
          title: backup.data.title || null,
          desc: backup.data.desc || null,
        },
        balance:
          backup.remainingCount != null ? String(backup.remainingCount) : undefined,
      }
    } catch {
      throw primaryErr
    }
  }
}
