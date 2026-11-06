/**
 * 净影 API（https://api.vidtidy.cn）— 短视频链接解析 / 无水印直链
 */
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

/** 解析抖音等平台分享链接，返回无水印直链（需立即转存） */
export async function parseShareUrl(shareUrl: string): Promise<VidtidyParseResult> {
  const url = String(shareUrl || '').trim()
  if (!url) throw new Error('请提供视频链接')

  const endpoint = new URL(VIDTIDY_PARSE_URL)
  endpoint.searchParams.set('url', url)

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
