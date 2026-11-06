import { JIMENG_DEFAULT_VIDEO_MODEL } from '../constants/jimeng-web.js'
import { OFFICIAL_CHANNEL2_DEFAULT_MODEL, OFFICIAL_CHANNEL2_LOCKED_RESOLUTION } from '../constants/seedance.js'
import { SPARK_HUB_DEFAULT_VIDEO_MODEL, SPARK_HUB_DEFAULT_RESOLUTION } from '../constants/spark-hub.js'
import { resolveAuthUserDetailed } from '../middleware/auth.js'
import {
  changeProject,
  createOrContinueSession,
  listSessionResultUrls,
  querySession,
} from '../services/agent-im.js'
import { getStudioUnifiedUpstreamChannel } from '../services/studio-unified-upstream.js'
import { internalApi, mcpMediaUrl, mcpPublicBaseUrl } from './internal-client.js'

export type McpToolDef = {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

export const MCP_TOOLS: McpToolDef[] = [
  {
    name: 'create_session',
    description:
      '创建会话或向已有会话发送创作指令（自然语言，如「生一个动漫视频」）。返回 sessionId + projectUuid + projectUrl。复杂任务由后端编排，不要替用户扩写 prompt。',
    inputSchema: {
      type: 'object',
      properties: {
        message: { type: 'string', description: '可选。创作指令；不传则只创建/绑定会话' },
        session_id: { type: 'string', description: '可选。已有会话 ID，用于追加消息' },
      },
    },
  },
  {
    name: 'query_session',
    description:
      '查询会话消息进展（含生图/生视频结果）。建议每 8 秒轮询；用 after_seq 增量拉取。完成时 assistant 消息会带媒体 URL。',
    inputSchema: {
      type: 'object',
      properties: {
        session_id: { type: 'string', description: '会话 ID' },
        after_seq: { type: 'number', description: '只返回 seq 大于该值的消息，默认 0' },
      },
      required: ['session_id'],
    },
  },
  {
    name: 'change_project',
    description: '切换到新项目画布。之后 create_session 将使用新 projectUuid。',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'upload_file',
    description: '上传参考图/视频（URL 或 base64）。返回可放入 create_session 消息的 url。仅支持图片与视频。',
    inputSchema: {
      type: 'object',
      properties: {
        image_url: { type: 'string', description: '公网图片/视频 URL' },
        image_base64: { type: 'string', description: 'base64（可带 data: 前缀）' },
        filename: { type: 'string', description: '可选文件名' },
      },
    },
  },
  {
    name: 'list_session_results',
    description: '从会话中提取全部图片/视频结果 URL，供展示或本地下载。',
    inputSchema: {
      type: 'object',
      properties: {
        session_id: { type: 'string' },
      },
      required: ['session_id'],
    },
  },
  {
    name: 'get_account',
    description: '查看当前授权账号与积分余额。',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_projects',
    description: '列出短剧项目（高级）。日常创作优先用 create_session。',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string' },
        page: { type: 'number' },
        page_size: { type: 'number' },
      },
    },
  },
  {
    name: 'create_project',
    description: '手动创建项目（高级）。一般用 change_project / create_session 即可。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        genre: { type: 'string' },
        style: { type: 'string' },
      },
      required: ['title'],
    },
  },
  {
    name: 'generate_video',
    description: '直接提交视频任务（高级逃生舱）。日常请用 create_session 发自然语言。',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string' },
        drama_id: { type: 'number' },
        channel: { type: 'string', enum: ['2', '4', '10'] },
        model: { type: 'string' },
        duration: { type: 'number' },
        aspect_ratio: { type: 'string' },
        resolution: { type: 'string' },
        reference_image_urls: { type: 'array', items: { type: 'string' } },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'generate_image',
    description: '直接提交图片任务（高级）。日常请用 create_session。',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string' },
        drama_id: { type: 'number' },
        resolution: { type: 'string' },
        reference_image_urls: { type: 'array', items: { type: 'string' } },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'query_generation',
    description: '按 job_id 查询视频/图片任务（高级）。会话场景请用 query_session。',
    inputSchema: {
      type: 'object',
      properties: {
        job_id: { type: 'number' },
        type: { type: 'string', enum: ['video', 'image'] },
      },
      required: ['job_id'],
    },
  },
  {
    name: 'get_studio_link',
    description: '返回工作室/项目深链。',
    inputSchema: {
      type: 'object',
      properties: {
        drama_id: { type: 'number' },
        kind: { type: 'string', enum: ['project', 'studio', 'images'] },
      },
    },
  },
]

function asString(v: unknown) {
  return String(v ?? '').trim()
}

function asNumber(v: unknown): number | null {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

async function resolveUser(accessToken: string) {
  const auth = await resolveAuthUserDetailed(accessToken)
  if (!auth.ok) throw new Error(auth.reason === 'frozen' ? '账号已冻结' : '授权无效')
  return auth.user
}

function buildVideoBody(args: Record<string, unknown>) {
  const prompt = asString(args.prompt)
  const channelRaw = asString(args.channel)
  const studio = getStudioUnifiedUpstreamChannel()
  const channelId = channelRaw || studio.id
  const modelOverride = asString(args.model)
  const duration = asNumber(args.duration)
  const aspect = asString(args.aspect_ratio) || '9:16'
  const refs = Array.isArray(args.reference_image_urls)
    ? args.reference_image_urls.map(u => asString(u)).filter(Boolean)
    : []

  const body: Record<string, unknown> = { prompt, aspect_ratio: aspect }
  const dramaId = asNumber(args.drama_id)
  if (dramaId) body.drama_id = dramaId
  if (duration) body.duration = duration
  if (refs.length) {
    body.reference_image_urls = refs
    if (refs[0]) body.first_frame_url = refs[0]
  }

  if (channelId === '2' || (!channelRaw && studio.mode === 'official')) {
    body.official = true
    body.model = modelOverride || OFFICIAL_CHANNEL2_DEFAULT_MODEL
    body.resolution = asString(args.resolution) || OFFICIAL_CHANNEL2_LOCKED_RESOLUTION
  } else if (channelId === '10' || (!channelRaw && studio.mode === 'spark_hub')) {
    body.spark_hub = true
    body.model = modelOverride || SPARK_HUB_DEFAULT_VIDEO_MODEL
    body.resolution = asString(args.resolution) || SPARK_HUB_DEFAULT_RESOLUTION
  } else {
    body.jimeng = true
    body.provider = 'jimeng_web'
    body.model = modelOverride || JIMENG_DEFAULT_VIDEO_MODEL
    if (asString(args.resolution)) body.resolution = asString(args.resolution)
  }
  return body
}

async function uploadFromSource(
  accessToken: string,
  args: Record<string, unknown>,
): Promise<{ ok: boolean; message?: string; data?: any }> {
  const filename = asString(args.filename) || 'reference.png'
  let bytes: Uint8Array | null = null
  let name = filename

  const b64 = asString(args.image_base64)
  const url = asString(args.image_url)
  if (b64) {
    const cleaned = b64.replace(/^data:[^;]+;base64,/i, '')
    bytes = Buffer.from(cleaned, 'base64')
  } else if (url) {
    try {
      const resp = await fetch(url)
      if (!resp.ok) return { ok: false, message: `下载失败 HTTP ${resp.status}` }
      bytes = new Uint8Array(await resp.arrayBuffer())
      try {
        const pathName = new URL(url).pathname.split('/').pop() || ''
        if (pathName && /\.(png|jpe?g|webp|gif|mp4|mov|webm)$/i.test(pathName)) name = pathName
      } catch { /* ignore */ }
    } catch (err: any) {
      return { ok: false, message: `下载失败: ${err?.message || err}` }
    }
  } else {
    return { ok: false, message: '请提供 image_url 或 image_base64' }
  }
  if (!bytes?.length) return { ok: false, message: '文件内容为空' }

  const form = new FormData()
  form.append('file', new Blob([Buffer.from(bytes)]), name)
  const res = await internalApi(accessToken, 'POST', '/openapi/upload', undefined, { formData: form })
  if (!res.ok) {
    // fallback 旧上传
    const fallback = await internalApi(accessToken, 'POST', '/upload/image', undefined, { formData: form })
    if (!fallback.ok) return { ok: false, message: res.message || fallback.message || '上传失败' }
    const abs = mcpMediaUrl(fallback.data?.oss_url || fallback.data?.url || fallback.data?.path)
    return { ok: true, data: { url: abs || fallback.data?.url, ...fallback.data } }
  }
  return { ok: true, data: res.data }
}

export async function callMcpTool(
  accessToken: string,
  name: string,
  rawArgs: unknown,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  const args = (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs))
    ? rawArgs as Record<string, unknown>
    : {}

  const textResult = (data: unknown, isError = false) => ({
    content: [{ type: 'text' as const, text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }],
    ...(isError ? { isError: true } : {}),
  })

  try {
    switch (name) {
      case 'create_session': {
        const user = await resolveUser(accessToken)
        const data = await createOrContinueSession(user, {
          sessionId: asString(args.session_id || args.sessionId),
          message: asString(args.message),
        })
        return textResult({
          projectUuid: data.projectUuid,
          sessionId: data.sessionId,
          projectUrl: data.projectUrl,
        })
      }
      case 'query_session': {
        const user = await resolveUser(accessToken)
        const sessionId = asString(args.session_id || args.sessionId)
        if (!sessionId) return textResult({ error: 'session_id is required' }, true)
        const after = asNumber(args.after_seq ?? args.afterSeq) || 0
        const data = await querySession(user, sessionId, after)
        return textResult({
          messages: data.messages,
          projectUrl: data.projectUrl,
          projectUuid: data.projectUuid,
        })
      }
      case 'change_project': {
        const user = await resolveUser(accessToken)
        const data = changeProject(user)
        return textResult({
          projectUuid: data.projectUuid,
          projectUrl: data.projectUrl,
        })
      }
      case 'upload_file':
      case 'upload_reference': {
        const up = await uploadFromSource(accessToken, args)
        if (!up.ok) return textResult({ error: up.message }, true)
        return textResult({ url: up.data?.url || up.data?.absolute_url, ...up.data })
      }
      case 'list_session_results': {
        const user = await resolveUser(accessToken)
        const sessionId = asString(args.session_id || args.sessionId)
        if (!sessionId) return textResult({ error: 'session_id is required' }, true)
        return textResult(listSessionResultUrls(user, sessionId))
      }
      case 'list_projects': {
        const page = asNumber(args.page) || 1
        const pageSize = Math.min(asNumber(args.page_size) || 20, 50)
        const keyword = asString(args.keyword)
        const q = new URLSearchParams({ page: String(page), page_size: String(pageSize), lite: '1' })
        if (keyword) q.set('keyword', keyword)
        const res = await internalApi(accessToken, 'GET', `/dramas?${q}`)
        if (!res.ok) return textResult({ error: res.message }, true)
        return textResult({
          items: (res.data?.items || []).map((d: any) => ({ id: d.id, title: d.title, status: d.status })),
          pagination: res.data?.pagination,
        })
      }
      case 'create_project': {
        const title = asString(args.title)
        if (!title) return textResult({ error: 'title is required' }, true)
        const res = await internalApi(accessToken, 'POST', '/dramas', {
          title,
          description: asString(args.description) || undefined,
          genre: asString(args.genre) || undefined,
          style: asString(args.style) || 'realistic',
          total_episodes: 1,
        })
        if (!res.ok) return textResult({ error: res.message }, true)
        return textResult({
          id: res.data?.id,
          title: res.data?.title || title,
          studio_link: res.data?.id ? `${mcpPublicBaseUrl()}/drama/${res.data.id}` : null,
        })
      }
      case 'generate_video': {
        if (!asString(args.prompt)) return textResult({ error: 'prompt is required' }, true)
        const body = buildVideoBody(args)
        const res = await internalApi(accessToken, 'POST', '/videos', body)
        if (!res.ok) return textResult({ error: res.message, code: res.code }, true)
        return textResult({
          job_id: res.data?.id,
          type: 'video',
          status: res.data?.status || 'processing',
          hint: '可用 query_generation 或把指令发到 create_session',
        })
      }
      case 'generate_image': {
        if (!asString(args.prompt)) return textResult({ error: 'prompt is required' }, true)
        const refs = Array.isArray(args.reference_image_urls)
          ? args.reference_image_urls.map(u => asString(u)).filter(Boolean)
          : []
        const body: Record<string, unknown> = {
          prompt: asString(args.prompt),
          resolution: asString(args.resolution) || '1k',
        }
        const dramaId = asNumber(args.drama_id)
        if (dramaId) body.drama_id = dramaId
        if (refs.length) body.reference_images = refs
        const res = await internalApi(accessToken, 'POST', '/images', body)
        if (!res.ok) return textResult({ error: res.message, code: res.code }, true)
        const id = Array.isArray(res.data) ? res.data[0]?.id : res.data?.id
        return textResult({ job_id: id, type: 'image', status: 'processing' })
      }
      case 'query_generation': {
        const jobId = asNumber(args.job_id)
        if (!jobId) return textResult({ error: 'job_id is required' }, true)
        const type = asString(args.type) || 'video'
        const path = type === 'image' ? `/images/${jobId}` : `/videos/${jobId}`
        const res = await internalApi(accessToken, 'GET', path)
        if (!res.ok) return textResult({ error: res.message }, true)
        const row = res.data
        if (!row) return textResult({ error: '任务不存在' }, true)
        const media = type === 'image'
          ? mcpMediaUrl(row.oss_url || row.image_url || row.local_path || row.url)
          : mcpMediaUrl(row.local_path || row.video_url || row.minio_url || row.oss_url)
        return textResult({
          job_id: row.id,
          type,
          status: row.status,
          media_url: media,
          error_msg: row.error_msg || null,
          drama_id: row.drama_id ?? null,
        })
      }
      case 'get_studio_link': {
        const dramaId = asNumber(args.drama_id)
        const kind = asString(args.kind) || (dramaId ? 'project' : 'studio')
        const base = mcpPublicBaseUrl()
        let url = `${base}/videos/studio`
        if (kind === 'images') url = `${base}/images`
        else if (dramaId) url = `${base}/drama/${dramaId}`
        return textResult({ url, drama_id: dramaId, kind })
      }
      case 'get_account': {
        const me = await internalApi(accessToken, 'GET', '/auth/me')
        const bal = await internalApi(accessToken, 'GET', '/credits/balance')
        if (!me.ok && !bal.ok) return textResult({ error: me.message || bal.message }, true)
        return textResult({
          id: me.data?.id,
          username: me.data?.username,
          display_name: me.data?.display_name || me.data?.displayName,
          role: me.data?.role,
          credits_balance: bal.ok ? (bal.data?.balance ?? bal.data) : null,
        })
      }
      default:
        return textResult({ error: `Unknown tool: ${name}` }, true)
    }
  } catch (err: any) {
    return textResult({ error: err?.message || String(err) }, true)
  }
}
