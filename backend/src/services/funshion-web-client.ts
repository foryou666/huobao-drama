import {
  FUNSHION_TAB_APP_CODE,
  normalizeFunshionAspectRatio,
  normalizeFunshionAuthHeader,
  normalizeFunshionClarity,
  normalizeFunshionDuration,
  resolveFunshionApiBaseUrl,
  resolveFunshionTabAppCode,
  resolveFunshionUpstreamModel,
} from '../constants/funshion-web.js'
import type { VideoContentRef } from '../utils/seedance-content.js'
import type { FunshionWebSession } from './funshion-web-session.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'

function authHeader(session: FunshionWebSession): string {
  const raw = normalizeFunshionAuthHeader(session.token)
  if (!raw) throw new Error('S通道8 未配置 Token')
  return raw
}

function baseUrl(session: FunshionWebSession): string {
  return resolveFunshionApiBaseUrl(session.baseUrl)
}

async function funshionRequest(
  session: FunshionWebSession,
  path: string,
  init: RequestInit = {},
): Promise<any> {
  const url = `${baseUrl(session)}${path.startsWith('/') ? path : `/${path}`}`
  const headers = new Headers(init.headers || {})
  if (!headers.has('Authorization')) headers.set('Authorization', authHeader(session))
  if (!headers.has('Accept')) headers.set('Accept', 'application/json, text/plain, */*')
  if (!headers.has('User-Agent')) headers.set('User-Agent', UA)
  if (!headers.has('Origin')) headers.set('Origin', baseUrl(session))
  if (!headers.has('Referer')) headers.set('Referer', `${baseUrl(session)}/ai-app/video`)
  if (init.body && !headers.has('Content-Type') && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }

  const resp = await fetch(url, { ...init, headers })
  const text = await resp.text()
  let payload: any = null
  try {
    payload = text ? JSON.parse(text) : null
  } catch {
    throw new Error(`橙星响应非 JSON (${resp.status}): ${text.slice(0, 200)}`)
  }
  if (resp.status === 401 || payload?.code === 401) {
    throw new Error('橙星登录已失效，请重新从视频页复制 Token')
  }
  if (resp.status >= 400) {
    throw new Error(`橙星 HTTP ${resp.status}: ${payload?.msg || payload?.message || text.slice(0, 200)}`)
  }
  return payload
}

export async function validateFunshionSession(session: FunshionWebSession): Promise<boolean> {
  try {
    const payload = await funshionRequest(session, '/service/user/get/userCoin/info', { method: 'GET' })
    const code = payload?.code
    return code == null || Number(code) === 200
  } catch {
    return false
  }
}

export type FunshionUserCoinInfo = {
  userId: number | null
  coinAmount: number
  coinVip: number
  coinPackage: number
  coinGive: number
}

/** GET /service/user/get/userCoin/info — 上游星币余额 */
export async function fetchFunshionUserCoin(session: FunshionWebSession): Promise<FunshionUserCoinInfo> {
  const payload = await funshionRequest(session, '/service/user/get/userCoin/info', { method: 'GET' })
  if (Number(payload?.code) !== 200 && payload?.code != null) {
    throw new Error(payload?.msg || payload?.message || '查询橙星余额失败')
  }
  const data = payload?.data || {}
  const num = (v: unknown) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : 0
  }
  return {
    userId: data.userId != null && Number.isFinite(Number(data.userId)) ? Number(data.userId) : null,
    coinAmount: num(data.coinAmount ?? data.coin_amount ?? data.totalCoin),
    coinVip: num(data.coinVip ?? data.coin_vip),
    coinPackage: num(data.coinPackage ?? data.coin_package),
    coinGive: num(data.coinGive ?? data.coin_give),
  }
}

export async function createFunshionAppboxProject(
  session: FunshionWebSession,
  appId: string,
): Promise<string> {
  const payload = await funshionRequest(session, '/service/workflow/project/appbox/create', {
    method: 'POST',
    body: JSON.stringify({ appId }),
  })
  if (Number(payload?.code) !== 200) {
    throw new Error(payload?.msg || payload?.message || '创建橙星视频项目失败')
  }
  const id = payload?.data?.id
  if (!id) throw new Error('橙星未返回项目 ID')
  return String(id)
}

export async function ensureFunshionProjectId(session: FunshionWebSession): Promise<string> {
  const existing = String(session.projectId || '').trim()
  if (existing) return existing
  const appId = String(session.appId || '').trim()
  if (!appId) {
    throw new Error('请在设置中填写视频页项目 ID（URL /ai-app/video/后面那段），或填写 appId 以便自动创建项目')
  }
  const projectId = await createFunshionAppboxProject(session, appId)
  const { setFunshionWebSession } = await import('./funshion-web-session.js')
  setFunshionWebSession({
    id: session.id,
    project_id: projectId,
    set_active: false,
  })
  session.projectId = projectId
  return projectId
}

export async function uploadFunshionFile(
  session: FunshionWebSession,
  file: Buffer,
  filename: string,
  mime = 'application/octet-stream',
): Promise<{ fileUrl: string; fileId: string }> {
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(file)], { type: mime }), filename)
  const payload = await funshionRequest(session, '/service/workflow/common/file/upload', {
    method: 'POST',
    body: form,
  })
  if (Number(payload?.code) !== 200) {
    throw new Error(payload?.msg || '橙星上传失败')
  }
  const fileUrl = payload?.data?.fileUrl || payload?.data?.url
  const fileId = payload?.data?.fileId || payload?.data?.id || ''
  if (!fileUrl) throw new Error('橙星上传未返回文件地址')
  return { fileUrl: String(fileUrl), fileId: String(fileId || '') }
}

/** 橙星多参：role / scene / prop / scene_image / other。全部打 other 时道具不会按道具锁外观。 */
export function mapFunshionMediaCategory(ref: Pick<VideoContentRef, 'type' | 'role' | 'source'>): string {
  const raw = String(ref.source || '').trim().toLowerCase()
  if (raw === 'character' || raw === 'role') return 'role'
  if (raw === 'scene') return 'scene'
  if (raw === 'prop') return 'prop'
  if (raw === 'scene_image' || raw === 'blocking') return 'scene_image'
  return 'other'
}

function defaultMediaName(type: 'image' | 'video' | 'audio', index: number) {
  if (type === 'image') return `图${index + 1}`
  if (type === 'video') return `视频${index + 1}`
  return `音频${index + 1}`
}

function buildMediaItems(refs: VideoContentRef[], type: 'image' | 'video' | 'audio') {
  return refs
    .filter(ref => ref.type === type && ref.url)
    .map((ref, index) => ({
      type,
      category: mapFunshionMediaCategory(ref),
      url: ref.url,
      name: String(ref.label || '').trim() || defaultMediaName(type, index),
      num: index + 1,
      id: '',
      resourceId: '',
    }))
}

function collectMentionedMediaIndices(text: string) {
  const images = new Set<number>()
  const videos = new Set<number>()
  const audios = new Set<number>()
  const pattern = /@?(?:图片|图|image)\s*(\d+)|@?(?:视频|video)\s*(\d+)|@?(?:音频|audio)\s*(\d+)/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    if (match[1]) images.add(Number(match[1]))
    if (match[2]) videos.add(Number(match[2]))
    if (match[3]) audios.add(Number(match[3]))
  }
  return { images, videos, audios }
}

/** 橙星按 @图片N 绑素材；补上未 @ 到的道具/角色图，避免只当弱参考。 */
export function prepareFunshionVideoPrompt(prompt: string, refs: VideoContentRef[]): string {
  let text = String(prompt || '')
    .replace(/(?<!@)图片\s*(\d+)/gi, '@图片$1')
    .replace(/(?<!@)视频\s*(\d+)/gi, '@视频$1')
    .replace(/(?<!@)音频\s*(\d+)/gi, '@音频$1')

  if (!refs.length) return text.trim()

  const mentioned = collectMentionedMediaIndices(text)
  const missing: string[] = []
  let imageIdx = 0
  let videoIdx = 0
  let audioIdx = 0
  for (const ref of refs) {
    if (ref.type === 'image') {
      imageIdx += 1
      if (!mentioned.images.has(imageIdx)) missing.push(`@图片${imageIdx}`)
    } else if (ref.type === 'video') {
      videoIdx += 1
      if (!mentioned.videos.has(videoIdx)) missing.push(`@视频${videoIdx}`)
    } else if (ref.type === 'audio') {
      audioIdx += 1
      if (!mentioned.audios.has(audioIdx)) missing.push(`@音频${audioIdx}`)
    }
  }
  if (!missing.length) return text.trim()
  const body = text.trim()
  return body ? `${missing.join(' ')} ${body}` : missing.join(' ')
}

export function buildFunshionVideoTaskBody(input: {
  projectId: string
  model?: string | null
  prompt: string
  duration?: number | null
  aspectRatio?: string | null
  resolution?: string | null
  refs: VideoContentRef[]
}) {
  const pictures = buildMediaItems(input.refs, 'image')
  const videos = buildMediaItems(input.refs, 'video')
  const audios = buildMediaItems(input.refs, 'audio')
  const duration = normalizeFunshionDuration(input.duration, input.model)
  const clarity = normalizeFunshionClarity(input.resolution, undefined, input.model)
  const refCount = pictures.length + videos.length + audios.length
  const tabAppCode = resolveFunshionTabAppCode(refCount)

  return {
    prompt: prepareFunshionVideoPrompt(input.prompt, input.refs),
    model: resolveFunshionUpstreamModel(input.model),
    aspectRatio: normalizeFunshionAspectRatio(input.aspectRatio),
    clarity,
    duration: String(duration),
    audioEnable: true,
    videoCount: 1,
    images: pictures.map(item => item.url),
    pictures,
    videos,
    audios,
    userProjectId: input.projectId,
    tabAppCode,
  }
}

export async function submitFunshionVideoTask(
  session: FunshionWebSession,
  body: Record<string, unknown>,
): Promise<string> {
  const payload = await funshionRequest(session, '/service/workflow/project/appbox/video/task', {
    method: 'POST',
    body: JSON.stringify(body),
  })
  if (Number(payload?.code) === 407) {
    throw new Error('提示词含敏感词，请修改后重试')
  }
  if (Number(payload?.code) !== 200) {
    throw new Error(payload?.msg || payload?.message || '橙星提交视频任务失败')
  }
  const taskId = payload?.data?.taskId || payload?.data?.id
  if (!taskId) throw new Error('橙星未返回 taskId')
  return String(taskId)
}

export async function pollFunshionVideoTask(
  session: FunshionWebSession,
  projectId: string,
  taskId: string,
  tabAppCode: string = FUNSHION_TAB_APP_CODE,
  promptHint?: string | null,
): Promise<{ status: 'processing' | 'completed' | 'failed'; videoUrl?: string | null; error?: string | null; resolvedTaskId?: string | null; resourceId?: string | null }> {
  const tab = String(tabAppCode || FUNSHION_TAB_APP_CODE).trim() || FUNSHION_TAB_APP_CODE
  const list = await listFunshionProjectResources(session, projectId, tab, 200)

  const needle = String(taskId || '').trim()
  const prompt = String(promptHint || '').trim()
  let hit = list.find((item: any) => {
    const candidates = [
      item?.taskId,
      item?.id,
      item?.data?.taskId,
      item?.extend?.taskId,
      item?.extra?.taskId,
    ]
    return candidates.some(v => String(v || '') === needle)
  })
  // 橙星偶发：提交返回的 taskId 与资源列表 taskId 不一致，回退按完整提示词匹配
  if (!hit && prompt) {
    hit = list.find((item: any) => {
      const p = String(item?.data?.extra?.prompt || item?.data?.prompt || item?.prompt || '')
      return p === prompt || (prompt.length > 24 && p.includes(prompt.slice(-24)))
    }) || null
  }

  if (!hit) return { status: 'processing' }

  const resolvedTaskId = hit?.taskId != null ? String(hit.taskId) : null
  const resourceId = hit?.id != null ? String(hit.id) : null
  const status = String(
    hit.taskStatus || hit.status || hit.state || hit?.data?.taskStatus || hit?.data?.status || '',
  ).toUpperCase()
  if (['SUCCESS', 'COMPLETED', 'DONE', 'FINISH', 'FINISHED'].includes(status) || status === '1') {
    const videoUrl = hit?.data?.url
      || hit?.data?.originUrl
      || hit?.data?.videoUrl
      || hit?.url
      || hit?.videoUrl
      || hit?.resourceUrl
      || hit?.fileUrl
      || null
    if (!videoUrl) return { status: 'processing', resolvedTaskId, resourceId }
    return { status: 'completed', videoUrl: String(videoUrl), resolvedTaskId, resourceId }
  }
  if (['FAILED', 'ERROR', 'FAIL', '4', '-1'].includes(status)) {
    return {
      status: 'failed',
      error: hit?.taskMessage || hit?.errorMsg || hit?.data?.message || hit?.msg || '橙星生成失败',
      resolvedTaskId,
      resourceId,
    }
  }
  return { status: 'processing', resolvedTaskId, resourceId }
}

export type FunshionEnhanceClarityOption = {
  label: string
  value: string
  isDefault?: boolean
  disabled?: boolean
}

/** GET /storyboard/ai/video-enhance/input/{videoResId} */
export async function getFunshionEnhanceInput(
  session: FunshionWebSession,
  videoResId: string,
): Promise<{ clarity: FunshionEnhanceClarityOption[]; estimateCoinCount: FunshionEnhanceClarityOption[] }> {
  const id = String(videoResId || '').trim()
  if (!id) throw new Error('缺少视频资源 ID')
  const payload = await funshionRequest(
    session,
    `/service/workflow/storyboard/ai/video-enhance/input/${encodeURIComponent(id)}`,
    { method: 'GET' },
  )
  if (Number(payload?.code) !== 200) {
    throw new Error(payload?.msg || payload?.message || '查询超分参数失败')
  }
  return {
    clarity: Array.isArray(payload?.data?.clarity) ? payload.data.clarity : [],
    estimateCoinCount: Array.isArray(payload?.data?.estimateCoinCount) ? payload.data.estimateCoinCount : [],
  }
}

/**
 * POST /storyboard/ai/video-enhance/task
 * 注意字段名是 videoResId（不是 videoResourceId）
 */
export async function submitFunshionEnhanceTask(
  session: FunshionWebSession,
  input: { videoResId: string; clarity: string; sceneId?: string | null },
): Promise<{ taskId: string; resourceId: string; taskStatus: string }> {
  const videoResId = String(input.videoResId || '').trim()
  const clarity = String(input.clarity || '').trim()
  if (!videoResId) throw new Error('缺少视频资源 ID')
  if (!clarity) throw new Error('缺少超分清晰度')
  const body: Record<string, unknown> = { videoResId, clarity }
  const sceneId = String(input.sceneId || '').trim()
  if (sceneId) body.sceneId = sceneId

  const payload = await funshionRequest(session, '/service/workflow/storyboard/ai/video-enhance/task', {
    method: 'POST',
    body: JSON.stringify(body),
  })
  if (Number(payload?.code) !== 200) {
    throw new Error(payload?.msg || payload?.message || '提交超分任务失败')
  }
  const taskId = payload?.data?.taskId || payload?.data?.id
  const resourceId = payload?.data?.resourceId || payload?.data?.id
  if (!taskId) throw new Error('橙星未返回超分 taskId')
  return {
    taskId: String(taskId),
    resourceId: resourceId != null ? String(resourceId) : '',
    taskStatus: String(payload?.data?.taskStatus || 'QUEUED'),
  }
}

/**
 * POST /storyboard/ai/video-subtitle-erase/task
 * 网页 ResultArea：{ videoResId }；分镜流可附带 sceneId
 */
export async function submitFunshionSubtitleEraseTask(
  session: FunshionWebSession,
  input: { videoResId: string; sceneId?: string | null },
): Promise<{ taskId: string; resourceId: string; taskStatus: string }> {
  const videoResId = String(input.videoResId || '').trim()
  if (!videoResId) throw new Error('缺少视频资源 ID')
  const body: Record<string, unknown> = { videoResId }
  const sceneId = String(input.sceneId || '').trim()
  if (sceneId) body.sceneId = sceneId

  const payload = await funshionRequest(session, '/service/workflow/storyboard/ai/video-subtitle-erase/task', {
    method: 'POST',
    body: JSON.stringify(body),
  })
  if (Number(payload?.code) !== 200) {
    throw new Error(payload?.msg || payload?.message || '提交去字幕任务失败')
  }
  const taskId = payload?.data?.taskId || payload?.data?.id
  const resourceId = payload?.data?.resourceId || payload?.data?.id
  if (!taskId) throw new Error('橙星未返回去字幕 taskId')
  return {
    taskId: String(taskId),
    resourceId: resourceId != null ? String(resourceId) : '',
    taskStatus: String(payload?.data?.taskStatus || 'QUEUED'),
  }
}

export async function pollFunshionEnhanceTask(
  session: FunshionWebSession,
  projectId: string,
  taskId: string,
  tabAppCode: string = FUNSHION_TAB_APP_CODE,
  enhanceResourceId?: string | null,
): Promise<{ status: 'processing' | 'completed' | 'failed'; videoUrl?: string | null; error?: string | null }> {
  const list = await listFunshionProjectResources(session, projectId, tabAppCode)

  const needleTask = String(taskId || '').trim()
  const needleRes = String(enhanceResourceId || '').trim()
  const hit = list.find((item: any) => {
    if (needleRes && String(item?.id || '') === needleRes) return true
    return String(item?.taskId || '') === needleTask
  })
  if (!hit) return { status: 'processing' }

  const status = String(hit.taskStatus || hit.status || '').toUpperCase()
  if (['SUCCESS', 'COMPLETED', 'DONE', 'FINISH', 'FINISHED'].includes(status) || status === '1') {
    const videoUrl = hit?.data?.url
      || hit?.data?.originUrl
      || hit?.data?.videoUrl
      || hit?.url
      || null
    if (!videoUrl) return { status: 'processing' }
    return { status: 'completed', videoUrl: String(videoUrl) }
  }
  if (['FAILED', 'ERROR', 'FAIL', '4', '-1'].includes(status)) {
    return {
      status: 'failed',
      error: hit?.taskMessage || hit?.errorMsg || hit?.data?.message || '橙星超分失败',
    }
  }
  return { status: 'processing' }
}

/** 去字幕轮询与超分共用资源列表；失败文案单独区分 */
export async function pollFunshionSubtitleEraseTask(
  session: FunshionWebSession,
  projectId: string,
  taskId: string,
  tabAppCode: string = FUNSHION_TAB_APP_CODE,
  resourceId?: string | null,
): Promise<{ status: 'processing' | 'completed' | 'failed'; videoUrl?: string | null; error?: string | null }> {
  const result = await pollFunshionEnhanceTask(session, projectId, taskId, tabAppCode, resourceId)
  if (result.status === 'failed' && result.error === '橙星超分失败') {
    return { ...result, error: '橙星去字幕失败' }
  }
  return result
}

export async function listFunshionProjectResources(
  session: FunshionWebSession,
  projectId: string,
  tabAppCode: string = FUNSHION_TAB_APP_CODE,
  pageSize = 500,
): Promise<any[]> {
  const tab = String(tabAppCode || FUNSHION_TAB_APP_CODE).trim() || FUNSHION_TAB_APP_CODE
  const size = Math.min(500, Math.max(1, Number(pageSize) || 500))
  const payload = await funshionRequest(
    session,
    `/service/workflow/resource/project/${encodeURIComponent(projectId)}?tabAppCode=${encodeURIComponent(tab)}&pageSize=${size}&pageNum=1`,
    { method: 'GET' },
  )
  if (Number(payload?.code) !== 200 && payload?.code != null) {
    throw new Error(payload?.msg || '查询橙星资源失败')
  }
  if (Array.isArray(payload?.data?.content)) return payload.data.content
  if (Array.isArray(payload?.data?.list)) return payload.data.list
  if (Array.isArray(payload?.data)) return payload.data
  return []
}

/** 从橙星视频 URL / 本地路径 / style 解析 wf-{resourceId} 或 |resid: */
export function extractFunshionVideoResId(...candidates: Array<string | null | undefined>): string | null {
  for (const raw of candidates) {
    const s = String(raw || '')
    const wf = s.match(/wf-([a-f0-9]{20,})(?:-|\.|_|$|\?)/i)
    if (wf?.[1]) return wf[1]
    const resid = s.match(/(?:^|\|)resid:([a-f0-9]{16,})(?:\||$)/i)
    if (resid?.[1]) return resid[1]
  }
  return null
}

export function hasFunshionVideoResHint(video: {
  videoUrl?: string | null
  localPath?: string | null
  taskId?: string | null
  style?: string | null
}): boolean {
  return !!(
    extractFunshionVideoResId(video.videoUrl, video.localPath, video.style)
    || String(video.taskId || '').trim()
  )
}

function extractFunshionUrlNeedles(...candidates: Array<string | null | undefined>): string[] {
  const out: string[] = []
  for (const raw of candidates) {
    const s = String(raw || '')
    const jy = s.match(/everphoto-jianying-assets\/([a-f0-9]{16,})/i)
    if (jy?.[1]) out.push(jy[1])
    const volc = s.match(/doubao-seedance[^/\s]*\/([A-Za-z0-9]{16,})/i)
    if (volc?.[1]) out.push(volc[1])
    const oss = s.match(/funstudio\/videoprod\/wf-([a-f0-9]{16,})/i)
    if (oss?.[1]) out.push(oss[1])
  }
  return [...new Set(out)]
}

function funshionResourceSucceeded(item: any): boolean {
  const st = String(item?.taskStatus || item?.status || item?.state || item?.data?.taskStatus || '').toUpperCase()
  return st === 'SUCCESS' || st === 'COMPLETED' || st === 'DONE' || st === '1' || st === ''
}

export async function resolveFunshionProjectVideoResId(
  session: FunshionWebSession,
  projectId: string,
  tabAppCode: string,
  video: {
    videoUrl?: string | null
    localPath?: string | null
    taskId?: string | null
    style?: string | null
    prompt?: string | null
  },
): Promise<string> {
  const fromLocal = extractFunshionVideoResId(video.videoUrl, video.localPath, video.style)
  if (fromLocal) {
    try {
      await getFunshionEnhanceInput(session, fromLocal)
      return fromLocal
    } catch {
      /* fall through to list match */
    }
  }

  const list = await listFunshionProjectResources(session, projectId, tabAppCode)
  const taskId = String(video.taskId || '').trim()
  const prompt = String(video.prompt || '').trim()
  const needles = extractFunshionUrlNeedles(video.videoUrl, video.localPath)

  let hit = taskId
    ? list.find((item: any) => String(item?.taskId || '') === taskId && funshionResourceSucceeded(item))
    : null
  if (!hit && needles.length) {
    hit = list.find((item: any) => {
      const blob = JSON.stringify(item)
      return needles.some(n => blob.includes(n)) && funshionResourceSucceeded(item)
    }) || null
  }
  if (!hit && prompt.length > 40) {
    hit = list.find((item: any) => {
      const p = String(item?.data?.extra?.prompt || item?.data?.prompt || item?.prompt || '')
      return p === prompt && funshionResourceSucceeded(item)
    }) || null
  }
  if (hit?.id) {
    const id = String(hit.id)
    await getFunshionEnhanceInput(session, id)
    return id
  }

  throw new Error('找不到橙星视频资源。该成片没有橙星资源 ID 时无法走通道8免费后处理，请改用火山去字幕或高清')
}
