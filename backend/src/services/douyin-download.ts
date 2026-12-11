import { saveUploadedFile } from '../utils/storage.js'
import {
  listDouyinDownloadProviders,
  parseDouyinShare,
  type DouyinDownloadProviderId,
} from './vidtidy-client.js'

const PROVIDER_NAME: Record<DouyinDownloadProviderId, string> = {
  vidtidy: '净影',
  nologo: 'nologo',
}

const DOWNLOAD_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'

export function douyinDownloadProviderViews() {
  return listDouyinDownloadProviders()
}

async function saveRemoteVideo(remoteUrl: string) {
  const resp = await fetch(remoteUrl, {
    method: 'GET',
    headers: {
      'User-Agent': DOWNLOAD_UA,
      Referer: 'https://www.douyin.com/',
      Accept: '*/*',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(120_000),
  })
  if (!resp.ok) {
    throw new Error(`原片下载失败（HTTP ${resp.status}），请换一条公开可播链接重试`)
  }
  const ab = await resp.arrayBuffer()
  if (ab.byteLength < 1024) {
    throw new Error('原片下载内容过短，链接可能已失效，请重新解析')
  }
  const ct = String(resp.headers.get('content-type') || '').toLowerCase()
  const ext = ct.includes('webm')
    ? '.webm'
    : ct.includes('quicktime') || ct.includes('mov')
      ? '.mov'
      : '.mp4'
  return saveUploadedFile(ab, 'douyin-download', `source${ext}`)
}

export async function downloadDouyinShare(shareUrl: string, provider: 'auto' | DouyinDownloadProviderId) {
  const parsed = await parseDouyinShare(shareUrl, provider)
  const remoteUrl = String(parsed.data.url || '').trim()
  if (!remoteUrl) throw new Error('未解析到视频地址')
  const saved = await saveRemoteVideo(remoteUrl)
  const title = String(parsed.data.title || parsed.data.desc || '抖音视频').replace(/\s+/g, ' ').trim().slice(0, 80)
  const ext = saved.endsWith('.webm') ? '.webm' : saved.endsWith('.mov') ? '.mov' : '.mp4'
  return {
    provider: parsed.provider,
    providerName: PROVIDER_NAME[parsed.provider],
    title: title || '抖音视频',
    author: parsed.data.authorName ? String(parsed.data.authorName) : '',
    cover: parsed.data.photo ? String(parsed.data.photo) : '',
    path: saved,
    url: `/${saved}`,
    filename: `${(title || '抖音视频').replace(/[\\/:*?"<>|]/g, '')}${ext}`,
  }
}
