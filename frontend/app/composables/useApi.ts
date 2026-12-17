import { clearAuthSession, getAuthToken } from '~/utils/auth-token'
import { getActiveTeamId } from '~/utils/team-context'

const BASE = '/api/v1'

function timeoutHint(path = '') {
  if (/generate-cover|cover-candidates|apply-cover/.test(path)) {
    return '封面生成请求中断，任务可能仍在后台进行，请稍后刷新查看结果，或重试'
  }
  if (/storyboard|break|拆解/.test(path)) {
    return '请求超时：分镜拆解耗时较长，请稍后刷新页面查看结果，或重试'
  }
  if (/script-assistant\/chat/.test(path)) {
    return '生成时间较长，任务可能仍在进行；请稍后在对话中查看结果'
  }
  return '请求超时或连接中断，请稍后刷新查看结果，或重试'
}

function allowGuestStay() {
  if (typeof window === 'undefined') return false
  if (window.location.hostname.toLowerCase() !== '1314.yingguangai.com') return false
  const path = window.location.pathname
  return path === '/' || path === '/wedding-film' || path.startsWith('/wedding-film/')
}

async function readJsonResponse(resp: Response, path = '') {
  const text = await resp.text()
  if (!text.trim()) {
    if (resp.status === 504 || resp.status === 502 || resp.status === 408) {
      throw new Error(timeoutHint(path))
    }
    throw new Error(`服务器返回空响应 (HTTP ${resp.status})`)
  }
  try {
    return JSON.parse(text)
  } catch {
    const preview = text.slice(0, 120).replace(/\s+/g, ' ')
    throw new Error(`服务器响应无法解析 (HTTP ${resp.status})${preview ? `: ${preview}` : ''}`)
  }
}

async function req<T = any>(method: string, path: string, body?: any): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const token = getAuthToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const teamId = getActiveTeamId()
  if (teamId) headers['X-Team-Id'] = String(teamId)

  const opts: RequestInit = { method, headers }
  if (body) opts.body = JSON.stringify(body)

  const start = performance.now()
  console.log(`%c[API] %c${method} %c${path}`, 'color:#888', 'color:#4fc3f7;font-weight:bold', 'color:#ccc', body || '')

  try {
    const resp = await fetch(`${BASE}${path}`, opts)
    const json = await readJsonResponse(resp, path)
    const ms = Math.round(performance.now() - start)

    if (!resp.ok || (json.code && json.code >= 400)) {
      console.log(`%c[API] %c${method} ${path} %c${resp.status} %c${ms}ms`, 'color:#888', 'color:#ef5350', 'color:#ef5350;font-weight:bold', 'color:#888', json.message || '')
      if (resp.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/register') && !path.startsWith('/auth/invite/')) {
        clearAuthSession()
        if (
          typeof window !== 'undefined'
          && !allowGuestStay()
          && !window.location.pathname.startsWith('/login')
          && !window.location.pathname.startsWith('/join')
        ) {
          window.location.href = '/login'
        }
      }
      throw new Error(json.message || `${resp.status}`)
    }

    console.log(`%c[API] %c${method} ${path} %c${resp.status} %c${ms}ms`, 'color:#888', 'color:#66bb6a', 'color:#66bb6a;font-weight:bold', 'color:#888')
    return json.data ?? json
  } catch (err: any) {
    const ms = Math.round(performance.now() - start)
    const msg = String(err?.message || err || '')
    if (msg.includes('Unexpected end of JSON input') || msg.includes('Failed to execute \'json\'')) {
      throw new Error(timeoutHint(path))
    }
    if (!msg.match(/^\d{3}$/)) {
      console.log(`%c[API] %c${method} ${path} %cERROR %c${ms}ms`, 'color:#888', 'color:#ef5350', 'color:#ef5350;font-weight:bold', 'color:#888', msg)
    }
    throw err
  }
}

export const api = {
  get: <T = any>(p: string) => req<T>('GET', p),
  post: <T = any>(p: string, b?: any) => req<T>('POST', p, b),
  put: <T = any>(p: string, b?: any) => req<T>('PUT', p, b),
  patch: <T = any>(p: string, b?: any) => req<T>('PATCH', p, b),
  del: <T = any>(p: string, b?: any) => req<T>('DELETE', p, b),
}

export const mediaAPI = {
  resolveUrls: (paths: string[]) => api.post<{ urls: Record<string, string> }>('/media/resolve-urls', { paths }),
  resolveUrl: (path: string) => api.get<{ path: string; url: string }>(`/media/url?path=${encodeURIComponent(path)}`),
}

export const dramaAPI = {
  list: (opts?: { includeArchived?: boolean; lite?: boolean; pageSize?: number }) => {
    const q = new URLSearchParams()
    if (opts?.includeArchived) q.set('include_archived', '1')
    if (opts?.lite) q.set('lite', '1')
    if (opts?.pageSize) q.set('page_size', String(opts.pageSize))
    const qs = q.toString()
    return api.get<{ items: any[] }>(`/dramas${qs ? `?${qs}` : ''}`)
  },
  listLite: (opts?: { includeArchived?: boolean; pageSize?: number }) =>
    dramaAPI.list({ ...opts, lite: true }),
  get: (id: number, opts?: { workbench?: boolean }) => {
    const q = opts?.workbench ? '?workbench=1' : ''
    return api.get(`/dramas/${id}${q}`)
  },
  create: (data: any) => api.post('/dramas', data),
  update: (id: number, data: any) => api.put(`/dramas/${id}`, data),
  del: (id: number) => api.del(`/dramas/${id}`),
  archive: (id: number) => api.post(`/dramas/${id}/archive`),
  restore: (id: number) => api.post(`/dramas/${id}/restore`),
  generateCover: (id: number, data?: {
    prompt?: string
    character_ids?: number[]
    scene_ids?: number[]
    character_image_refs?: Record<number, string>
    scene_image_refs?: Record<number, string>
    aspect_ratios?: Array<'9:16' | '16:9' | '3:4' | '4:3'>
  }) =>
    api.post<{
      image_generation_id?: number
      items?: Array<{ aspect_ratio: '9:16' | '16:9' | '3:4' | '4:3'; image_generation_id: number }>
      credits_balance?: number
    }>(
      `/dramas/${id}/generate-cover`,
      data || {},
    ),
  listCoverCandidates: (id: number) =>
    api.get<{
      items?: Array<{
        id: number
        status?: string
        aspect_ratio?: '9:16' | '16:9' | '3:4' | '4:3' | null
        size?: string | null
        local_path?: string | null
        image_url?: string | null
        path?: string | null
        prompt?: string | null
        created_at?: string
        completed_at?: string | null
        error_msg?: string | null
      }>
    }>(`/dramas/${id}/cover-candidates`),
  applyCover: (id: number, data: {
    covers: Partial<Record<'3:4' | '4:3' | '2:3' | '7:10', string>>
    primary_aspect_ratio?: '3:4' | '4:3' | '2:3' | '7:10'
  }) =>
    api.post<{
      thumbnail?: string
      cover_url?: string
      cover_3_4?: string | null
      cover_4_3?: string | null
      cover_2_3?: string | null
      cover_7_10?: string | null
      covers?: Partial<Record<'3:4' | '4:3' | '2:3' | '7:10', string | null>>
    }>(
      `/dramas/${id}/apply-cover`,
      data,
    ),
  shares: (id: number) => api.get(`/dramas/${id}/shares`),
  addShare: (id: number, teamId: number) => api.post(`/dramas/${id}/shares`, { team_id: teamId }),
  removeShare: (id: number, teamId: number) => api.del(`/dramas/${id}/shares/${teamId}`),
}

export const scriptImportAPI = {
  preview: (data: { script_text: string; title?: string }) =>
    api.post<{
      ok: boolean
      reason?: string
      preamble?: string
      episodes: Array<{
        episode_number: number
        marker: string
        title: string
        content: string
        char_count: number
        warn_long: boolean
        risk_long: boolean
      }>
      total_chars: number
      model_note?: string
      warn_chars?: number
      risk_chars?: number
    }>('/script-import/preview', data),
  commit: (data: {
    title: string
    script_text?: string
    style?: string
    director_style?: string
    image_config_id?: number | null
    video_config_id?: number | null
    audio_config_id?: number | null
    episodes?: any[]
  }) => api.post<{
    drama_id: number
    episode_count: number
    image_config_id?: number | null
    script_import?: any
  }>('/script-import/commit', data),
  status: (dramaId: number) => api.get(`/script-import/${dramaId}/status`),
  extract: (dramaId: number) => api.post(`/script-import/${dramaId}/extract`),
  assets: (dramaId: number) => api.get<{
    total: number
    ready_count: number
    missing_count: number
    items: Array<{
      type: 'character' | 'scene' | 'prop'
      id: number
      name: string
      description?: string
      prompt?: string
      has_image: boolean
      image_url?: string | null
    }>
    script_import?: any
  }>(`/script-import/${dramaId}/assets`),
  generateImages: (dramaId: number, data?: {
    character_ids?: number[]
    scene_ids?: number[]
    prop_ids?: number[]
    only_missing?: boolean
  }) => api.post<{
    requested: number
    started: number
    failed: number
    errors: any[]
    assets?: any
  }>(`/script-import/${dramaId}/generate-images`, data || {}),
}

export const autoProduceAPI = {
  create: (data: {
    title: string
    script_text: string
    clip_count?: number
    duration_sec?: number
    aspect_ratio?: '16:9' | '9:16'
    dialogue_lock?: boolean
    generate_images?: boolean
    director_style?: string
    bill_as?: 'enterprise'
    package_sec?: number
    quality?: 'standard' | 'hd'
    coupon_code?: string
    creator_work_id?: number
    storefront_url?: string
    product_image_url?: string
  }) => api.post<any>('/auto-produce/jobs', data),
  list: (limit = 20) => api.get<{ items: any[] }>(`/auto-produce/jobs?limit=${limit}`),
  get: (id: string) => api.get<any>(`/auto-produce/jobs/${id}`),
}

export const promptsAPI = {
  directorStyles: () => api.get<{ items: { id: string; label: string; description: string }[]; default: string }>('/prompts/director-styles'),
}

export const seedanceAPI = {
  models: () => api.get('/ai-configs/seedance-models'),
}

export const episodeAPI = {
  create: (data: any) => api.post('/episodes', data),
  update: (id: number, data: any) => api.put(`/episodes/${id}`, data),
  del: (id: number) => api.del(`/episodes/${id}`),
  characters: (id: number) => api.get(`/episodes/${id}/characters`),
  scenes: (id: number) => api.get(`/episodes/${id}/scenes`),
  storyboards: (id: number) => api.get(`/episodes/${id}/storyboards`),
  shotPlans: (id: number) => api.get(`/episodes/${id}/shot-plans`),
  importShotPlans: (id: number, text: string) => api.post(`/episodes/${id}/shot-plans/import`, { text }),
  generateShotPlans: (id: number) => api.post(`/episodes/${id}/shot-plans/generate`),
  confirmShotPlans: (id: number) => api.post(`/episodes/${id}/shot-plans/confirm`),
  reorderShotPlans: (id: number, orderedIds: number[]) =>
    api.post(`/episodes/${id}/shot-plans/reorder`, { ordered_ids: orderedIds }),
  updateShotPlan: (episodeId: number, planId: number, data: any) =>
    api.put(`/episodes/${episodeId}/shot-plans/${planId}`, data),
  clips: (id: number) => api.get(`/episodes/${id}/clips`),
  autoGroupClips: (id: number) => api.post(`/episodes/${id}/clips/auto-group`),
  movePlanToClip: (episodeId: number, planId: number, targetClipId: number) =>
    api.post(`/episodes/${episodeId}/clips/move-plan`, { plan_id: planId, target_clip_id: targetClipId }),
  pipelineStatus: (id: number) => api.get(`/episodes/${id}/pipeline-status`),
  activityLogs: (id: number, params?: { limit?: number; offset?: number }) => {
    const q = new URLSearchParams()
    if (params?.limit) q.set('limit', String(params.limit))
    if (params?.offset) q.set('offset', String(params.offset))
    const qs = q.toString()
    return api.get<{ items: any[]; total: number; limit: number; offset: number }>(`/episodes/${id}/activity-logs${qs ? `?${qs}` : ''}`)
  },
}

export const storyboardAPI = {
  create: (data: any) => api.post('/storyboards', data),
  update: (id: number, data: any) => api.put(`/storyboards/${id}`, data),
  generateTTS: (id: number) => api.post(`/storyboards/${id}/generate-tts`),
  generateBlocking: (id: number, data?: { blocking_layout?: any; prompt?: string }) =>
    api.post(`/storyboards/${id}/generate-blocking`, data || {}),
  generateFrameFromBlocking: (id: number, data?: { frame_type?: 'first_frame' | 'last_frame'; prompt?: string }) =>
    api.post(`/storyboards/${id}/generate-frame-from-blocking`, data || {}),
  optimizeVideoPrompt: (id: number, data?: {
    current_prompt?: string
    feedback?: string
    mode?: 'polish' | 'rewrite'
    focus?: 'transition' | 'shot' | 'camera' | 'dialogue' | 'general'
  }) =>
    api.post(`/storyboards/${id}/optimize-video-prompt`, data || {}),
  videoPromptHistory: (id: number) => api.get(`/storyboards/${id}/video-prompt-history`),
  restoreVideoPromptHistory: (id: number, historyId: number) =>
    api.post(`/storyboards/${id}/video-prompt-history/${historyId}/restore`),
  del: (id: number) => api.del(`/storyboards/${id}`),
}

function uploadFormHeaders() {
  const headers: Record<string, string> = {}
  const token = getAuthToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const teamId = getActiveTeamId()
  if (teamId) headers['X-Team-Id'] = String(teamId)
  return headers
}

function parseUploadFormResponse(status: number, text: string) {
  let json: { code?: number; message?: string; data?: unknown } = {}
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`上传响应无法解析 (HTTP ${status})`)
  }
  if (status >= 400 || (json.code && json.code >= 400)) {
    if (status === 401) {
      clearAuthSession()
      if (typeof window !== 'undefined' && !allowGuestStay() && !window.location.pathname.startsWith('/login')) {
        window.location.href = '/login'
      }
    }
    throw new Error(json.message || `${status}`)
  }
  return json.data ?? json
}

async function uploadForm(
  path: string,
  form: FormData,
  opts?: { onProgress?: (percent: number) => void },
) {
  if (typeof XMLHttpRequest === 'undefined' || !opts?.onProgress) {
    const resp = await fetch(`${BASE}${path}`, { method: 'POST', headers: uploadFormHeaders(), body: form })
    const text = await resp.text()
    return parseUploadFormResponse(resp.status, text)
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${BASE}${path}`)
    const headers = uploadFormHeaders()
    for (const [key, value] of Object.entries(headers)) {
      xhr.setRequestHeader(key, value)
    }
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return
      opts.onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)))
    }
    xhr.onload = () => {
      try {
        resolve(parseUploadFormResponse(xhr.status, xhr.responseText))
      } catch (err: any) {
        reject(err)
      }
    }
    xhr.onerror = () => reject(new Error('上传失败'))
    xhr.onabort = () => reject(new Error('上传已取消'))
    xhr.send(form)
  })
}

export const uploadAPI = {
  image: (file: File, dramaId?: number | null) => {
    const form = new FormData()
    form.append('file', file)
    if (dramaId != null && Number.isFinite(Number(dramaId)) && Number(dramaId) > 0) {
      form.append('drama_id', String(dramaId))
    }
    return uploadForm('/upload/image', form)
  },
  video: (file: File, dramaId?: number | null, opts?: { onProgress?: (percent: number) => void }) => {
    const form = new FormData()
    form.append('file', file)
    if (dramaId != null && Number.isFinite(Number(dramaId)) && Number(dramaId) > 0) {
      form.append('drama_id', String(dramaId))
    }
    return uploadForm('/upload/video', form, opts)
  },
  audio: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return uploadForm('/upload/audio', form)
  },
}

export const reviewAPI = {
  access: () => api.get<{
    can_use_review: boolean
    opc_team_id: number | null
    opc_team_name: string
    capabilities?: Record<string, boolean>
  }>('/review/access'),
  dramas: () => api.get<{ items: any[]; summary: any }>('/review/dramas'),
  pending: (limit = 80) => api.get<{ items: any[]; total: number }>(`/review/pending?limit=${limit}`),
  notifications: (limit = 50) => api.get<{ items: any[]; unread: number }>(`/review/notifications?limit=${limit}`),
  readNotifications: (ids?: number[] | null) => api.post('/review/notifications/read', { ids: ids || null }),
  starDrama: (dramaId: number, starred: boolean) => api.put(`/review/dramas/${dramaId}/star`, { starred }),
  drama: (dramaId: number) => api.get<{
    drama: any
    items: any[]
    packages?: any[]
    settings?: any
    statuses?: any[]
    comment_tags?: any[]
    activity?: any[]
  }>(`/review/dramas/${dramaId}`),
  updateDramaSettings: (dramaId: number, d: {
    color_mark?: string | null
    brand_name?: string | null
    brand_logo?: string | null
  }) => api.put(`/review/dramas/${dramaId}/settings`, d),
  createStatus: (dramaId: number, d: { key?: string; label: string; color?: string | null }) =>
    api.post<{ items: any[] }>(`/review/dramas/${dramaId}/statuses`, d),
  deleteStatus: (dramaId: number, key: string) => api.del(`/review/dramas/${dramaId}/statuses/${encodeURIComponent(key)}`),
  createTag: (dramaId: number, d: { name: string; color?: string | null }) =>
    api.post<{ item: any; items: any[] }>(`/review/dramas/${dramaId}/tags`, d),
  deleteTag: (tagId: number) => api.del(`/review/tags/${tagId}`),
  createPackage: (dramaId: number, d: { title: string; note?: string | null; submission_ids: number[] }) =>
    api.post<{ item: any }>(`/review/dramas/${dramaId}/packages`, d),
  getPackage: (packageId: number) => api.get<{ item: any }>(`/review/packages/${packageId}`),
  deletePackage: (packageId: number) => api.del(`/review/packages/${packageId}`),
  episodes: (dramaId: number) => api.get<{ drama: any; items: any[] }>(`/review/dramas/${dramaId}/episodes`),
  episode: (dramaId: number, episodeId: number) => api.get<any>(`/review/dramas/${dramaId}/episodes/${episodeId}`),
  createSubmission: (dramaId: number, episodeId: number, d: {
    video_path: string
    video_url?: string | null
    thumbnail_url?: string | null
    duration_sec?: number | null
    title?: string | null
  }) => api.post(`/review/dramas/${dramaId}/episodes/${episodeId}/submissions`, d),
  deleteSubmission: (submissionId: number) => api.del(`/review/submissions/${submissionId}`),
  restoreSubmission: (submissionId: number) => api.post<{ item: any }>(`/review/submissions/${submissionId}/restore`),
  purgeSubmission: (submissionId: number) => api.del(`/review/submissions/${submissionId}/purge`),
  trash: (dramaId: number) => api.get<{ items: any[] }>(`/review/dramas/${dramaId}/trash`),
  setStatus: (submissionId: number, d: { status: string; note?: string | null; color_mark?: string | null }) =>
    api.put(`/review/submissions/${submissionId}/status`, d),
  updateSubmissionMeta: (submissionId: number, d: { title?: string | null; color_mark?: string | null }) =>
    api.put(`/review/submissions/${submissionId}/meta`, d),
  exportComments: (submissionId: number, format: 'csv' | 'json' | 'html' = 'csv') =>
    `/api/v1/review/submissions/${submissionId}/export?format=${format}`,
  comments: (submissionId: number) => api.get<{ items: any[] }>(`/review/submissions/${submissionId}/comments`),
  addComment: (submissionId: number, d: {
    time_sec: number
    body: string
    drawing_json?: string | null
    parent_id?: number | null
    visibility?: 'internal' | 'external'
    tags?: string[]
  }) => api.post(`/review/submissions/${submissionId}/comments`, d),
  resolveComment: (commentId: number, resolved: boolean) =>
    api.put(`/review/comments/${commentId}/resolved`, { resolved }),
  deleteComment: (commentId: number) => api.del(`/review/comments/${commentId}`),
  shares: (dramaId: number) => api.get<{ items: any[] }>(`/review/dramas/${dramaId}/shares`),
  createShare: (submissionId: number, d?: {
    permission?: 'view' | 'comment'
    expires_days?: number | null
    title?: string | null
    password?: string | null
    allow_download?: boolean
    enable_watermark?: boolean
    watermark_text?: string | null
    enable_autoplay?: boolean
    max_view_count?: number | null
  }) => api.post<{ item: any }>(`/review/submissions/${submissionId}/shares`, d || {}),
  revokeShare: (shareId: number) => api.del(`/review/shares/${shareId}`),
  publicBundle: (token: string, password?: string | null) =>
    api.get<any>(`/review/public/${encodeURIComponent(token)}${password ? `?password=${encodeURIComponent(password)}` : ''}`),
  unlockPublic: (token: string, password: string) =>
    api.post<any>(`/review/public/${encodeURIComponent(token)}/unlock`, { password }),
  publicComment: (token: string, d: {
    time_sec: number
    body: string
    drawing_json?: string | null
    author_name?: string | null
    password?: string | null
    parent_id?: number | null
  }) => api.post<{ item: any }>(`/review/public/${encodeURIComponent(token)}/comments`, d),
  todo: (status = 'pending', limit = 80) =>
    api.get<{ items: any[]; total: number; pending: number }>(`/review/todo?status=${encodeURIComponent(status)}&limit=${limit}`),
  decideTodo: (taskId: number, d: { decision: 'approved' | 'rejected'; note?: string | null }) =>
    api.post<{ instance: any }>(`/review/todo/${taskId}/decide`, d),
  reports: (dramaId?: number | null) =>
    api.get<any>(`/review/reports${dramaId ? `?drama_id=${dramaId}` : ''}`),
  members: (dramaId: number) => api.get<{ items: any[]; acl: any; opc_members: any[] }>(`/review/dramas/${dramaId}/members`),
  upsertMember: (dramaId: number, d: {
    user_id: number
    role?: string
    can_upload?: boolean
    can_download?: boolean
    can_share?: boolean
    can_delete?: boolean
    can_manage_flow?: boolean
  }) => api.put<{ item: any; items: any[] }>(`/review/dramas/${dramaId}/members`, d),
  removeMember: (dramaId: number, userId: number) => api.del(`/review/dramas/${dramaId}/members/${userId}`),
  flows: (dramaId: number) => api.get<{ items: any[] }>(`/review/dramas/${dramaId}/flows`),
  createFlow: (dramaId: number, d: {
    name: string
    is_default?: boolean
    nodes?: Array<{ name: string; sign_mode?: string; target_status?: string | null }>
  }) => api.post<{ item: any; items: any[] }>(`/review/dramas/${dramaId}/flows`, d),
  deleteFlow: (flowId: number) => api.del(`/review/flows/${flowId}`),
  startFlow: (submissionId: number, d: { template_id?: number | null; assignee_ids: number[] }) =>
    api.post<{ instance: any }>(`/review/submissions/${submissionId}/flow/start`, d),
  submissionFlows: (submissionId: number) => api.get<{ items: any[] }>(`/review/submissions/${submissionId}/flows`),
}

export const agentAPI = {
  chat: (
    type: string,
    body: {
      message: string
      drama_id: number
      episode_id: number
      history?: { role: 'user' | 'assistant'; content: string }[]
      context?: string
    },
  ) => api.post<{ text: string; toolCalls?: { toolName?: string }[]; toolResults?: unknown[] }>(
    `/agent/${type}/chat`,
    body,
  ),
}

export interface AssistantDbMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
  tool_summary: string | null
  attachments?: string | null
  created_at: string
  sort_order: number
}

export type AssistantStreamHandlers = {
  onUser?: (data: { id: number; content: string; created_at: string }) => void
  onDelta?: (text: string) => void
  onTool?: (name: string) => void
  onDone?: (data: {
    assistant_message_id: number
    text: string
    tool_summary: string | null
    attachments?: import('~/composables/useEpisodeAssistant').AssistantAttachment[]
    mutated: boolean
  }) => void
  onError?: (message: string) => void
}

function parseSseBlock(block: string) {
  let event = 'message'
  const dataLines: string[] = []
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
  }
  if (!dataLines.length) return null
  try {
    return { event, data: JSON.parse(dataLines.join('\n')) }
  } catch {
    return null
  }
}

export const assistantAPI = {
  listMessages: (episodeId: number, stepKey: string) =>
    api.get<{ items: AssistantDbMessage[]; thread_id: number | null }>(
      `/assistant/messages?episode_id=${episodeId}&step_key=${encodeURIComponent(stepKey)}`,
    ),
  clearMessages: (episodeId: number, stepKey: string) =>
    api.del(`/assistant/messages?episode_id=${episodeId}&step_key=${encodeURIComponent(stepKey)}`),
  recordActivity: (body: {
    episode_id: number
    step_key: string
    agent_type: string
    user_message: string
    assistant_message: string
    attachments?: Array<Record<string, unknown>>
  }) => api.post<{
    user_message_id: number
    assistant_message_id: number
    attachments?: Array<Record<string, unknown>>
  }>('/assistant/activity', body),
  patchMessage: (messageId: number, body: {
    content?: string
    attachments?: Array<Record<string, unknown>>
  }) => api.patch<{ id: number; content: string; attachments?: Array<Record<string, unknown>> }>(
    `/assistant/messages/${messageId}`,
    body,
  ),
  chatStream: async (
    body: {
      agent_type: string
      message: string
      drama_id: number
      episode_id: number
      step_key: string
      context?: string
    },
    handlers: AssistantStreamHandlers,
    signal?: AbortSignal,
  ) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    const token = getAuthToken()
    if (token) headers.Authorization = `Bearer ${token}`
    const teamId = getActiveTeamId()
    if (teamId) headers['X-Team-Id'] = String(teamId)

    const resp = await fetch(`${BASE}/assistant/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    })

    if (!resp.ok) {
      if (resp.status === 401) {
        clearAuthSession()
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
          window.location.href = '/login'
        }
      }
      const text = await resp.text()
      try {
        const json = JSON.parse(text)
        throw new Error(json.message || `${resp.status}`)
      } catch {
        throw new Error(text || `HTTP ${resp.status}`)
      }
    }

    if (!resp.body) throw new Error('流式响应不可用')

    const reader = resp.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      let sep = buffer.indexOf('\n\n')
      while (sep >= 0) {
        const block = buffer.slice(0, sep)
        buffer = buffer.slice(sep + 2)
        const parsed = parseSseBlock(block)
        if (parsed) {
          if (parsed.event === 'user') handlers.onUser?.(parsed.data)
          else if (parsed.event === 'delta') handlers.onDelta?.(parsed.data.text || '')
          else if (parsed.event === 'tool') handlers.onTool?.(parsed.data.name || '')
          else if (parsed.event === 'done') handlers.onDone?.(parsed.data)
          else if (parsed.event === 'error') handlers.onError?.(parsed.data.message || 'stream error')
        }
        sep = buffer.indexOf('\n\n')
      }
    }
  },
}

export const portraitAPI = {
  guide: () => api.get('/portraits/guide'),
  bind: (id: number, data: {
    portrait_type?: 'ai' | 'real_person'
    seedance_asset_id?: string | null
    seedance_asset_group_id?: string | null
    seedance_asset_status?: string | null
  }) => api.put(`/portraits/characters/${id}`, data),
  syncAsset: (id: number, opts?: {
    force?: boolean
    outfit_id?: string | null
    candidate_id?: string | null
    provider?: 'volcengine' | 'spark_hub' | string | null
  }) =>
    api.post(`/portraits/characters/${id}/sync-asset`, opts || {}),
  assetStatus: (id: number, opts?: {
    outfit_id?: string | null
    candidate_id?: string | null
    provider?: 'volcengine' | 'spark_hub' | string | null
  }) => {
    const qs = new URLSearchParams()
    if (opts?.outfit_id) qs.set('outfit_id', opts.outfit_id)
    if (opts?.candidate_id) qs.set('candidate_id', opts.candidate_id)
    if (opts?.provider) qs.set('provider', String(opts.provider))
    const q = qs.toString()
    return api.get(`/portraits/characters/${id}/asset-status${q ? `?${q}` : ''}`)
  },
  cancelAsset: (id: number, opts?: {
    outfit_id?: string | null
    candidate_id?: string | null
    provider?: 'volcengine' | 'spark_hub' | string | null
  }) =>
    api.del(`/portraits/characters/${id}/asset`, {
      ...(opts?.outfit_id ? { outfit_id: opts.outfit_id } : {}),
      ...(opts?.candidate_id ? { candidate_id: opts.candidate_id } : {}),
      ...(opts?.provider ? { provider: opts.provider } : {}),
    }),
  adminSummary: () => api.get('/portraits/admin/summary'),
  adminRecords: (params?: { status?: string; config_id?: number | string; q?: string; limit?: number; offset?: number }) => {
    const qs = new URLSearchParams()
    if (params?.status) qs.set('status', String(params.status))
    if (params?.config_id != null && params.config_id !== '') qs.set('config_id', String(params.config_id))
    if (params?.q) qs.set('q', String(params.q))
    if (params?.limit != null) qs.set('limit', String(params.limit))
    if (params?.offset != null) qs.set('offset', String(params.offset))
    const q = qs.toString()
    return api.get(`/portraits/admin/records${q ? `?${q}` : ''}`)
  },
  adminUpdateQuota: (configId: number, portrait_asset_quota: number) =>
    api.put(`/portraits/admin/keys/${configId}/quota`, { portrait_asset_quota }),
  adminCancelRecord: (id: number) => api.del(`/portraits/admin/records/${id}`),
  adminRecertifyRecord: (id: number) => api.post(`/portraits/admin/records/${id}/recertify`),
}

export const characterAPI = {
  create: (data: {
    drama_id: number
    episode_id?: number
    name: string
    role?: string
    description?: string
    appearance?: string
    personality?: string
    image_prompt?: string
  }) => api.post('/characters', data),
  update: (id: number, data: any) => api.put(`/characters/${id}`, data),
  voiceSample: (id: number, episodeId: number) => api.post(`/characters/${id}/generate-voice-sample`, { episode_id: episodeId }),
  uploadImage: (id: number, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return uploadForm(`/characters/${id}/upload-image`, form)
  },
  generateImage: (id: number, episodeId: number, prompt?: string) =>
    api.post(`/characters/${id}/generate-image`, { episode_id: episodeId, ...(prompt ? { prompt } : {}) }),
  transformImage: (id: number, episodeId: number, transformType: string, source?: string) =>
    api.post(`/characters/${id}/transform-image`, {
      episode_id: episodeId,
      transform_type: transformType,
      ...(source && source !== 'primary' ? { source } : {}),
    }),
  generateOutfit: (id: number, data: { episode_id: number; costume_asset_id: number; label?: string; prompt?: string; outfit_id?: string }) =>
    api.post(`/characters/${id}/generate-outfit`, data),
  uploadOutfitCandidate: (
    id: number,
    outfitId: string,
    file: File,
    data?: { label?: string; candidate_label?: string; set_as_default?: boolean; costume_asset_id?: number },
  ) => {
    const form = new FormData()
    form.append('file', file)
    if (data?.label) form.append('label', data.label)
    if (data?.candidate_label) form.append('candidate_label', data.candidate_label)
    if (data?.set_as_default != null) form.append('set_as_default', String(data.set_as_default))
    if (data?.costume_asset_id != null) form.append('costume_asset_id', String(data.costume_asset_id))
    return uploadForm(`/characters/${id}/outfits/${encodeURIComponent(outfitId)}/candidates`, form)
  },
  setOutfitDefault: (id: number, outfitId: string, candidateId: string) =>
    api.put(`/characters/${id}/outfits/${encodeURIComponent(outfitId)}/default`, { candidate_id: candidateId }),
  deleteOutfitCandidate: (id: number, outfitId: string, candidateId: string) =>
    api.del(`/characters/${id}/outfits/${encodeURIComponent(outfitId)}/candidates/${encodeURIComponent(candidateId)}`),
  transformPresets: () => api.get('/characters/transform-presets'),
  batchImages: (ids: number[], episodeId: number) => api.post('/characters/batch-generate-images', { character_ids: ids, episode_id: episodeId }),
  del: (id: number) => api.del(`/characters/${id}`),
}

export const sceneAPI = {
  create: (data: {
    drama_id: number
    episode_id?: number
    location: string
    time?: string
    prompt?: string
    description?: string
  }) => api.post('/scenes', data),
  update: (id: number, data: any) => api.put(`/scenes/${id}`, data),
  uploadImage: (id: number, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return uploadForm(`/scenes/${id}/upload-image`, form)
  },
  generateImage: (id: number, episodeId: number, prompt?: string) =>
    api.post(`/scenes/${id}/generate-image`, { episode_id: episodeId, ...(prompt ? { prompt } : {}) }),
  generateAngle: (id: number, data: { episode_id: number; angle_id: string; prompt?: string }) =>
    api.post(`/scenes/${id}/generate-angle`, data),
  generateAllAngles: (id: number, data: { episode_id: number; prompt?: string; skip_existing?: boolean; angle_ids?: string[] }) =>
    api.post(`/scenes/${id}/generate-all-angles`, data),
  generateAngleSheet: (id: number, data: { episode_id: number; prompt?: string }) =>
    api.post(`/scenes/${id}/generate-angle-sheet`, data),
  anglePresets: () => api.get<{ items: any[] }>('/scenes/angle-presets/list'),
  del: (id: number) => api.del(`/scenes/${id}`),
}

export const assetAPI = {
  categories: () => api.get('/assets/categories'),
  list: async (params?: { drama_id?: number; type?: string; q?: string }) => {
    const query = new URLSearchParams()
    if (params?.drama_id) query.set('drama_id', String(params.drama_id))
    if (params?.type) query.set('type', params.type)
    if (params?.q) query.set('q', params.q)
    const data = await api.get(`/assets${query.size ? `?${query.toString()}` : ''}`)
    if (Array.isArray(data)) return data
    return data?.items ?? []
  },
  listWithCounts: async (params?: { drama_id?: number; type?: string; q?: string }) => {
    const query = new URLSearchParams()
    if (params?.drama_id) query.set('drama_id', String(params.drama_id))
    if (params?.type) query.set('type', params.type)
    if (params?.q) query.set('q', params.q)
    const data = await api.get(`/assets${query.size ? `?${query.toString()}` : ''}`)
    if (Array.isArray(data)) {
      const counts: Record<string, number> = {}
      for (const item of data) {
        const key = String(item?.type || '')
        if (!key) continue
        counts[key] = (counts[key] || 0) + 1
      }
      return { items: data, counts }
    }
    return {
      items: data?.items ?? [],
      counts: data?.counts ?? {},
    }
  },
  showcase: async (params?: { type?: string; limit?: number; offset?: number }) => {
    const query = new URLSearchParams()
    if (params?.type) query.set('type', params.type)
    if (params?.limit != null && Number.isFinite(Number(params.limit))) query.set('limit', String(params.limit))
    if (params?.offset != null && Number.isFinite(Number(params.offset))) query.set('offset', String(params.offset))
    return api.get(`/assets/showcase${query.size ? `?${query.toString()}` : ''}`)
  },
  create: (data: any) => api.post('/assets', data),
  update: (id: number, data: any) => api.put(`/assets/${id}`, data),
  del: (id: number) => api.del(`/assets/${id}`),
  deleteImage: (id: number, url: string) => api.del(`/assets/${id}/images`, { url }),
  sync: (dramaId: number) => api.post('/assets/sync', { drama_id: dramaId }),
  upload: (form: FormData) => uploadForm('/assets/upload', form),
  uploadToAsset: (id: number, form: FormData) => uploadForm(`/assets/${id}/upload`, form),
  applyToCharacter: (assetId: number, characterId: number) =>
    api.post(`/assets/${assetId}/apply-character`, { character_id: characterId }),
  applyToScene: (assetId: number, sceneId: number) =>
    api.post(`/assets/${assetId}/apply-scene`, { scene_id: sceneId }),
}

export const imageAPI = {
  generate: (d: any) => api.post('/images', d),
  get: (id: number) => api.get(`/images/${id}`),
  capabilities: () => api.get('/images/studio/capabilities'),
  attachToEntity: (
    id: number,
    data: {
      entity_type: 'character' | 'scene' | 'prop'
      entity_id?: number
      drama_id?: number
      create_entity?: {
        name?: string
        location?: string
        time?: string
        role?: string
        description?: string
        appearance?: string
        prompt?: string
      }
      group_id?: string
      group_label?: string
      set_as_default?: boolean
    },
  ) => api.post(`/images/${id}/attach`, data),
  list: (params?: { drama_id?: number; storyboard_id?: number }) => {
    const query = new URLSearchParams()
    if (params?.drama_id) query.set('drama_id', String(params.drama_id))
    if (params?.storyboard_id) query.set('storyboard_id', String(params.storyboard_id))
    return api.get(`/images${query.size ? `?${query.toString()}` : ''}`)
  },
  ledger: (params?: {
    drama_id?: number
    episode_id?: number
    status?: string
    keyword?: string
    limit?: number
    offset?: number
    mine_only?: boolean
    studio_only?: boolean
    user_id?: number
  }) => {
    const query = new URLSearchParams()
    if (params?.drama_id) query.set('drama_id', String(params.drama_id))
    if (params?.episode_id) query.set('episode_id', String(params.episode_id))
    if (params?.status) query.set('status', params.status)
    if (params?.keyword) query.set('keyword', params.keyword)
    if (params?.limit) query.set('limit', String(params.limit))
    if (params?.offset) query.set('offset', String(params.offset))
    if (params?.mine_only === false) query.set('mine_only', '0')
    else if (params?.mine_only !== undefined) query.set('mine_only', '1')
    if (params?.studio_only) query.set('studio_only', '1')
    if (params?.user_id) query.set('user_id', String(params.user_id))
    return api.get(`/images/ledger${query.size ? `?${query.toString()}` : ''}`)
  },
  showcase: (params?: { limit?: number; offset?: number }) => {
    const query = new URLSearchParams()
    if (params?.limit != null && Number.isFinite(Number(params.limit))) query.set('limit', String(params.limit))
    if (params?.offset != null && Number.isFinite(Number(params.offset))) query.set('offset', String(params.offset))
    return api.get(`/images/showcase${query.size ? `?${query.toString()}` : ''}`)
  },
  /** 管理员生图记录（含即梦账号）；仅设置页使用 */
  adminRecords: (params?: {
    drama_id?: number
    status?: string
    keyword?: string
    limit?: number
    offset?: number
    studio_only?: boolean
    user_id?: number
    model?: string
  }) => {
    const query = new URLSearchParams()
    if (params?.drama_id) query.set('drama_id', String(params.drama_id))
    if (params?.status) query.set('status', params.status)
    if (params?.keyword) query.set('keyword', params.keyword)
    if (params?.limit) query.set('limit', String(params.limit))
    if (params?.offset) query.set('offset', String(params.offset))
    if (params?.studio_only === false) query.set('studio_only', '0')
    else if (params?.studio_only !== undefined) query.set('studio_only', '1')
    if (params?.user_id) query.set('user_id', String(params.user_id))
    if (params?.model) query.set('model', params.model)
    return api.get(`/images/admin/records${query.size ? `?${query.toString()}` : ''}`)
  },
  pin: (id: number) => api.post(`/images/${id}/pin`),
  unpin: (id: number) => api.del(`/images/${id}/pin`),
}
export const gridAPI = {
  prompt: (d: any) => api.post('/grid/prompt', d),
  generate: (d: any) => api.post('/grid/generate', d),
  status: (id: number) => api.get(`/grid/status/${id}`),
  split: (d: any) => api.post('/grid/split', d),
}
export const videoAPI = {
  generate: (d: any) => api.post('/videos', d),
  chengmengOptions: () => api.get('/videos/chengmeng-options'),
  grokOptions: () => api.get('/videos/grok-options'),
  jimengOptions: () => api.get('/videos/jimeng-options'),
  xyqOptions: () => api.get('/videos/xyq-options'),
  cozeOptions: () => api.get('/videos/coze-options'),
  funshionOptions: () => api.get('/videos/funshion-options'),
  xingyuemengOptions: () => api.get('/videos/xingyuemeng-options'),
  doubaoTrainingOptions: () => api.get('/videos/doubao-training-options'),
  officialOptions: () => api.get('/videos/official-options'),
  aistarslabOptions: () => api.get('/videos/aistarslab-options'),
  aigcccOptions: () => api.get('/videos/aigccc-options'),
  sparkHubOptions: () => api.get('/videos/channel-10-options'),
  specialOfferOptions: () => api.get('/videos/special-offer-options'),
  happyWanOptions: () => api.get('/videos/happywan-options'),
  specialOffer2Options: () => api.get('/videos/special-offer-2-options'),
  specialOfferPolicy: () => api.get('/videos/admin/special-offer-policy'),
  saveSpecialOfferPolicy: (policy: Record<string, unknown>) => api.put('/videos/admin/special-offer-policy', { policy }),
  blobdrawOptions: () => api.get('/videos/channel-11-options'),
  comfyH3Options: () => api.get('/videos/channel-12-options'),
  comfyH3Worker: () => api.get('/videos/channel-12-worker'),
  studioOptions: () => api.get('/videos/studio-options'),
  setStudioUpstream: (channelId: string) => api.put('/videos/studio-upstream', { channel_id: channelId }),
  get: (id: number) => api.get(`/videos/${id}`),
  refresh: (id: number) => api.post(`/videos/${id}/refresh`),
  cancel: (id: number) => api.post(`/videos/${id}/cancel`),
  /** 管理员软删除；删除后所有人不可见 */
  delete: (id: number) => api.del(`/videos/${id}`),
  bindEpisode: (id: number, d: { episode_id?: number; episode_number?: number; drama_id?: number }) =>
    api.post(`/videos/${id}/bind-episode`, d),
  list: (params?: { drama_id?: number; storyboard_id?: number }) => {
    const query = new URLSearchParams()
    if (params?.drama_id) query.set('drama_id', String(params.drama_id))
    if (params?.storyboard_id) query.set('storyboard_id', String(params.storyboard_id))
    return api.get(`/videos${query.size ? `?${query.toString()}` : ''}`)
  },
  ledger: (params?: {
    drama_id?: number
    episode_id?: number
    status?: string
    keyword?: string
    limit?: number
    offset?: number
    mine_only?: boolean
    user_id?: number
    provider?: string
    providers?: string
    models?: string
    style?: string
    style_not?: string
  }) => {
    const query = new URLSearchParams()
    if (params?.drama_id) query.set('drama_id', String(params.drama_id))
    if (params?.episode_id) query.set('episode_id', String(params.episode_id))
    if (params?.status) query.set('status', params.status)
    if (params?.keyword) query.set('keyword', params.keyword)
    if (params?.limit != null && Number.isFinite(Number(params.limit))) query.set('limit', String(params.limit))
    if (params?.offset != null && Number.isFinite(Number(params.offset))) query.set('offset', String(params.offset))
    if (params?.provider) query.set('provider', params.provider)
    if (params?.providers) query.set('providers', params.providers)
    if (params?.models) query.set('models', params.models)
    if (params?.style) query.set('style', params.style)
    if (params?.style_not) query.set('style_not', params.style_not)
    if (params?.user_id) query.set('user_id', String(params.user_id))
    if (params?.mine_only === false) query.set('mine_only', '0')
    else if (params?.mine_only !== undefined) query.set('mine_only', '1')
    return api.get(`/videos/ledger${query.size ? `?${query.toString()}` : ''}`)
  },
  showcase: (params?: { limit?: number; offset?: number }) => {
    const query = new URLSearchParams()
    if (params?.limit != null && Number.isFinite(Number(params.limit))) query.set('limit', String(params.limit))
    if (params?.offset != null && Number.isFinite(Number(params.offset))) query.set('offset', String(params.offset))
    return api.get(`/videos/showcase${query.size ? `?${query.toString()}` : ''}`)
  },
}

export const repaintAPI = {
  list: () => api.get('/repaint'),
  get: (id: number) => api.get(`/repaint/${id}`),
  create: (file: File, title?: string) => {
    const form = new FormData()
    form.append('file', file)
    if (title?.trim()) form.append('title', title.trim())
    return uploadForm('/repaint', form)
  },
  createFromUrl: (url: string, title?: string) =>
    api.post('/repaint', { url, title: title || undefined }),
  createFromPath: (video_path: string, title?: string) =>
    api.post('/repaint', { video_path, title: title || undefined }),
  patch: (id: number, data: { title?: string }) => api.patch(`/repaint/${id}`, data),
  patchAnalysis: (id: number, data: Record<string, unknown>) => api.patch(`/repaint/${id}/analysis`, data),
  analyze: (id: number, opts?: { skip_asr?: boolean }) => api.post(`/repaint/${id}/analyze`, opts || {}),
  confirm: (id: number, stage: string) => api.post(`/repaint/${id}/confirm`, { stage }),
  assetReadiness: (id: number) => api.get(`/repaint/${id}/asset-readiness`),
  listSegments: (id: number) => api.get(`/repaint/${id}/segments`),
  buildSegments: (id: number) => api.post(`/repaint/${id}/segments/build`),
  patchSegment: (id: number, segmentId: number, data: { video_prompt?: string }) =>
    api.patch(`/repaint/${id}/segments/${segmentId}`, data),
  generateSegment: (id: number, segmentId: number) =>
    api.post(`/repaint/${id}/segments/${segmentId}/generate`),
  merge: (id: number) => api.post(`/repaint/${id}/merge`),
}

export const ttsAPI = {
  list: (params: { limit?: number } = {}) => {
    const q = new URLSearchParams()
    if (params.limit) q.set('limit', String(params.limit))
    const qs = q.toString()
    return api.get(`/tts${qs ? `?${qs}` : ''}`)
  },
  get: (id: number) => api.get(`/tts/${id}`),
  status: (opts?: { force?: boolean }) => {
    const q = opts?.force ? '?force=1' : ''
    return api.get<{
      state: 'online' | 'offline' | 'unconfigured'
      online: boolean
      configured: boolean
      reachable: boolean
      label: string
      detail: string
      checked_at: string
      http_status?: number | null
    }>(`/tts/status${q}`)
  },
  voices: () => api.get('/tts/voices'),
  generate: (data: Record<string, unknown>) => api.post('/tts', data),
  getConfig: () => api.get('/tts/config'),
  saveConfig: (data: Record<string, unknown>) => api.put('/tts/config', data),
  testConfig: (data: { base_url: string }) => api.post('/tts/config/test', data),
}

/** RunningHub IndexTTS2 云端配音 */
export const ttsRunninghubAPI = {
  list: (params: { limit?: number } = {}) => {
    const q = new URLSearchParams()
    if (params.limit) q.set('limit', String(params.limit))
    const qs = q.toString()
    return api.get(`/tts/runninghub${qs ? `?${qs}` : ''}`)
  },
  get: (id: number) => api.get(`/tts/runninghub/${id}`),
  meta: () => api.get('/tts/runninghub/meta'),
  status: () => api.get<{
    state: 'ready' | 'needs_bindings' | 'unconfigured'
    configured: boolean
    ready: boolean
    label: string
    detail: string
  }>('/tts/runninghub/status'),
  generate: (data: Record<string, unknown>) => api.post('/tts/runninghub', data),
  getConfig: () => api.get('/tts/runninghub/config'),
  saveConfig: (data: Record<string, unknown>) => api.put('/tts/runninghub/config', data),
  testConfig: (data: Record<string, unknown>) => api.post('/tts/runninghub/config/test', data),
  syncConfig: (data: Record<string, unknown> = {}) => api.post('/tts/runninghub/config/sync', data),
}

/** RunningHub IndexTTS2 参考音色（AI App apiType=4） */
export const ttsRunninghubRefAPI = {
  list: (params: { limit?: number } = {}) => {
    const q = new URLSearchParams()
    if (params.limit) q.set('limit', String(params.limit))
    const qs = q.toString()
    return api.get(`/tts/runninghub-ref${qs ? `?${qs}` : ''}`)
  },
  get: (id: number) => api.get(`/tts/runninghub-ref/${id}`),
  meta: () => api.get('/tts/runninghub-ref/meta'),
  status: () => api.get<{
    state: 'ready' | 'needs_bindings' | 'unconfigured'
    configured: boolean
    ready: boolean
    label: string
    detail: string
    docs_url?: string
  }>('/tts/runninghub-ref/status'),
  generate: (data: Record<string, unknown>) => api.post('/tts/runninghub-ref', data),
  syncConfig: (data: Record<string, unknown> = {}) => api.post('/tts/runninghub-ref/config/sync', data),
}

/** APIMart Suno 配乐（工具箱） */
export const musicApimartSunoAPI = {
  list: (params: { limit?: number } = {}) => {
    const q = new URLSearchParams()
    if (params.limit) q.set('limit', String(params.limit))
    const qs = q.toString()
    return api.get(`/music/apimart-suno${qs ? `?${qs}` : ''}`)
  },
  get: (id: number) => api.get(`/music/apimart-suno/${id}`),
  certificate: (id: number) => api.get(`/music/apimart-suno/${id}/certificate`),
  meta: () => api.get('/music/apimart-suno/meta'),
  status: () => api.get<{
    state: 'ready' | 'unconfigured'
    configured: boolean
    ready: boolean
    label: string
    detail: string
  }>('/music/apimart-suno/status'),
  generate: (data: Record<string, unknown>) => api.post('/music/apimart-suno', data),
  delete: (id: number) => api.del(`/music/apimart-suno/${id}`),
  setVisibility: (id: number, visibility: 'private' | 'team' | 'public') =>
    api.patch(`/music/apimart-suno/${id}/visibility`, { visibility }),
}

/** MiniMax 官方配乐 */
export const musicSunoAPI = {
  list: (params: { limit?: number } = {}) => {
    const q = new URLSearchParams()
    if (params.limit) q.set('limit', String(params.limit))
    const qs = q.toString()
    return api.get(`/music/suno${qs ? `?${qs}` : ''}`)
  },
  get: (id: number) => api.get(`/music/suno/${id}`),
  certificate: (id: number) => api.get(`/music/suno/${id}/certificate`),
  meta: () => api.get('/music/suno/meta'),
  status: () => api.get<{
    state: 'ready' | 'unconfigured'
    configured: boolean
    ready: boolean
    label: string
    detail: string
  }>('/music/suno/status'),
  generate: (data: Record<string, unknown>) => api.post('/music/suno', data),
  delete: (id: number) => api.del(`/music/suno/${id}`),
  setVisibility: (id: number, visibility: 'private' | 'team' | 'public') =>
    api.patch(`/music/suno/${id}/visibility`, { visibility }),
  adminSummary: () => api.get('/music/suno/admin/summary'),
  adminRecords: (params?: {
    status?: string
    q?: string
    keyword?: string
    limit?: number
    offset?: number
  }) => {
    const q = new URLSearchParams()
    if (params?.status) q.set('status', params.status)
    if (params?.q) q.set('q', params.q)
    if (params?.keyword) q.set('keyword', params.keyword)
    if (params?.limit != null) q.set('limit', String(params.limit))
    if (params?.offset != null) q.set('offset', String(params.offset))
    const qs = q.toString()
    return api.get(`/music/suno/admin/records${qs ? `?${qs}` : ''}`)
  },
}

export const subtitleRemoverAPI = {
  list: () => api.get('/subtitle-remover'),
  get: (id: number) => api.get(`/subtitle-remover/${id}`),
  downloadUrl: (id: number) => `/api/v1/subtitle-remover/${id}/download`,
  create: (form: FormData, opts?: { onProgress?: (percent: number) => void }) =>
    uploadForm('/subtitle-remover', form, opts),
  getConfig: () => api.get('/subtitle-remover/config'),
  saveConfig: (data: Record<string, unknown>) => api.put('/subtitle-remover/config', data),
  testConfig: (data: { base_url: string; api_key?: string }) => api.post('/subtitle-remover/config/test', data),
}

/** 视频超分 */
export const videoUpscaleAPI = {
  meta: () => api.get('/video-upscale/meta'),
  balance: (params?: { engine?: string }) => {
    const q = new URLSearchParams()
    if (params?.engine) q.set('engine', params.engine)
    const qs = q.toString()
    return api.get(`/video-upscale/balance${qs ? `?${qs}` : ''}`)
  },
  list: (params?: { status?: string; range?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams()
    if (params?.status) q.set('status', params.status)
    if (params?.range) q.set('range', params.range)
    if (params?.limit != null) q.set('limit', String(params.limit))
    if (params?.offset != null) q.set('offset', String(params.offset))
    const qs = q.toString()
    return api.get(`/video-upscale${qs ? `?${qs}` : ''}`)
  },
  get: (id: number) => api.get(`/video-upscale/${id}`),
  forGenerations: (
    ids: number[],
    kind: 'upscale' | 'subtitle_erase' = 'upscale',
    engine?: 'ltx' | 'volc_pro' | 'seedvr2' | 'volc_enhance',
  ) => {
    const q = new URLSearchParams()
    q.set('ids', ids.filter(n => Number.isFinite(n) && n > 0).join(','))
    if (kind && kind !== 'upscale') q.set('kind', kind)
    if (engine) q.set('engine', engine)
    return api.get(`/video-upscale/for-generations?${q.toString()}`)
  },
  fromGeneration: (
    videoGenerationId: number,
    opts?: {
      engine?: 'seedvr2' | 'volc_enhance'
      resolution?: string
      /** 基于已完成的去字幕任务成品继续高清 */
      sourceJobId?: number
    },
  ) =>
    api.post('/video-upscale/from-generation', {
      video_generation_id: videoGenerationId,
      engine: opts?.engine || 'seedvr2',
      resolution: opts?.resolution,
      ...(opts?.sourceJobId ? { source_job_id: opts.sourceJobId } : {}),
    }),
  subtitleEraseFromGeneration: (videoGenerationId: number, engine: 'ltx' | 'volc_pro' = 'ltx') =>
    api.post('/video-upscale/subtitle-erase-from-generation', {
      video_generation_id: videoGenerationId,
      engine,
    }),
  downloadUrl: (id: number) => `/api/v1/video-upscale/${id}/download`,
  create: (form: FormData, opts?: { onProgress?: (percent: number) => void }) =>
    uploadForm('/video-upscale', form, opts),
}

/** 一键复刻视频（链接/上传 → 换人 → 当前页生成） */
export const viralRemakeAPI = {
  meta: () => api.get('/viral-remake/meta'),
  coursePacks: () => api.get('/viral-remake/course-packs'),
  coursePack: (id: string) => api.get(`/viral-remake/course-packs/${encodeURIComponent(id)}`),
  feed: (params?: { scope?: 'all' | 'mine'; limit?: number; offset?: number }) => {
    const q = new URLSearchParams()
    if (params?.scope) q.set('scope', params.scope)
    if (params?.limit != null) q.set('limit', String(params.limit))
    if (params?.offset != null) q.set('offset', String(params.offset))
    const qs = q.toString()
    return api.get(`/viral-remake/feed${qs ? `?${qs}` : ''}`)
  },
  prepare: (body: { url?: string; video_path?: string; media_url?: string; title?: string } | string) =>
    api.post('/viral-remake/prepare', typeof body === 'string' ? { url: body } : body),
  generate: (body: {
    video_path: string
    image_paths: string[]
    image_labels?: string[]
    user_note?: string
    duration_sec?: number
    model?: string
    resolution?: string
    /** 原片超过 15s 时，是否同意只出前 15s */
    allow_trim?: boolean
  }) => api.post('/viral-remake/generate', body),
}

/** RunningHub 去字幕/去水印 */
export const subtitleEraseAPI = {
  meta: () => api.get('/subtitle-erase/meta'),
  balance: () => api.get('/subtitle-erase/balance'),
  list: (params?: { status?: string; range?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams()
    if (params?.status) q.set('status', params.status)
    if (params?.range) q.set('range', params.range)
    if (params?.limit != null) q.set('limit', String(params.limit))
    if (params?.offset != null) q.set('offset', String(params.offset))
    const qs = q.toString()
    return api.get(`/subtitle-erase${qs ? `?${qs}` : ''}`)
  },
  get: (id: number) => api.get(`/subtitle-erase/${id}`),
  downloadUrl: (id: number) => `/api/v1/subtitle-erase/${id}/download`,
  create: (form: FormData, opts?: { onProgress?: (percent: number) => void }) =>
    uploadForm('/subtitle-erase', form, opts),
}

export const canvasAPI = {
  list: () => api.get<{ items: any[] }>('/canvas/boards'),
  dramasWithoutBoard: () => api.get<{ items: any[] }>('/canvas/dramas-without-board'),
  /** 导出某一集为无限画布 graph（角色/场景/分镜文案与成片） */
  infiniteImportEpisode: (episodeId: number) =>
    api.get<{
      name: string
      drama_id: number
      episode_id: number
      episode_number: number
      stats: Record<string, number>
      graph: { nodes: any[]; edges: any[]; viewport?: any; meta?: any }
    }>(`/canvas/infinite-import/episode/${episodeId}`),
  create: (data: { drama_id: number; title?: string }) => api.post('/canvas/boards', data),
  get: (id: number) => api.get(`/canvas/boards/${id}`),
  byDrama: (dramaId: number) => api.get(`/canvas/boards/by-drama/${dramaId}`),
  patch: (id: number, data: Record<string, unknown>) => api.patch(`/canvas/boards/${id}`, data),
  del: (id: number) => api.del(`/canvas/boards/${id}`),
  pool: (id: number, episodeId?: number | null) => {
    const q = episodeId != null ? `?episode_id=${episodeId}` : ''
    return api.get(`/canvas/boards/${id}/pool${q}`)
  },
  studio: (id: number) => api.get(`/canvas/boards/${id}/studio`),
  saveLayout: (id: number, data: Record<string, unknown>) => api.put(`/canvas/boards/${id}/layout`, data),
  importNodes: (id: number, refs: Array<{ ref_type: string; ref_id: number; x?: number; y?: number }>) =>
    api.post(`/canvas/boards/${id}/nodes/import`, { refs }),
  sync: (id: number, opts?: { revive_removed?: boolean }) =>
    api.post(`/canvas/boards/${id}/sync`, opts || {}),
  addNote: (id: number, data?: { text?: string; x?: number; y?: number }) =>
    api.post(`/canvas/boards/${id}/nodes/note`, data || {}),
  removeNode: (id: number, nodeKey: string) => api.del(`/canvas/boards/${id}/nodes/${encodeURIComponent(nodeKey)}`),
}

export const directorDeskAPI = {
  getScene: (instanceId: string) =>
    api.get<{ scene: any | null }>(`/director-desk/scenes?instance_id=${encodeURIComponent(instanceId)}`),
  saveScene: (instanceId: string, data: {
    state: unknown
    drama_id?: number | null
    episode_id?: number | null
    storyboard_id?: number | null
  }) => api.put(`/director-desk/scenes/${encodeURIComponent(instanceId)}`, data),
  deleteScene: (instanceId: string) =>
    api.del(`/director-desk/scenes/${encodeURIComponent(instanceId)}`),
}

export const narrationAPI = {
  list: () => api.get('/narration'),
  get: (id: number) => api.get(`/narration/${id}`),
  create: (opts: { title?: string; novel_text?: string; file?: File }) => {
    if (opts.file) {
      const form = new FormData()
      form.append('file', opts.file)
      if (opts.title?.trim()) form.append('title', opts.title.trim())
      return uploadForm('/narration', form)
    }
    return api.post('/narration', {
      title: opts.title,
      novel_text: opts.novel_text,
    })
  },
  patch: (id: number, data: Record<string, unknown>) => api.patch(`/narration/${id}`, data),
  segment: (id: number) => api.post(`/narration/${id}/segment`),
  extract: (id: number) => api.post(`/narration/${id}/extract`),
  patchAnalysis: (id: number, analysis: Record<string, unknown>) =>
    api.patch(`/narration/${id}/analysis`, { analysis }),
  tts: (id: number) => api.post(`/narration/${id}/tts`),
  autoVoices: (id: number, data: { force?: boolean } = {}) =>
    api.post(`/narration/${id}/auto-voices`, data),
  previewVoice: (id: number, data: { voice_id: string; text?: string }) =>
    api.post(`/narration/${id}/preview-voice`, data),
  resplitSegments: (id: number) => api.post(`/narration/${id}/resplit-segments`),
  replaceNovel: (id: number, novel_text: string) =>
    api.post(`/narration/${id}/replace-novel`, { novel_text }),
  listVoices: () => api.get('/narration/voices'),
  grokChannels: () => api.get('/narration/grok-channels'),
  assetReadiness: (id: number) => api.get(`/narration/${id}/asset-readiness`),
  generateAllAssets: (id: number) => api.post(`/narration/${id}/assets/generate-all`),
  generateAsset: (id: number, type: 'characters' | 'scenes' | 'props', entityId: string) =>
    api.post(`/narration/${id}/assets/${type}/${entityId}/generate`),
  patchSegment: (id: number, segmentId: number, data: { text?: string; video_prompt?: string }) =>
    api.patch(`/narration/${id}/segments/${segmentId}`, data),
  generateSegment: (id: number, segmentId: number) =>
    api.post(`/narration/${id}/segments/${segmentId}/generate`),
  generateAll: (id: number) => api.post(`/narration/${id}/generate-all`),
  exportJianying: (id: number) => api.post(`/narration/${id}/export-jianying`),
  delete: (id: number) => api.del(`/narration/${id}`),
}

export const jimengSessionAPI = {
  list: () => api.get('/jimeng/sessions'),
  get: () => api.get('/jimeng/session'),
  save: (d: { id?: string; cookie?: string | null; session_id?: string; label?: string; set_active?: boolean }) => api.put('/jimeng/session', d),
  setActive: (id: string) => api.put(`/jimeng/session/${id}/active`),
  setDisabled: (id: string, disabled: boolean) => api.put(`/jimeng/session/${id}/disabled`, { disabled }),
  setForce: (id: string) => api.put(`/jimeng/session/${id}/force`),
  clearForce: () => api.del('/jimeng/force-session'),
  remove: (id: string) => api.del(`/jimeng/session/${id}`),
  clear: () => api.del('/jimeng/session'),
  validate: (id?: string) => api.post(id ? `/jimeng/session/${id}/validate` : '/jimeng/session/validate'),
  checkIn: (id: string) => api.post(`/jimeng/session/${id}/check-in`),
  checkInAll: () => api.post('/jimeng/sessions/check-in'),
  accessSettings: () => api.get<{
    enabled: boolean
    default_success_rate: number
    teams: { team_id: number; team_name: string; success_rate: number }[]
    available_teams: { id: number; name: string }[]
  }>('/jimeng/access-settings'),
  saveAccessSettings: (d: {
    enabled?: boolean
    default_success_rate?: number
    teams?: { team_id: number; success_rate: number }[]
  }) => api.put('/jimeng/access-settings', d),
  userAssignments: () => api.get<{
    items: {
      user_id: number
      username: string
      display_name: string | null
      role: string
      is_active: boolean
      session_id: string | null
      session_label: string | null
      updated_at: string | null
    }[]
  }>('/jimeng/user-assignments'),
  saveUserAssignments: (items: { user_id: number; session_id?: string | null }[]) =>
    api.put('/jimeng/user-assignments', { items }),
  setUserAssignment: (userId: number, sessionId: string | null) =>
    api.put(`/jimeng/user-assignments/${userId}`, { session_id: sessionId }),
  clearUserAssignment: (userId: number) => api.del(`/jimeng/user-assignments/${userId}`),
  dramaAssignments: (opts?: { keyword?: string; assignedOnly?: boolean }) => {
    const params = new URLSearchParams()
    if (opts?.keyword) params.set('keyword', opts.keyword)
    if (opts?.assignedOnly) params.set('assigned_only', '1')
    const q = params.toString()
    return api.get<{
      items: {
        drama_id: number
        title: string
        status: string
        session_id: string | null
        session_label: string | null
        updated_at: string | null
      }[]
      total: number
      assigned_count: number
    }>(`/jimeng/drama-assignments${q ? `?${q}` : ''}`)
  },
  saveDramaAssignments: (items: { drama_id: number; session_id?: string | null }[]) =>
    api.put('/jimeng/drama-assignments', { items }),
  setDramaAssignment: (dramaId: number, sessionId: string | null) =>
    api.put(`/jimeng/drama-assignments/${dramaId}`, { session_id: sessionId }),
  clearDramaAssignment: (dramaId: number) => api.del(`/jimeng/drama-assignments/${dramaId}`),
}
export const xyqSessionAPI = {
  list: () => api.get('/xyq/sessions'),
  get: () => api.get('/xyq/session'),
  save: (d: {
    id?: string
    access_key?: string
    api_key?: string
    cookie?: string | null
    label?: string
    set_active?: boolean
  }) => api.put('/xyq/session', d),
  setActive: (id: string) => api.put(`/xyq/session/${id}/active`),
  remove: (id: string) => api.del(`/xyq/session/${id}`),
  clear: () => api.del('/xyq/session'),
  validate: (id?: string) => api.post(id ? `/xyq/session/${id}/validate` : '/xyq/session/validate'),
  checkIn: (id: string) => api.post(`/xyq/session/${id}/check-in`),
  checkInAll: () => api.post('/xyq/sessions/check-in'),
}
export const cozeSessionAPI = {
  list: () => api.get('/coze/sessions'),
  get: () => api.get('/coze/session'),
  save: (d: {
    id?: string
    cookie?: string | null
    api_key?: string
    pat?: string
    base_url?: string | null
    label?: string
    set_active?: boolean
  }) => api.put('/coze/session', d),
  setActive: (id: string) => api.put(`/coze/session/${id}/active`),
  remove: (id: string) => api.del(`/coze/session/${id}`),
  clear: () => api.del('/coze/session'),
  validate: (id?: string) => api.post(id ? `/coze/session/${id}/validate` : '/coze/session/validate'),
}
export const funshionSessionAPI = {
  list: () => api.get('/funshion/sessions'),
  get: () => api.get('/funshion/session'),
  pricing: () => api.get('/funshion/pricing'),
  savePricing: (rates: Record<string, Record<string, number>>) => api.put('/funshion/pricing', { rates }),
  save: (d: {
    id?: string
    token?: string
    authorization?: string
    base_url?: string | null
    project_id?: string | null
    app_id?: string | null
    label?: string
    set_active?: boolean
  }) => api.put('/funshion/session', d),
  setActive: (id: string) => api.put(`/funshion/session/${id}/active`),
  remove: (id: string) => api.del(`/funshion/session/${id}`),
  clear: () => api.del('/funshion/session'),
  validate: (id?: string) => api.post(id ? `/funshion/session/${id}/validate` : '/funshion/session/validate'),
}

export const scriptMasterAPI = {
  session: () => api.get('/script-master/session'),
  saveSession: (d: { token_json?: string; token?: string }) => api.put('/script-master/session', d),
  validateSession: () => api.post('/script-master/session/validate'),
  clearSession: () => api.del('/script-master/session'),
  account: () => api.get('/script-master/account'),
  projects: (opts: { cache?: boolean } = {}) => api.get(`/script-master/projects${opts.cache ? '?cache=1' : ''}`),
  syncProjects: () => api.post('/script-master/projects/sync'),
  cacheAllProjects: () => api.post('/script-master/projects/cache-all'),
  cacheStats: () => api.get('/script-master/cache/stats'),
  project: (id: string) => api.get(`/script-master/projects/${id}`),
  projectScript: (id: string, opts: { live?: boolean } = {}) =>
    api.get(`/script-master/projects/${id}/script${opts.live ? '?live=1' : ''}`),
  resetWorkingScript: (id: string) => api.post(`/script-master/projects/${id}/script/reset-working`),
  updateProject: (id: string, d: { title?: string; description?: string; access_mode?: string }) =>
    api.put(`/script-master/projects/${id}`, d),
  deleteProject: (id: string) => api.del(`/script-master/projects/${id}`),
  chatSessions: (id: string) => api.get(`/script-master/projects/${id}/chat/sessions`),
  newChatSession: (id: string) => api.post(`/script-master/projects/${id}/chat/sessions`),
  setCurrentChatSession: (id: string, sessionId: string) =>
    api.put(`/script-master/projects/${id}/chat/sessions/current`, { session_id: sessionId }),
  chatMessages: (id: string, opts: { session_id?: string; limit?: number; before?: string } = {}) => {
    const qs = new URLSearchParams()
    if (opts.session_id) qs.set('session_id', opts.session_id)
    if (opts.limit) qs.set('limit', String(opts.limit))
    if (opts.before) qs.set('before', opts.before)
    const q = qs.toString()
    return api.get(`/script-master/projects/${id}/chat/messages${q ? `?${q}` : ''}`)
  },
  exportProject: async (id: string, body: {
    target?: 'script' | 'outline'
    style?: 'asian' | 'hollywood'
    format?: 'txt' | 'docx' | 'fdx'
    episode_ids?: string[]
    include_scene_numbers?: boolean
  } = {}) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    const token = getAuthToken()
    if (token) headers.Authorization = `Bearer ${token}`
    const teamId = getActiveTeamId()
    if (teamId) headers['X-Team-Id'] = String(teamId)

    const resp = await fetch(`${BASE}/script-master/projects/${id}/export`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })
    if (!resp.ok) {
      if (resp.status === 401) {
        clearAuthSession()
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
          window.location.href = '/login'
        }
      }
      const text = await resp.text()
      try {
        const json = JSON.parse(text)
        throw new Error(json.message || `${resp.status}`)
      } catch (err) {
        if (err instanceof Error && err.message && !err.message.startsWith('{')) throw err
        throw new Error(text || `HTTP ${resp.status}`)
      }
    }
    const blob = await resp.blob()
    const cd = resp.headers.get('Content-Disposition') || ''
    let filename = 'screenplay.txt'
    const star = cd.match(/filename\*=UTF-8''([^;]+)/i)
    const plain = cd.match(/filename="([^"]+)"/i)
    if (star?.[1]) {
      try { filename = decodeURIComponent(star[1]) } catch { filename = star[1] }
    } else if (plain?.[1]) {
      filename = plain[1]
    }
    return { blob, filename, mime: resp.headers.get('Content-Type') || blob.type }
  },
  chatStream: async (
    id: string,
    body: { message: string; session_id?: string; episode_id?: string },
    handlers: {
      onDelta?: (text: string) => void
      onTool?: (name: string, phase?: string) => void
      onScript?: (payload: any) => void
      onStatus?: (message: string) => void
      onDone?: (data: any) => void
      onError?: (message: string) => void
    },
    signal?: AbortSignal,
  ) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    const token = getAuthToken()
    if (token) headers.Authorization = `Bearer ${token}`
    const teamId = getActiveTeamId()
    if (teamId) headers['X-Team-Id'] = String(teamId)

    const resp = await fetch(`${BASE}/script-master/projects/${id}/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    })

    if (!resp.ok) {
      if (resp.status === 401) {
        clearAuthSession()
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
          window.location.href = '/login'
        }
      }
      const text = await resp.text()
      try {
        const json = JSON.parse(text)
        throw new Error(json.message || `${resp.status}`)
      } catch {
        throw new Error(text || `HTTP ${resp.status}`)
      }
    }
    if (!resp.body) throw new Error('流式响应不可用')

    const reader = resp.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let sep = buffer.indexOf('\n\n')
      while (sep >= 0) {
        const block = buffer.slice(0, sep)
        buffer = buffer.slice(sep + 2)
        const parsed = parseSseBlock(block)
        if (parsed) {
          if (parsed.event === 'delta') handlers.onDelta?.(parsed.data.text || '')
          else if (parsed.event === 'tool') handlers.onTool?.(parsed.data.name || '', parsed.data.phase)
          else if (parsed.event === 'script') handlers.onScript?.(parsed.data)
          else if (parsed.event === 'status') handlers.onStatus?.(parsed.data.message || '')
          else if (parsed.event === 'done') handlers.onDone?.(parsed.data)
          else if (parsed.event === 'error') handlers.onError?.(parsed.data.message || 'stream error')
        }
        sep = buffer.indexOf('\n\n')
      }
    }
  },
}

export const xingyuemengSessionAPI = {
  list: () => api.get('/xingyuemeng/sessions'),
  get: () => api.get('/xingyuemeng/session'),
  save: (d: {
    id?: string
    token?: string
    label?: string
    team_id?: string | null
    project_id?: string | null
    episode_id?: string | null
    set_active?: boolean
  }) => api.put('/xingyuemeng/session', d),
  setActive: (id: string) => api.put(`/xingyuemeng/session/${id}/active`),
  remove: (id: string) => api.del(`/xingyuemeng/session/${id}`),
  clear: () => api.del('/xingyuemeng/session'),
  validate: (id?: string) => api.post(id ? `/xingyuemeng/session/${id}/validate` : '/xingyuemeng/session/validate'),
}
export const doubaoTrainingSessionAPI = {
  list: () => api.get('/doubao-training/sessions'),
  save: (d: { id?: string; cookie?: string; session_id?: string; label?: string; set_active?: boolean }) => api.put('/doubao-training/session', d),
  setActive: (id: string) => api.put(`/doubao-training/session/${id}/active`),
  remove: (id: string) => api.del(`/doubao-training/session/${id}`),
  clear: () => api.del('/doubao-training/session'),
  validate: (id?: string) => api.post(id ? `/doubao-training/session/${id}/validate` : '/doubao-training/session/validate'),
}
export const composeAPI = {
  shot: (id: number) => api.post(`/compose/storyboards/${id}/compose`),
  all: (epId: number) => api.post(`/compose/episodes/${epId}/compose-all`),
  status: (epId: number) => api.get(`/compose/episodes/${epId}/compose-status`),
}
export const mergeAPI = {
  merge: (epId: number) => api.post(`/merge/episodes/${epId}/merge`),
  status: (epId: number) => api.get(`/merge/episodes/${epId}/merge`),
}
export const aiConfigAPI = {
  list: (t?: string) => api.get(`/ai-configs${t ? `?service_type=${t}` : ''}`),
  create: (d: any) => api.post('/ai-configs', d),
  update: (id: number, d: any) => api.put(`/ai-configs/${id}`, d),
  del: (id: number) => api.del(`/ai-configs/${id}`),
  test: (d: any) => api.post('/ai-configs/test', d),
  aistarslabConfig: (params: { api_key: string; base_url?: string }) => {
    const query = new URLSearchParams({ api_key: params.api_key })
    if (params.base_url) query.set('base_url', params.base_url)
    return api.get(`/ai-configs/aistarslab-config?${query.toString()}`)
  },
  chengmengConfig: (params: { api_key: string; base_url?: string }) => {
    const query = new URLSearchParams({ api_key: params.api_key })
    if (params.base_url) query.set('base_url', params.base_url)
    return api.get(`/ai-configs/chengmeng-config?${query.toString()}`)
  },
  chengmengBalance: (params?: { page_size?: number; light?: boolean }) => {
    const query = new URLSearchParams()
    if (params?.page_size) query.set('page_size', String(params.page_size))
    if (params?.light) query.set('light', '1')
    const qs = query.toString()
    return api.get(`/ai-configs/chengmeng-balance${qs ? `?${qs}` : ''}`)
  },
  aistarslabBalance: (params?: { limit?: number; light?: boolean }) => {
    const query = new URLSearchParams()
    if (params?.limit) query.set('limit', String(params.limit))
    if (params?.light) query.set('light', '1')
    const qs = query.toString()
    return api.get(`/ai-configs/aistarslab-balance${qs ? `?${qs}` : ''}`)
  },
  aigcccBalance: (params?: { limit?: number }) => {
    const query = new URLSearchParams()
    if (params?.limit) query.set('limit', String(params.limit))
    const qs = query.toString()
    return api.get(`/ai-configs/aigccc-balance${qs ? `?${qs}` : ''}`)
  },
  officialBalance: (params?: { limit?: number; page?: number; page_size?: number; page_num?: number; light?: boolean; probe?: boolean }) => {
    const query = new URLSearchParams()
    const limit = params?.limit ?? params?.page_size
    const page = params?.page ?? params?.page_num
    if (limit) query.set('limit', String(limit))
    if (page) query.set('page', String(page))
    if (params?.light) query.set('light', '1')
    if (params?.probe) query.set('probe', '1')
    const qs = query.toString()
    return api.get(`/ai-configs/official-balance${qs ? `?${qs}` : ''}`)
  },
  officialPnl: (params?: {
    days?: number
    limit?: number
    offset?: number
    sort?: string
    backfill?: number
  }) => {
    const query = new URLSearchParams()
    if (params?.days) query.set('days', String(params.days))
    if (params?.limit) query.set('limit', String(params.limit))
    if (params?.offset) query.set('offset', String(params.offset))
    if (params?.sort) query.set('sort', params.sort)
    if (params?.backfill) query.set('backfill', String(params.backfill))
    const qs = query.toString()
    return api.get(`/ai-configs/official-pnl${qs ? `?${qs}` : ''}`)
  },
  officialBillSyncStatus: () => api.get('/ai-configs/official-bill-sync'),
  officialBillSyncRun: (d?: { batch_size?: number; reset_cursor?: boolean }) =>
    api.post('/ai-configs/official-bill-sync/run', d || {}),
  officialKeyCreate: (d: {
    name?: string
    billing_label?: string
    api_key: string
    access_key?: string
    secret_key?: string
    activate?: boolean
  }) => api.post('/ai-configs/official-keys', d),
  officialKeyUpdate: (id: number, d: {
    name?: string
    billing_label?: string | null
    api_key?: string
    access_key?: string
    secret_key?: string
    clear_secret?: boolean
  }) => api.put(`/ai-configs/official-keys/${id}`, d),
  officialKeyActivate: (id: number) => api.put(`/ai-configs/official-keys/${id}/active`),
  officialKeyDelete: (id: number) => api.del(`/ai-configs/official-keys/${id}`),
  officialKeySyncEnv: () => api.post('/ai-configs/official-keys/sync-env', {}),
  sparkHubBalance: (params?: { limit?: number; page?: number; page_size?: number; page_num?: number; probe?: boolean }) => {
    const query = new URLSearchParams()
    const limit = params?.limit ?? params?.page_size
    const page = params?.page ?? params?.page_num
    if (limit) query.set('limit', String(limit))
    if (page) query.set('page', String(page))
    if (params?.probe) query.set('probe', '1')
    const qs = query.toString()
    return api.get(`/ai-configs/spark-hub-balance${qs ? `?${qs}` : ''}`)
  },
  sparkHubPnl: (params?: {
    days?: number
    limit?: number
    offset?: number
    sort?: string
  }) => {
    const query = new URLSearchParams()
    if (params?.days) query.set('days', String(params.days))
    if (params?.limit) query.set('limit', String(params.limit))
    if (params?.offset) query.set('offset', String(params.offset))
    if (params?.sort) query.set('sort', params.sort)
    const qs = query.toString()
    return api.get(`/ai-configs/spark-hub-pnl${qs ? `?${qs}` : ''}`)
  },
  sparkHubKeyCreate: (d: {
    name?: string
    api_key: string
    base_url?: string
    activate?: boolean
  }) => api.post('/ai-configs/spark-hub-keys', d),
  sparkHubKeyUpdate: (id: number, d: {
    name?: string
    api_key?: string
    base_url?: string
  }) => api.put(`/ai-configs/spark-hub-keys/${id}`, d),
  sparkHubKeyActivate: (id: number) => api.put(`/ai-configs/spark-hub-keys/${id}/active`),
  sparkHubKeyDelete: (id: number) => api.del(`/ai-configs/spark-hub-keys/${id}`),
  sparkHubKeySyncEnv: () => api.post('/ai-configs/spark-hub-keys/sync-env', {}),
  blobdrawBalance: (params?: { limit?: number; page?: number; page_size?: number; page_num?: number; probe?: boolean }) => {
    const query = new URLSearchParams()
    const limit = params?.limit ?? params?.page_size
    const page = params?.page ?? params?.page_num
    if (limit) query.set('limit', String(limit))
    if (page) query.set('page', String(page))
    if (params?.probe) query.set('probe', '1')
    const qs = query.toString()
    return api.get(`/ai-configs/blobdraw-balance${qs ? `?${qs}` : ''}`)
  },
  blobdrawPnl: (params?: {
    days?: number
    limit?: number
    offset?: number
    sort?: string
  }) => {
    const query = new URLSearchParams()
    if (params?.days) query.set('days', String(params.days))
    if (params?.limit) query.set('limit', String(params.limit))
    if (params?.offset) query.set('offset', String(params.offset))
    if (params?.sort) query.set('sort', params.sort)
    const qs = query.toString()
    return api.get(`/ai-configs/blobdraw-pnl${qs ? `?${qs}` : ''}`)
  },
  blobdrawKeyCreate: (d: {
    name?: string
    api_key: string
    base_url?: string
    activate?: boolean
  }) => api.post('/ai-configs/blobdraw-keys', d),
  blobdrawKeyUpdate: (id: number, d: {
    name?: string
    api_key?: string
    base_url?: string
  }) => api.put(`/ai-configs/blobdraw-keys/${id}`, d),
  blobdrawKeyActivate: (id: number) => api.put(`/ai-configs/blobdraw-keys/${id}/active`),
  blobdrawKeyDelete: (id: number) => api.del(`/ai-configs/blobdraw-keys/${id}`),
  blobdrawKeySyncEnv: () => api.post('/ai-configs/blobdraw-keys/sync-env', {}),
  xyqBalance: (params?: { limit?: number; page?: number; page_size?: number; page_num?: number; probe?: boolean }) => {
    const query = new URLSearchParams()
    const limit = params?.limit ?? params?.page_size
    const page = params?.page ?? params?.page_num
    if (limit) query.set('limit', String(limit))
    if (page) query.set('page', String(page))
    if (params?.probe) query.set('probe', '1')
    const qs = query.toString()
    return api.get(`/ai-configs/xyq-balance${qs ? `?${qs}` : ''}`)
  },
  huobaoPreset: (apiKey: string) => api.post('/ai-configs/huobao-preset', { api_key: apiKey }),
}

export const upstreamErrorMapAPI = {
  list: () => api.get('/upstream-error-maps'),
  active: () => api.get('/upstream-error-maps/active'),
  create: (d: any) => api.post('/upstream-error-maps', d),
  update: (id: number, d: any) => api.put(`/upstream-error-maps/${id}`, d),
  del: (id: number) => api.del(`/upstream-error-maps/${id}`),
  preview: (sample: string) => api.post('/upstream-error-maps/preview', { sample }),
  reorder: (ids: number[]) => api.post('/upstream-error-maps/reorder', { ids }),
}

export const agentConfigAPI = {
  list: () => api.get('/agent-configs'),
  get: (id: number) => api.get(`/agent-configs/${id}`),
  create: (d: any) => api.post('/agent-configs', d),
  update: (id: number, d: any) => api.put(`/agent-configs/${id}`, d),
  del: (id: number) => api.del(`/agent-configs/${id}`),
}

export const skillsAPI = {
  list: () => api.get('/skills'),
  get: (id: string) => api.get(`/skills/${id}`),
  create: (data: { id: string; name: string; description?: string }) => api.post('/skills', data),
  update: (id: string, content: string) => api.put(`/skills/${id}`, { content }),
  del: (id: string) => api.del(`/skills/${id}`),
}

export const voicesAPI = {
  list: (provider?: string) => api.get(`/ai-voices${provider ? `?provider=${provider}` : ''}`),
  sync: () => api.post('/ai-voices/sync', {}),
}

export const authAPI = {
  login: (username: string, password: string) => api.post('/auth/login', { username, password }),
  me: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout'),
}

export const usersAPI = {
  list: (params?: { active_only?: boolean }) => {
    const qs = params?.active_only ? '?active_only=1' : ''
    return api.get<{ items: any[] }>(`/users${qs}`)
  },
  create: (data: {
    username: string
    password: string
    display_name?: string
    id_card_number?: string
    membership_expires_at?: string | null
    limit_expiry?: boolean
    role?: string
    allowed_ips?: string[] | string
  }) => api.post('/users', data),
  update: (id: number, data: any) => api.put(`/users/${id}`, data),
  uploadIdCardImage: (id: number, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return uploadForm(`/users/${id}/id-card-image`, form)
  },
  /** 设置用户通道折扣，如 { "4": 0.8, "10": 0.8 }；传 1/null 清除；replace 整表覆盖 */
  setChannelDiscounts: (id: number, channels: Record<string, number | null>) =>
    api.put<{ user_id: number; channel_discounts: Record<string, number>; supported_channels: string[] }>(
      `/users/${id}/channel-discounts`,
      { channels, replace: true },
    ),
  /** 设置用户可访问视频通道；channels=null 清除自定义、回退档位 */
  setEnabledVideoChannels: (id: number, channels: string[] | null) =>
    api.put(`/users/${id}`, { enabled_video_channels: channels }),
  /** 管理员开通/清除通道10会员；grant_credits 默认 false（只送身份不送积分） */
  setChannel10Membership: (id: number, data: {
    package_id?: string
    tier?: 'basic' | 'standard' | 'advanced' | 'super'
    days?: number
    clear?: boolean
    grant_credits?: boolean
  }) => api.put<{ user_id: number; membership: any; grant_credits?: boolean }>(`/users/${id}/channel10-membership`, data),
  /** 管理员设置用户可见充值金额（元）；传 clear 恢复默认档 */
  setCustomRechargeAmounts: (id: number, data: {
    yuans?: number[] | string
    clear?: boolean
  }) => api.put<{ user_id: number; custom_recharge_yuans: number[] }>(
    `/users/${id}/custom-recharge-amounts`,
    data,
  ),
  bulkLoginIps: (data: {
    team_id: number
    allowed_ips: string[] | string
    mode?: 'set' | 'merge'
    also_set_team?: boolean
  }) => api.post('/users/bulk-login-ips', data),
  /** 用户操作、扣费、充值轨迹 */
  trail: (id: number, params?: { kind?: 'all' | 'ops' | 'spend' | 'recharge'; limit?: number }) => {
    const q = new URLSearchParams()
    if (params?.kind && params.kind !== 'all') q.set('kind', params.kind)
    if (params?.limit) q.set('limit', String(params.limit))
    const qs = q.toString()
    return api.get<{
      user: { id: number; username: string; display_name: string; credits_balance: number; last_login_at?: string | null; last_login_ip?: string | null }
      kind: string
      limit: number
      has_more: boolean
      stats: {
        activity_count: number
        spent_credits: number
        recharge_credits: number
        grant_credits: number
        refund_credits: number
        charge_count: number
        recharge_count: number
      }
      items: Array<{
        id: string
        at: string
        source: 'activity' | 'credit'
        action: string
        summary: string
        detail: string
        credit_delta: number | null
        balance_after: number | null
        credit_type: string | null
      }>
    }>(`/users/${id}/trail${qs ? `?${qs}` : ''}`)
  },
  /** 查看用户登录设备 */
  listLoginSessions: (id: number, params?: { include_revoked?: boolean }) => {
    const qs = params?.include_revoked ? '?include_revoked=1' : ''
    return api.get<{
      user_id: number
      username: string
      display_name: string
      items: Array<{
        id: string
        device_label: string
        user_agent: string | null
        ip: string | null
        created_at: string
        last_seen_at: string
        revoked_at: string | null
        is_current: boolean
        is_active: boolean
      }>
    }>(`/users/${id}/login-sessions${qs}`)
  },
  /** 强制退出某一设备 */
  revokeLoginSession: (id: number, sessionId: string) =>
    api.del(`/users/${id}/login-sessions/${encodeURIComponent(sessionId)}`),
  /** 一键退出全部设备 */
  revokeAllLoginSessions: (id: number) =>
    api.post<{ user_id: number; revoked: number; auth_epoch: number }>(`/users/${id}/login-sessions/revoke-all`),
  /** 管理员以该用户身份登录 */
  impersonate: (id: number) =>
    api.post<{
      token: string
      user: any
      impersonated_by: { id: number; username: string; display_name: string }
    }>(`/users/${id}/impersonate`),
}

export const teamsAPI = {
  list: () => api.get<{ items: import('~/composables/useTeam').TeamSummary[]; active_team_id: number | null }>('/teams'),
  directory: () => api.get<{ items: { id: number; name: string }[] }>('/teams/directory'),
  create: (name: string) => api.post<{ id: number; name: string; role: string }>('/teams', { name }),
  update: (teamId: number, data: { name: string }) => api.put(`/teams/${teamId}`, data),
  getLoginIps: (teamId: number) => api.get<{ team_id: number; team_name: string; allowed_ips: string[] }>(`/teams/${teamId}/login-ips`),
  setLoginIps: (teamId: number, allowed_ips: string[] | string) => api.put(`/teams/${teamId}/login-ips`, { allowed_ips }),
  members: (teamId: number) => api.get<{ items: any[] }>(`/teams/${teamId}/members`),
  addMember: (teamId: number, data: { username: string; role?: string }) => api.post(`/teams/${teamId}/members`, data),
  updateMember: (teamId: number, userId: number, role: string) => api.put(`/teams/${teamId}/members/${userId}`, { role }),
  removeMember: (teamId: number, userId: number) => api.del(`/teams/${teamId}/members/${userId}`),
  stats: (teamId: number, params?: { date_from?: string; date_to?: string; user_id?: number }) => {
    const q = new URLSearchParams()
    if (params?.date_from) q.set('date_from', params.date_from)
    if (params?.date_to) q.set('date_to', params.date_to)
    if (params?.user_id) q.set('user_id', String(params.user_id))
    const qs = q.toString()
    return api.get(`/teams/${teamId}/stats${qs ? `?${qs}` : ''}`)
  },
}

export const paymentsAPI = {
  config: () => api.get<{
    wechat_enabled: boolean
    alipay_enabled?: boolean
    recharge_enabled?: boolean
    mch_id?: string
    notify_url?: string
    missing?: string[]
  }>('/payments/config'),
  packages: () => api.get<{ credits_per_yuan: number; items: any[] }>('/payments/packages'),
  channel10Membership: () => api.get<{
    credits_per_yuan: number
    items: any[]
    membership: any
    page?: {
      tab_label?: string
      hero_title?: string
      hero_subtitle?: string
      hero_promo?: string
      rules_title?: string
      rules?: string[]
    }
    rules?: Record<string, string>
  }>('/payments/channel10-membership'),
  getChannel10MembershipPromo: () => api.get<{ promo: any }>('/payments/admin/channel10-membership-promo'),
  setChannel10MembershipPromo: (data: {
    enabled?: boolean
    multiplier?: number
    starts_at?: string | null
    ends_at?: string | null
    note?: string | null
  }) => api.put<{ promo: any }>('/payments/admin/channel10-membership-promo', data),
  createWechatOrder: (data: { package_id: string }) => api.post<any>('/payments/wechat/orders', data),
  createAlipayOrder: (data: { package_id: string }) => api.post<any>('/payments/alipay/orders', data),
  getOrder: (id: number) => api.get<any>(`/payments/orders/${id}`),
  adminOrders: (params?: {
    provider?: 'all' | 'wechat' | 'alipay'
    status?: string
    q?: string
    limit?: number
    offset?: number
  }) => {
    const q = new URLSearchParams()
    if (params?.provider && params.provider !== 'all') q.set('provider', params.provider)
    if (params?.status) q.set('status', params.status)
    if (params?.q) q.set('q', params.q)
    if (params?.limit != null) q.set('limit', String(params.limit))
    if (params?.offset != null) q.set('offset', String(params.offset))
    const qs = q.toString()
    return api.get<{
      items: any[]
      pagination: { total: number; limit: number; offset: number; has_more: boolean }
      summary: { paid_count: number; paid_amount_yuan: number; paid_credits: number }
    }>(`/payments/admin/orders${qs ? `?${qs}` : ''}`)
  },
}

export const agentKeysAPI = {
  list: () => api.get<{ items: Array<{
    id: number
    name: string
    token_prefix: string
    last_used_at: string | null
    revoked_at: string | null
    created_at: string
    is_active: boolean
  }> }>('/agent-keys'),
  create: (data?: { name?: string }) => api.post<{
    id: number
    name: string
    token_prefix: string
    access_token: string
    hint?: string
    created_at: string
  }>('/agent-keys', data || {}),
  revoke: (id: number) => api.del(`/agent-keys/${id}`),
}

/** 红果短剧数据榜单（日更） */
export const dramaRankingsAPI = {
  list: (params?: { limit?: number }) => {
    const q = new URLSearchParams()
    if (params?.limit != null) q.set('limit', String(params.limit))
    const qs = q.toString()
    return api.get<{
      items: Array<{
        id: number
        ranking_date: string
        title: string
        board_count: number
        item_count: number
        uploaded_at: string
        updated_at: string
        html_path: string
      }>
      latest: any
    }>(`/drama-rankings${qs ? `?${qs}` : ''}`)
  },
  latest: () => api.get<{ meta: any; payload: any }>('/drama-rankings/latest'),
  getByDate: (date: string) => api.get<{ meta: any; payload: any }>(`/drama-rankings/dates/${date}`),
  catalogMeta: () => api.get<{
    total: number
    new_count: number
    snapshot_date: string | null
    content_types: Array<{ name: string; count: number }>
    genres: Array<{ name: string; count: number }>
  }>('/drama-rankings/catalog/meta'),
  catalog: (params?: {
    q?: string
    content_type?: string
    genre?: string
    is_new?: string
    sort?: string
    order?: 'asc' | 'desc'
    page?: number
    page_size?: number
  }) => {
    const q = new URLSearchParams()
    if (params?.q) q.set('q', params.q)
    if (params?.content_type) q.set('content_type', params.content_type)
    if (params?.genre) q.set('genre', params.genre)
    if (params?.is_new) q.set('is_new', params.is_new)
    if (params?.sort) q.set('sort', params.sort)
    if (params?.order) q.set('order', params.order)
    if (params?.page) q.set('page', String(params.page))
    if (params?.page_size) q.set('page_size', String(params.page_size))
    const qs = q.toString()
    return api.get<{ items: any[]; pagination: any }>(`/drama-rankings/catalog${qs ? `?${qs}` : ''}`)
  },
  catalogDetail: (seriesId: string) => api.get<{ drama: any; ranks: any[] }>(`/drama-rankings/catalog/${encodeURIComponent(seriesId)}`),
  factDates: (limit = 90) => api.get<{
    items: Array<{ date: string; item_count: number; board_count: number }>
    latest: any
  }>(`/drama-rankings/facts/dates?limit=${limit}`),
  factBoards: (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : ''
    return api.get<{ date: string | null; boards: Array<{ board_key: string; board_name: string; content_type: string; item_count: number }> }>(`/drama-rankings/facts/boards${qs}`)
  },
  factBoard: (params: { board_key: string; date?: string; page?: number; page_size?: number }) => {
    const q = new URLSearchParams()
    q.set('board_key', params.board_key)
    if (params.date) q.set('date', params.date)
    if (params.page) q.set('page', String(params.page))
    if (params.page_size) q.set('page_size', String(params.page_size))
    return api.get<{ date: string | null; board_key: string; items: any[]; pagination: any }>(`/drama-rankings/facts/board?${q}`)
  },
  listKeys: () => api.get<{ items: Array<{
    id: number
    name: string
    token_prefix: string
    last_used_at: string | null
    revoked_at: string | null
    created_at: string
    is_active: boolean
  }> }>('/drama-rankings/keys'),
  createKey: (data?: { name?: string }) => api.post<{
    id: number
    name: string
    token_prefix: string
    access_token: string
    hint?: string
    ingest_url?: string
  }>('/drama-rankings/keys', data || {}),
  revokeKey: (id: number) => api.del(`/drama-rankings/keys/${id}`),
}

export const creditsAPI = {
  balance: () => api.get<{ balance: number }>('/credits/balance'),
  transactions: (params?: {
    all?: boolean
    team?: boolean
    team_id?: number
    user_id?: number
    admin_only?: boolean
    actions?: string
    limit?: number
    offset?: number
  }) => {
    const q = new URLSearchParams()
    if (params?.all) q.set('all', '1')
    if (params?.team) q.set('team', '1')
    if (params?.team_id) q.set('team_id', String(params.team_id))
    if (params?.user_id) q.set('user_id', String(params.user_id))
    if (params?.admin_only) q.set('admin_only', '1')
    if (params?.actions) q.set('actions', params.actions)
    if (params?.limit) q.set('limit', String(params.limit))
    if (params?.offset) q.set('offset', String(params.offset))
    const qs = q.toString()
    return api.get<{ items: any[]; total: number; scope?: string; team_id?: number | null }>(`/credits/transactions${qs ? `?${qs}` : ''}`)
  },
  pricing: () => api.get<{ items: any[]; aistarslab_channel_enabled?: Record<string, boolean>; chengmeng_model_enabled?: Record<string, boolean> }>('/credits/pricing'),
  pricingCatalog: () => api.get<{
    groups: Array<{
      id: string
      title: string
      category: string
      path: string | null
      hint: string
      items: Array<{
        id: string
        label: string
        cost: number
        unit: string
        enabled: boolean
        resolution_prices?: Array<{ resolution: string; cost: number }>
      }>
    }>
    stats: { groups: number; items: number }
    note?: string
  }>('/credits/pricing-catalog'),
  updatePricing: (action: string, data: { cost: number; label?: string; description?: string }) =>
    api.put(`/credits/pricing/${encodeURIComponent(action)}`, data),
  setAistarslabChannelEnabled: (channel: string, enabled: boolean) =>
    api.put(`/credits/aistarslab-channels/${encodeURIComponent(channel)}/enabled`, { enabled }),
  setChengmengModelEnabled: (modelId: string, enabled: boolean) =>
    api.put(`/credits/chengmeng-models/${encodeURIComponent(modelId)}/enabled`, { enabled }),
  grant: (data: { user_id: number; amount: number; summary?: string }) =>
    api.post('/credits/grant', data),
  deduct: (data: { user_id: number; amount: number; summary?: string }) =>
    api.post('/credits/deduct', data),
  clear: (data: { user_id: number; summary?: string }) =>
    api.post('/credits/clear', data),
}

export const adminNotifyAPI = {
  settings: () => api.get('/admin/notify/settings'),
  saveSettings: (settings: Record<string, unknown>) =>
    api.put('/admin/notify/settings', { settings }),
  testFeishu: () => api.post('/admin/notify/feishu/test', {}),
  inbox: (params?: { unread?: boolean; limit?: number; after_id?: number }) => {
    const q = new URLSearchParams()
    if (params?.unread) q.set('unread', '1')
    if (params?.limit) q.set('limit', String(params.limit))
    if (params?.after_id) q.set('after_id', String(params.after_id))
    const qs = q.toString()
    return api.get(`/admin/notify/inbox${qs ? `?${qs}` : ''}`)
  },
  unreadCount: () => api.get('/admin/notify/inbox/unread-count'),
  markRead: (body: { ids?: number[]; all?: boolean }) =>
    api.post('/admin/notify/inbox/read', body),
  scanPrices: (body?: { force_alert?: boolean }) =>
    api.post('/admin/notify/price-monitor/scan', body || {}),
  latestPrices: () => api.get('/admin/notify/price-monitor/latest'),
  priceBoard: () => api.get('/admin/notify/price-monitor/board'),
  syncUpstreamCost: (body?: { models?: string[]; only_changed?: boolean }) =>
    api.post('/admin/notify/price-monitor/sync-cost', body || {}),
  opsBalanceCheck: () => api.post('/admin/notify/ops/balance-check', {}),
  opsQueueCheck: () => api.post('/admin/notify/ops/queue-check', {}),
  opsHighSpendCheck: () => api.post('/admin/notify/ops/high-spend-check', {}),
  opsDailyDigest: (body?: { force?: boolean }) =>
    api.post('/admin/notify/ops/daily-digest', body || {}),
  dailyDigests: () => api.get<{
    items: Array<{
      date: string
      title: string
      body: string
      source: string
      created_at: string
      updated_at: string
      sent_at: string | null
    }>
    backfilling?: boolean
  }>('/admin/notify/ops/daily-digests'),
  sendDailyDigest: (date: string) => api.post(`/admin/notify/ops/daily-digests/${date}/send`, {}),
  opsWeeklyDigest: (body?: { force?: boolean }) =>
    api.post('/admin/notify/ops/weekly-digest', body || {}),
}

export const activityAPI = {
  list: (params?: { all?: boolean; team?: boolean; team_id?: number; user_id?: number; limit?: number; offset?: number }) => {
    const q = new URLSearchParams()
    if (params?.all) q.set('all', '1')
    if (params?.team) q.set('team', '1')
    if (params?.team_id) q.set('team_id', String(params.team_id))
    if (params?.user_id) q.set('user_id', String(params.user_id))
    if (params?.limit) q.set('limit', String(params.limit))
    if (params?.offset) q.set('offset', String(params.offset))
    const qs = q.toString()
    return api.get<{ items: any[]; total: number; scope?: string }>(`/activity-logs${qs ? `?${qs}` : ''}`)
  },
}

export const generationLogsAPI = {
  list: (params?: {
    all?: boolean
    team?: boolean
    team_id?: number
    user_id?: number
    kind?: 'all' | 'image' | 'video'
    status?: string
    keyword?: string
    limit?: number
    offset?: number
  }) => {
    const q = new URLSearchParams()
    if (params?.all) q.set('all', '1')
    if (params?.team) q.set('team', '1')
    if (params?.team_id) q.set('team_id', String(params.team_id))
    if (params?.user_id) q.set('user_id', String(params.user_id))
    if (params?.kind && params.kind !== 'all') q.set('kind', params.kind)
    if (params?.status && params.status !== 'all') q.set('status', params.status)
    if (params?.keyword) q.set('keyword', params.keyword)
    if (params?.limit) q.set('limit', String(params.limit))
    if (params?.offset != null) q.set('offset', String(params.offset))
    const qs = q.toString()
    return api.get<{
      items: any[]
      stats?: Record<string, number>
      pagination?: { limit: number; offset: number; total: number; has_more: boolean }
      scope?: string
    }>(`/generation-logs${qs ? `?${qs}` : ''}`)
  },
}

export const ipLibraryAPI = {
  meta: () => api.get<{
    title: string
    pending_hint: string
    tiers: Array<{
      key: string
      label: string
      price_yuan: number
      credits_cost: number
      blurb: string
      produce: string
      scene: string
    }>
  }>('/ip-library/meta'),
  list: (opts?: { tier?: string; market?: string; audience?: string; q?: string }) => {
    const q = new URLSearchParams()
    if (opts?.tier) q.set('tier', opts.tier)
    if (opts?.market) q.set('market', opts.market)
    if (opts?.audience) q.set('audience', opts.audience)
    if (opts?.q) q.set('q', opts.q)
    const qs = q.toString()
    return api.get<{
      items: any[]
      markets: string[]
      audiences: string[]
      total: number
      tiers: any[]
    }>(`/ip-library${qs ? `?${qs}` : ''}`)
  },
  get: (id: number | string) => api.get(`/ip-library/${id}`),
  order: (id: number | string) => api.post(`/ip-library/${id}/order`, {}),
  myOrders: () => api.get<{ items: any[]; pending_hint: string }>('/ip-library/orders/mine'),
  adminOrders: (opts?: { status?: string; q?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams()
    if (opts?.status) q.set('status', opts.status)
    if (opts?.q) q.set('q', opts.q)
    if (opts?.limit != null) q.set('limit', String(opts.limit))
    if (opts?.offset != null) q.set('offset', String(opts.offset))
    const qs = q.toString()
    return api.get<{ items: any[]; total: number }>(`/ip-library/admin/orders${qs ? `?${qs}` : ''}`)
  },
  adminUpdateOrder: (id: number | string, body: { status?: string; admin_note?: string }) =>
    api.patch(`/ip-library/admin/orders/${id}`, body),
}

export type ScriptAssistantThread = {
  id: number
  title: string
  updated_at: string
  created_at: string
  message_count: number
  preview: string
}

export type ScriptAssistantMediaItem = {
  kind: 'image' | 'video' | 'music'
  status: 'pending' | 'processing' | 'completed' | 'failed'
  generation_id: number
  url?: string | null
  title?: string | null
  prompt?: string
  error?: string | null
  source?: 'upload'
}

export type ScriptAssistantMessage = {
  id: number | string
  role: 'user' | 'assistant'
  content: string
  created_at?: string
  media?: ScriptAssistantMediaItem[]
  offer_generate_video?: boolean
  offer_generate_image?: boolean
}

export type ScriptAssistantChatResult = {
  reply: string
  thread_id: number
  title?: string
  model: string
  course_context_attached: boolean
  project_context_attached?: boolean
  project?: {
    drama_id: number
    drama_title: string
    episode_id: number | null
    episode_title: string | null
  } | null
  attachment_names?: string[]
  media?: ScriptAssistantMediaItem[]
  generation_action?: string
  offer_generate_video?: boolean
  offer_generate_image?: boolean
  user_message_id?: number
  assistant_message_id?: number
  token_usage?: {
    input_tokens: number
    output_tokens: number
    total_tokens: number
    cached_input_tokens: number
    estimated: boolean
  }
}

export type ScriptAssistantTokenUsageSummary = {
  feature: string
  all_time: { calls: number; input_tokens: number; output_tokens: number; total_tokens: number }
  this_month: { calls: number; input_tokens: number; output_tokens: number; total_tokens: number }
  quota: {
    enforce: boolean
    limited: boolean
    monthly_quota_tokens: number | null
    used_tokens_month: number
    remaining_tokens_month: number | null
    exhausted: boolean
    message: string | null
  }
}

export const scriptAssistantAPI = {
  meta: () => api.get<{
    ready: boolean
    model: string
    detail: string
    course: {
      enrolled: boolean
      current_day: number | null
      current_day_title?: string | null
      calendar_day?: number | null
      max_content_day?: number | null
      incomplete_days?: number[]
      start_date: string | null
    }
    upload?: {
      max_files: number
      max_file_bytes: number
      max_chars: number
      accept: string
      accept_image?: string
      accept_file?: string
    }
    video_generate?: {
      channel_id: string
      channel_label: string
      models: Array<{
        id: string
        label: string
        resolutions: string[]
        default_resolution: string
        duration_min: number
        duration_max: number
        duration_default: number
      }>
      aspect_ratios: Array<{ id: string; label: string }>
      default_model: string
      default_aspect_ratio: string
      default_resolution: string
      default_duration: number
      last: {
        model: string | null
        aspect_ratio: string | null
        resolution: string | null
        duration: number | null
      } | null
      selected: {
        model: string
        aspect_ratio: string
        resolution: string
        duration: number
      }
    }
    token_usage?: ScriptAssistantTokenUsageSummary
  }>('/script-assistant/meta'),
  threads: () => api.get<{ items: ScriptAssistantThread[] }>('/script-assistant/threads'),
  createThread: () => api.post<ScriptAssistantThread>('/script-assistant/threads', {}),
  deleteThread: (id: number) => api.del<{ deleted: boolean; thread_id: number }>(`/script-assistant/threads/${id}`),
  messages: (threadId?: number | null) => api.get<{
    thread_id: number | null
    title?: string
    items: ScriptAssistantMessage[]
  }>(threadId ? `/script-assistant/messages?thread_id=${threadId}` : '/script-assistant/messages'),
  clear: (threadId?: number | null) => api.del<{ cleared: boolean; thread_id: number }>(
    threadId ? `/script-assistant/messages?thread_id=${threadId}` : '/script-assistant/messages',
  ),
  chat: (body: {
    message: string
    thread_id?: number | null
    course_day?: number | null
    include_course_context?: boolean
    drama_id?: number | null
    episode_id?: number | null
    attachments?: Array<{ filename: string; text: string }>
    video_overrides?: {
      model?: string
      aspect_ratio?: string
      resolution?: string
      duration?: number
    }
  }) => api.post<ScriptAssistantChatResult>('/script-assistant/chat', body),
  chatWithFiles: (form: FormData) => uploadForm('/script-assistant/chat', form) as Promise<ScriptAssistantChatResult>,
  adminTokenUsage: (params?: { from?: string; to?: string; limit?: number }) => {
    const q = new URLSearchParams()
    if (params?.from) q.set('from', params.from)
    if (params?.to) q.set('to', params.to)
    if (params?.limit) q.set('limit', String(params.limit))
    const qs = q.toString()
    return api.get<{
      feature: string
      from: string | null
      to: string | null
      note?: string
      items: Array<{
        user_id: number
        display_name: string
        username: string
        calls: number
        input_tokens: number
        output_tokens: number
        total_tokens: number
        estimated_calls: number
        last_at: string
      }>
      recent: Array<{
        id: number
        user_id: number
        feature: string
        model: string | null
        input_tokens: number
        output_tokens: number
        total_tokens: number
        estimated: boolean
        thread_id: number | null
        created_at: string
      }>
    }>(`/script-assistant/admin/token-usage${qs ? `?${qs}` : ''}`)
  },
}

export const courseAPI = {
  me: () => api.get<{
    course: { id: string; title: string; tagline: string; total_days: number }
    enrollment: { id: number; start_date: string; status: string; current_day: number; today_date: string }
    stats: { completed_days: number; submitted_tasks: number; total_tasks: number }
    today: any
    days: any[]
  }>('/course/me'),
  day: (day: number) => api.get(`/course/days/${day}`),
  dayVideos: (day: number) => api.get<{ locked?: boolean; day: number; date?: string; items: any[]; count: number }>(`/course/days/${day}/videos`),
  enroll: (data?: { start_date?: string; note?: string }) => api.post('/course/enroll', data || {}),
  submit: (day: number, taskKey: string, data: {
    resource_ids?: number[]
    uploaded_paths?: string[]
    uploaded_names?: string[]
    note?: string
  }) => api.post(`/course/days/${day}/tasks/${encodeURIComponent(taskKey)}/submit`, data),
  uploadPortfolio: (day: number, taskKey: string, file: File, opts?: { onProgress?: (percent: number) => void }) => {
    const form = new FormData()
    form.append('file', file)
    return uploadForm(`/course/days/${day}/tasks/${encodeURIComponent(taskKey)}/upload`, form, opts)
  },
  eligibleVideos: (limit = 40, minDurationSec?: number, except?: { day?: number; taskKey?: string }) => {
    const q = new URLSearchParams()
    q.set('limit', String(limit))
    if (minDurationSec != null && Number.isFinite(minDurationSec)) {
      q.set('min_duration', String(minDurationSec))
    }
    if (except?.day) q.set('except_day', String(except.day))
    if (except?.taskKey) q.set('except_task', except.taskKey)
    return api.get<{ items: any[]; min_duration?: number | null }>(`/course/eligible/videos?${q}`)
  },
  eligibleImages: (limit = 40, except?: { day?: number; taskKey?: string }) => {
    const q = new URLSearchParams()
    q.set('limit', String(limit))
    if (except?.day) q.set('except_day', String(except.day))
    if (except?.taskKey) q.set('except_task', except.taskKey)
    return api.get<{ items: any[] }>(`/course/eligible/images?${q}`)
  },
  eligibleTools: (type: 'subtitle_erase' | 'tts' | 'music', except?: { day?: number; taskKey?: string }) => {
    const q = new URLSearchParams()
    if (except?.day) q.set('except_day', String(except.day))
    if (except?.taskKey) q.set('except_task', except.taskKey)
    const qs = q.toString()
    return api.get<{ items: any[] }>(`/course/eligible/tools/${type}${qs ? `?${qs}` : ''}`)
  },
  leaderboard: () => api.get<{ items: any[]; team?: string }>('/course/leaderboard'),
  adminEnroll: (username: string, data?: { start_date?: string; note?: string; track?: string }) =>
    api.post('/course/admin/enroll', { username, ...(data || {}) }),
  adminTracks: () => api.get<{
    tracks: any[]
    items: any[]
    total: number
  }>('/course/admin/tracks'),
  adminSetTrack: (userId: number, track: string) =>
    api.post(`/course/admin/tracks/${userId}`, { track }),
  adminAssignAllMonth1: () => api.post('/course/admin/tracks/assign-all-month1', {}),
  adminHomeworkDuration: () => api.get<{ settings: {
    early_through_day: number
    early_min_sec: number
    later_min_sec: number
    updated_at: string | null
  } }>('/course/admin/homework-duration'),
  adminSaveHomeworkDuration: (data: {
    early_through_day: number
    early_min_sec: number
    later_min_sec: number
  }) => api.put('/course/admin/homework-duration', data),
  adminSchedulePause: () => api.get<{
    settings: { ranges: any[]; updated_at: string | null }
    status: {
      active: boolean
      today_paused: boolean
      from: string | null
      to: string | null
      resume_date: string | null
      days_remaining: number
      message: string | null
      ranges: any[]
    }
  }>('/course/admin/schedule-pause'),
  adminAddSchedulePause: (data: { days: number; from?: string; note?: string }) =>
    api.post('/course/admin/schedule-pause', data),
  adminCancelSchedulePause: (id: string, mode: 'cancel' | 'end_now' = 'cancel') =>
    api.post(`/course/admin/schedule-pause/${encodeURIComponent(id)}/cancel`, { mode }),
  instructorStudents: () => api.get<{ items: any[]; instructors: string[] }>('/course/instructor/students'),
  instructorStudent: (userId: number) => api.get(`/course/instructor/students/${userId}`),
  instructorStudentDay: (userId: number, day: number) =>
    api.get(`/course/instructor/students/${userId}/days/${day}`),
  instructorStudentVideos: (userId: number, limit = 40) =>
    api.get<{ user_id: number; items: any[]; count: number }>(
      `/course/instructor/students/${userId}/videos?limit=${limit}`,
    ),
  instructorReview: (userId: number, day: number, taskKey: string, data: { match: 'match' | 'mismatch'; note?: string }) =>
    api.post(`/course/instructor/students/${userId}/days/${day}/tasks/${encodeURIComponent(taskKey)}/review`, data),
  campStats: (date?: string) => {
    const q = new URLSearchParams()
    if (date) q.set('date', date)
    const qs = q.toString()
    return api.get(`/course/admin/camp-stats${qs ? `?${qs}` : ''}`)
  },
  campStatsRange: (opts?: { from?: string; to?: string; days?: number }) => {
    const q = new URLSearchParams()
    if (opts?.from) q.set('from', opts.from)
    if (opts?.to) q.set('to', opts.to)
    if (opts?.days != null) q.set('days', String(opts.days))
    const qs = q.toString()
    return api.get(`/course/admin/camp-stats/range${qs ? `?${qs}` : ''}`)
  },
}

export const distributionAPI = {
  meta: () => api.get('/distribution/meta'),
  profile: () => api.get('/distribution/profile'),
  saveProfile: (body: Record<string, unknown>) => api.put('/distribution/profile', body),
  titles: () => api.get('/distribution/titles'),
  title: (id: number) => api.get(`/distribution/titles/${id}`),
  create: (body: Record<string, unknown>) => api.post('/distribution/titles', body),
  update: (id: number, body: Record<string, unknown>) => api.put(`/distribution/titles/${id}`, body),
  remove: (id: number) => api.del(`/distribution/titles/${id}`),
  submit: (id: number) => api.post(`/distribution/titles/${id}/submit`, { accept_terms: true }),
  saveNote: (id: number, note: string) => api.patch(`/distribution/titles/${id}/note`, { note }),
  saveEpisode: (id: number, number: number, body: Record<string, unknown>) =>
    api.put(`/distribution/titles/${id}/episodes/${number}`, body),
  removeEpisode: (id: number, number: number) => api.del(`/distribution/titles/${id}/episodes/${number}`),
  revenues: (params?: { month?: string; platform_id?: string; q?: string }) => {
    const q = new URLSearchParams()
    if (params?.month) q.set('month', params.month)
    if (params?.platform_id) q.set('platform_id', params.platform_id)
    if (params?.q) q.set('q', params.q)
    const qs = q.toString()
    return api.get(`/distribution/revenues${qs ? `?${qs}` : ''}`)
  },
  wallet: () => api.get('/distribution/wallet'),
  accounts: () => api.get('/distribution/accounts'),
  addAccount: (body: Record<string, unknown>) => api.post('/distribution/accounts', body),
  removeAccount: (id: number) => api.del(`/distribution/accounts/${id}`),
  withdrawals: () => api.get('/distribution/withdrawals'),
  withdraw: (body: Record<string, unknown>) => api.post('/distribution/withdrawals', body),
  upload: (file: File, kind: string, opts?: { onProgress?: (percent: number) => void }) => {
    const form = new FormData()
    form.append('file', file)
    form.append('kind', kind)
    return uploadForm('/distribution/media', form, opts) as Promise<{ path: string; url: string; name: string }>
  },
  adminTitles: () => api.get('/distribution/admin/titles'),
  adminUpdateTitle: (id: number, body: Record<string, unknown>) => api.patch(`/distribution/admin/titles/${id}`, body),
  adminUpdateEpisode: (id: number, number: number, body: Record<string, unknown>) =>
    api.patch(`/distribution/admin/titles/${id}/episodes/${number}`, body),
  adminAddRevenue: (body: Record<string, unknown>) => api.post('/distribution/admin/revenues', body),
  adminDeleteRevenue: (id: number) => api.del(`/distribution/admin/revenues/${id}`),
  adminWithdrawals: () => api.get('/distribution/admin/withdrawals'),
  adminUpdateWithdrawal: (id: number, body: Record<string, unknown>) =>
    api.patch(`/distribution/admin/withdrawals/${id}`, body),
  team: () => api.get('/distribution/team'),
  joinTeam: (code: string) => api.post('/distribution/team/join', { code }),
  channelAccounts: () => api.get('/distribution/channel-accounts'),
  addChannelAccount: (body: Record<string, unknown>) => api.post('/distribution/channel-accounts', body),
  removeChannelAccount: (id: number) => api.del(`/distribution/channel-accounts/${id}`),
  activities: () => api.get('/distribution/activities'),
  createActivity: (body: Record<string, unknown>) => api.post('/distribution/admin/activities', body),
  signupActivity: (id: number, body: Record<string, unknown>) => api.post(`/distribution/activities/${id}/signup`, body),
  ipApplies: () => api.get('/distribution/ip-applies'),
  createIpApply: (body: Record<string, unknown>) => api.post('/distribution/ip-applies', body),
  adminIpApplies: () => api.get('/distribution/admin/ip-applies'),
  adminIpCatalog: (params?: Record<string, string | number>) => {
    const q = new URLSearchParams()
    for (const [key, value] of Object.entries(params || {})) {
      if (value !== '' && value != null) q.set(key, String(value))
    }
    const qs = q.toString()
    return api.get(`/distribution/admin/ip-catalog${qs ? `?${qs}` : ''}`)
  },
  adminIpCatalogDetail: (ipId: string) => api.get(`/distribution/admin/ip-catalog/${encodeURIComponent(ipId)}`),
  adminUpdateIpApply: (id: number, body: Record<string, unknown>) => api.patch(`/distribution/admin/ip-applies/${id}`, body),
  collects: () => api.get('/distribution/collects'),
  createCollect: (body: Record<string, unknown>) => api.post('/distribution/collects', body),
  adminCollects: () => api.get('/distribution/admin/collects'),
  adminUpdateCollect: (id: number, body: Record<string, unknown>) => api.patch(`/distribution/admin/collects/${id}`, body),
  stats: (platformId: string) => api.get(`/distribution/stats?platform_id=${encodeURIComponent(platformId)}`),
  adminStats: (platformId: string) => api.get(`/distribution/admin/stats?platform_id=${encodeURIComponent(platformId)}`),
  adminAddStat: (body: Record<string, unknown>) => api.post('/distribution/admin/stats', body),
  notices: () => api.get('/distribution/notices'),
}

export const orderHallAPI = {
  meta: () => api.get('/order-hall/meta'),
  projects: (params?: { category?: string; mode?: string; q?: string; sort?: string; eligible?: boolean }) => {
    const q = new URLSearchParams()
    if (params?.category) q.set('category', params.category)
    if (params?.mode) q.set('mode', params.mode)
    if (params?.q) q.set('q', params.q)
    if (params?.sort) q.set('sort', params.sort)
    if (params?.eligible) q.set('eligible', '1')
    const qs = q.toString()
    return api.get(`/order-hall/projects${qs ? `?${qs}` : ''}`)
  },
  project: (id: number) => api.get(`/order-hall/projects/${id}`),
  apply: (id: number, body: Record<string, unknown>) => api.post(`/order-hall/projects/${id}/apply`, body),
  submitTrial: (id: number, body: Record<string, unknown>) => api.put(`/order-hall/projects/${id}/trial`, body),
  withdraw: (id: number) => api.post(`/order-hall/projects/${id}/withdraw`, {}),
  deliver: (id: number, number: number, body: Record<string, unknown>) =>
    api.put(`/order-hall/projects/${id}/deliveries/${number}`, body),
  producer: () => api.get('/order-hall/producer'),
  saveProducer: (body: Record<string, unknown>) => api.put('/order-hall/producer', body),
  applyRating: () => api.post('/order-hall/producer/apply', {}),
  mine: () => api.get('/order-hall/mine'),
  upload: (file: File, kind: string, opts?: { onProgress?: (percent: number) => void }) => {
    const form = new FormData()
    form.append('file', file)
    form.append('kind', kind)
    return uploadForm('/order-hall/media', form, opts) as Promise<{ path: string; url: string; name: string; kind: string }>
  },
  adminOverview: () => api.get('/order-hall/admin/overview'),
  adminProjects: () => api.get('/order-hall/admin/projects'),
  adminProject: (id: number) => api.get(`/order-hall/admin/projects/${id}`),
  adminCreateProject: (body: Record<string, unknown>) => api.post('/order-hall/admin/projects', body),
  adminUpdateProject: (id: number, body: Record<string, unknown>) => api.put(`/order-hall/admin/projects/${id}`, body),
  adminSetProjectStatus: (id: number, status: string) => api.patch(`/order-hall/admin/projects/${id}/status`, { status }),
  adminReviewApplication: (id: number, body: Record<string, unknown>) => api.patch(`/order-hall/admin/applications/${id}`, body),
  adminAward: (id: number, body: Record<string, unknown>) => api.post(`/order-hall/admin/applications/${id}/award`, body),
  adminReviewDelivery: (id: number, body: Record<string, unknown>) => api.patch(`/order-hall/admin/deliveries/${id}`, body),
  adminAddSettlement: (id: number, body: Record<string, unknown>) => api.post(`/order-hall/admin/projects/${id}/settlements`, body),
  adminVoidSettlement: (id: number) => api.del(`/order-hall/admin/settlements/${id}`),
  adminProducers: (status?: string) => api.get(`/order-hall/admin/producers${status ? `?status=${status}` : ''}`),
  adminRateProducer: (userId: number, body: Record<string, unknown>) => api.patch(`/order-hall/admin/producers/${userId}`, body),
}

export const ACTION_LABELS: Record<string, string> = {
  'auth.login': '登录',
  'user.impersonate': '代登用户',
  'drama.create': '创建项目',
  'drama.update': '更新项目',
  'drama.delete': '删除项目',
  'team.create': '创建团队',
  'team.update': '更新团队',
  'team.member.add': '添加团队成员',
  'team.member.remove': '移除团队成员',
  'drama.share': '共享项目',
  'drama.unshare': '取消共享',
  'agent.run': '运行 Agent',
  'character.image': '生成角色图',
  'character.image.batch': '批量生成角色图',
  'character.image.transform': '角色风格转换',
  'character.image.outfit': '角色换装',
  'character.voice_sample': '音色试听',
  'character.image.upload': '上传角色图',
  'scene.image': '生成场景图',
  'scene.image.upload': '上传场景图',
  'scene.image.angle': '场景多角度',
  'scene.image.angle.batch': '场景全部角度',
  'scene.image.angle.sheet': '场景多视角拼板',
  'storyboard.tts': '镜头配音',
  'tts.generate': '旁白配音',
  'storyboard.blocking': '场景站位图',
  'image.generate': '生成镜头图',
  'image.generate.canvas': '无限画布生图',
  'video.generate': '生成视频',
  'video.generate.blobdraw.wan30': 's2.5 ww（通道11）',
  'video.generate.blobdraw.sd25_tja_a': 'Seedance2.5-TJA渠道A（通道11）',
  'video.generate.blobdraw.happy_horse_vt': 'Happy-horse-2.0-VT渠道（通道11·已下线）',
  'video.generate.blobdraw.happy_horse_prime_vt': 'Happy-horse-2.0-prime-VT渠道（通道11·已下线）',
  'video.generate.blobdraw.wan30_vt': 'WAN3.0-VT渠道（通道11）',
  'video.generate.blobdraw.sd25_tw_a': 'Seedance2.5-TW渠道A（通道11）',
  'video.generate.blobdraw.sd25_ap_a': 'Seedance2.5-AP渠道A（通道11）',
  'video.generate.blobdraw.sd25_bo_a': 'Seedance2.5-BO渠道A（通道11）',
  'video.generate.blobdraw.dd25_3010': 'S 2.5 DD（通道11）',
  'video.generate.blobdraw.minimax_h3': 'H3（通道11）',
  'video.generate.canvas': '无限画布生视频',
  'video.generate.seedance2': '官方 Seedance 2.0 视频',
  'video.generate.seedance2_fast': '官方 Seedance 2.0 Fast 视频',
  'video.generate.chengmeng': '橙盟 9图过人脸视频',
  'video.generate.chengmeng_seedance2': '橙盟 Seedance 2.0 标准版',
  'grid.generate': '生成宫格图',
  'grid.prompt': '宫格提示词',
  'assistant.chat': '制作助手',
  'script_assistant.chat': '剧本助手',
  'portrait.sync': 'Seedance 资产同步',
  'credits.grant': '积分充值',
  'credits.deduct': '积分扣减',
  'credits.clear': '积分清零',
  'payment.wechat': '微信充值',
  'payment.alipay': '支付宝充值',
  'credits.pricing.update': '更新积分定价',
  'settings.ai_config.create': '新增 AI 配置',
  'settings.ai_config.update': '更新 AI 配置',
  'settings.ai_config.delete': '删除 AI 配置',
  'settings.huobao_preset': '影光工场一键配置',
  'settings.agent_config.save': '保存 Agent 配置',
  'user.create': '创建用户',
  'user.update': '更新用户',
  'viral_remake.generate': '视频复刻',
  'wedding_film.skill': '婚礼微电影',
  'script_workshop.junior': '剧本工场·初级',
  'script_workshop.middle': '剧本工场·中级',
  'script_workshop.senior': '剧本工场·高级',
  'wedding_film.three_lives': '婚礼微电影',
  'wedding_film.six_lives': '婚礼微电影',
}

export const douyinDownloadAPI = {
  providers: () => api.get<{ items: Array<{
    id: 'vidtidy' | 'nologo'
    name: string
    role: string
    endpoint: string
    configured: boolean
    keyMasked: string
  }> }>('/douyin-download/providers'),
  parse: (body: { url: string; provider?: 'auto' | 'vidtidy' | 'nologo' }) =>
    api.post<{
      provider: 'vidtidy' | 'nologo'
      providerName: string
      title: string
      author: string
      cover: string
      path: string
      url: string
      filename: string
    }>('/douyin-download/parse', body),
}

export const homeCampaignAPI = {
  list: () => req<{ items: any[] }>('GET', '/home-campaigns'),
  get: (id: number | string) => req('GET', `/home-campaigns/${id}`),
  adminList: () => req<{ items: any[] }>('GET', '/home-campaigns/admin'),
  create: (body: any) => req('POST', '/home-campaigns', body),
  update: (id: number | string, body: any) => req('PUT', `/home-campaigns/${id}`, body),
  remove: (id: number | string) => req('DELETE', `/home-campaigns/${id}`),
}
