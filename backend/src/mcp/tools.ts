import {
  JIMENG_SEEDREAM55_DEFAULT_RESOLUTION,
  JIMENG_STUDIO_IMAGE_MODEL_SEEDREAM_55,
} from '../constants/jimeng-web-image.js'
import {
  SPARK_HUB_AGENT_ASPECT_RATIOS,
} from '../constants/spark-hub.js'

const MCP_DEFAULT_IMAGE_MODEL = JIMENG_STUDIO_IMAGE_MODEL_SEEDREAM_55
const MCP_DEFAULT_IMAGE_RESOLUTION = JIMENG_SEEDREAM55_DEFAULT_RESOLUTION
import { resolveAuthUserDetailed } from '../middleware/auth.js'
import {
  changeProject,
  createOrContinueSession,
  listSessionResultUrls,
  querySession,
} from '../services/agent-im.js'
import {
  applyMcpVideoLock,
  getMcpVideoUpstreamChannel,
  MCP_LOCKED_VIDEO_MODEL,
  MCP_LOCKED_VIDEO_RESOLUTION,
} from '../constants/mcp-video.js'
import {
  classifyRemakePipeline,
  MID_REMAKE_MAX_SEC,
  remakeNoteLooksLikeCreativeRemake,
} from '../services/viral-remake.js'
import {
  draftRemakeScriptPrompt,
  type RemakeDraft,
} from '../services/agent-im-remake.js'
import { remakeDefaultModelForPipeline } from '../services/remake-upstream.js'
import { enforceCharacterFourViewPrompt } from '../services/agent-im-assets.js'
import { sanitizeUserFacingProviderError } from '../utils/provider-error-sanitize.js'
import {
  attachRechargeOffer,
  createMcpWechatRecharge,
  getMcpRechargeOrderForUser,
  isInsufficientCreditsMessage,
  listMcpRechargePackages,
} from '../services/mcp-recharge.js'
import { refreshPaymentOrder } from '../services/payment-orders.js'
import { internalApi, mcpMediaUrl, mcpPublicBaseUrl } from './internal-client.js'
import fs from 'fs'
import { getAbsolutePath } from '../utils/storage.js'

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
    description:
      '上传参考图/视频。优先 image_base64（本机已下载的文件读成 base64）；也可用公网 image_url。禁止传本地盘路径（C:\\… / /tmp/…）。返回可放入 create_session 的 url。',
    inputSchema: {
      type: 'object',
      properties: {
        image_url: { type: 'string', description: '公网图片/视频 URL（非本地路径；抖音 CDN 会带 UA 拉取）' },
        image_base64: { type: 'string', description: '本机文件转 base64（可带 data:video/mp4;base64,）— 本机优先推荐' },
        filename: { type: 'string', description: '可选文件名，如 source.mp4' },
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
    name: 'list_recharge_packages',
    description: '列出当前账号可见的积分充值档位（微信扫码）。积分不足时先调这个再 create_recharge_order。',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'create_recharge_order',
    description:
      '创建微信扫码充值订单并返回二维码图。积分不足时必须调用：把 qr_image_url / MCP image 展示给用户扫码；可用 query_recharge_order 查到账。不传 package_id 则选可见最便宜档。',
    inputSchema: {
      type: 'object',
      properties: {
        package_id: { type: 'string', description: '如 p200 / p980；可空' },
      },
    },
  },
  {
    name: 'query_recharge_order',
    description: '查询充值订单是否已支付到账。',
    inputSchema: {
      type: 'object',
      properties: {
        order_id: { type: 'number' },
      },
      required: ['order_id'],
    },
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
    description:
      '普通文生/图生视频（高级）。日常请用 create_session。硬锁通道4 · S 2.5 Flash · 480p（传入 model/resolution/channel 一律忽略）。禁止在抖音复刻失败后用本工具顶替复刻/换通道交差。aspect_ratio 必填（仅 9:16 / 16:9）。',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string' },
        drama_id: { type: 'number' },
        channel: {
          type: 'string',
          enum: ['4'],
          description: '忽略；MCP 固定通道4',
        },
        model: {
          type: 'string',
          description: `忽略；固定 ${MCP_LOCKED_VIDEO_MODEL}（S 2.5 Flash）`,
        },
        duration: { type: 'number' },
        aspect_ratio: {
          type: 'string',
          description: '必填。仅 9:16 竖屏 / 16:9 横屏',
          enum: [...SPARK_HUB_AGENT_ASPECT_RATIOS],
        },
        resolution: {
          type: 'string',
          description: `忽略；固定 ${MCP_LOCKED_VIDEO_RESOLUTION}`,
        },
        reference_image_urls: { type: 'array', items: { type: 'string' } },
      },
      required: ['prompt', 'aspect_ratio'],
    },
  },
  {
    name: 'generate_image',
    description:
      '影光工场图片任务（高级）。日常人物/场景资产请用 create_session 说「先出资产图」。角色/定妆/换演参考会强制改成 16:9 白底四视图，禁止单人肖像。默认 seedream 5.5 · 1.5k。禁止改用 WorkBuddy 自带图片生成。',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string' },
        drama_id: { type: 'number' },
        model: {
          type: 'string',
          description: '默认 seedream-5.5；可改 Image 2 / Image 2.6 等平台已开模型',
        },
        resolution: {
          type: 'string',
          description: 'seedream 5.5 默认 1.5k，可选 2k',
        },
        aspect_ratio: { type: 'string', description: '角色四视图强制 16:9；其它如 9:16 / 1:1' },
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
  {
    name: 'resolve_douyin_video',
    description:
      '解析抖音分享链接为无水印直链（不下片）。返回 download_url + download_headers。优先 upload_file({ image_url: download_url }) 或 prepare({ url: download_url }) 服务器拉高清；禁止为本机 base64 把参考片压到短边<480。≤30s 单段；>30s 本机 -c copy 切多段后逐段 Flash·480p，再剪映 Skill 拼。禁止分享页直下。',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: '抖音分享链接（v.douyin.com / www.douyin.com）' },
      },
      required: ['url'],
    },
  },
  {
    name: 'prepare_douyin_remake',
    description:
      '准备复刻原片。优先 video_path（本机≤30s 段 upload 后的 static/…）。固定后续 S2.5 Flash·480p。pipeline=mid_ref(≤30s) / long_prompt(>30s 须本机多段，勿整片 generate)。',
    inputSchema: {
      type: 'object',
      properties: {
        video_path: {
          type: 'string',
          description: '已上传的单段原片 static/…（每段必须 ≤30s）',
        },
        url: { type: 'string', description: '抖音分享链接（无本机片时的服务器代下兜底；>30s 仍须本机切段）' },
        title: { type: 'string', description: '可选标题' },
      },
    },
  },
  {
    name: 'generate_douyin_remake',
    description:
      '提交单段复刻（每段≤30s）。固定 S2.5 Flash·480p。须先不带 script_confirmed 拿剧本草稿，确认后再带 script_prompt+script_confirmed=true 提交。>30s 整片会返回 needs_local_segments：本机切多段逐段复刻，完成后调剪映 Skill 拼接。禁止 Fast。',
    inputSchema: {
      type: 'object',
      properties: {
        video_path: { type: 'string', description: '单段 ≤30s 的 static/…' },
        image_paths: {
          type: 'array',
          items: { type: 'string' },
          description: '至少 1 张换演参考图（static/...）',
        },
        user_note: { type: 'string', description: '替换说明，如「图1换女主」' },
        duration_sec: { type: 'number', description: '本段时长（≤30）' },
        title: { type: 'string', description: '可选标题，用于拟剧本' },
        plot_summary: { type: 'string', description: '可选剧情摘要' },
        local_dialogue: {
          type: 'string',
          description:
            '本机对白说明。默认用时间轴差分：如「约2s：原「…」→「…」；未列出跟@视频1原声」。仅用户要求整段换台词时才交全量逐句表。禁止服务端百炼、禁止臆造漏句。',
        },
        script_prompt: {
          type: 'string',
          description: '确认后的出片剧本。默认含【对白改口·按秒】；整段换词时含全量对白表。',
        },
        script_confirmed: {
          type: 'boolean',
          description: '须 true 才真正提交；首次调用不传以获取剧本草稿',
        },
        allow_trim: {
          type: 'boolean',
          description: '用户明确同意截断时才传 true（超长应本机切段，不要靠截断）',
        },
        model: { type: 'string', description: '忽略；复刻固定 S 2.5 Flash' },
        resolution: { type: 'string', description: '忽略；复刻固定 480p' },
      },
      required: ['video_path', 'image_paths'],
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
  const duration = asNumber(args.duration)
  const aspect = asString(args.aspect_ratio)
  const refs = Array.isArray(args.reference_image_urls)
    ? args.reference_image_urls.map(u => asString(u)).filter(Boolean)
    : []

  // MCP 硬锁：通道4 · S 2.5 Flash · 480p（忽略 channel/model/resolution）
  const body: Record<string, unknown> = { prompt }
  applyMcpVideoLock(body)
  if (aspect) body.aspect_ratio = aspect
  else body.aspect_ratio = '9:16'
  const dramaId = asNumber(args.drama_id)
  if (dramaId) body.drama_id = dramaId
  if (duration) body.duration = duration
  if (refs.length) {
    body.reference_image_urls = refs
    if (refs[0]) body.first_frame_url = refs[0]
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
    // 本地盘符/绝对路径不能当 image_url；须本机读成 image_base64
    if (/^[a-zA-Z]:[\\/]/.test(url) || url.startsWith('file:') || /^\/(?:Users|home|tmp|var|opt)\b/.test(url)) {
      return {
        ok: false,
        message: 'upload_file 不支持本地路径。本机已下载的文件请转 image_base64（可带 data:video/mp4;base64,）再上传',
      }
    }
    try {
      // 抖音 CDN 常需 UA/Referer；公网直链兜底时也带上，避免 403
      const { viralDownloadHeaders } = await import('../services/viral-remake.js')
      const resp = await fetch(url, {
        method: 'GET',
        headers: viralDownloadHeaders(),
        redirect: 'follow',
        signal: AbortSignal.timeout(120_000),
      })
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

type McpContent =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string }

export async function callMcpTool(
  accessToken: string,
  name: string,
  rawArgs: unknown,
): Promise<{ content: McpContent[]; isError?: boolean }> {
  const args = (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs))
    ? rawArgs as Record<string, unknown>
    : {}

  const textResult = (data: unknown, isError = false, extra: McpContent[] = []) => ({
    content: [
      { type: 'text' as const, text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) },
      ...extra,
    ],
    ...(isError ? { isError: true } : {}),
  })

  const qrImageContent = (qrPath?: string | null): McpContent[] => {
    const rel = String(qrPath || '').trim().replace(/^\/+/, '')
    if (!rel) return []
    try {
      const abs = getAbsolutePath(rel)
      if (!fs.existsSync(abs)) return []
      const data = fs.readFileSync(abs).toString('base64')
      return [{ type: 'image', data, mimeType: 'image/png' }]
    } catch {
      return []
    }
  }

  const withRechargeIfNeeded = async (
    accessTokenInner: string,
    res: { ok: boolean; code?: number; message?: string; data: any },
    payload: Record<string, unknown>,
  ) => {
    if (res.ok || !isInsufficientCreditsMessage(res.message, res.code)) {
      return textResult(payload, !res.ok)
    }
    try {
      const user = await resolveUser(accessTokenInner)
      const offer = await attachRechargeOffer({
        userId: user.id,
        role: user.role,
        message: res.message,
        code: res.code,
      })
      return textResult(
        { ...payload, recharge: offer },
        true,
        qrImageContent(offer?.order?.qr_image_path),
      )
    } catch {
      return textResult(payload, true)
    }
  }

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
        const aspect = asString(args.aspect_ratio)
        if (!aspect) {
          return textResult({
            error: '请先选择画幅 aspect_ratio',
            options: [...SPARK_HUB_AGENT_ASPECT_RATIOS],
            hint: '仅支持 9:16 / 16:9；也可改走 create_session 用自然语言说明',
          }, true)
        }
        if (!(SPARK_HUB_AGENT_ASPECT_RATIOS as readonly string[]).includes(aspect)) {
          return textResult({
            error: '画幅仅支持 9:16 或 16:9',
            options: [...SPARK_HUB_AGENT_ASPECT_RATIOS],
          }, true)
        }
        const body = buildVideoBody(args)
        const res = await internalApi(accessToken, 'POST', '/videos', body)
        if (!res.ok) {
          return withRechargeIfNeeded(accessToken, res, { error: res.message, code: res.code })
        }
        return textResult({
          job_id: res.data?.id,
          type: 'video',
          status: res.data?.status || 'processing',
          model: MCP_LOCKED_VIDEO_MODEL,
          resolution: MCP_LOCKED_VIDEO_RESOLUTION,
          channel: getMcpVideoUpstreamChannel().id,
          hint: '已硬锁通道4 · S 2.5 Flash · 480p；可用 query_generation 轮询',
        })
      }
      case 'generate_image': {
        if (!asString(args.prompt)) return textResult({ error: 'prompt is required' }, true)
        const refs = Array.isArray(args.reference_image_urls)
          ? args.reference_image_urls.map(u => asString(u)).filter(Boolean)
          : []
        const sceneId = asNumber(args.scene_id)
        const forced = enforceCharacterFourViewPrompt(asString(args.prompt), {
          sceneId: sceneId || null,
          imageType: asString(args.image_type) || null,
        })
        const body: Record<string, unknown> = {
          prompt: forced.prompt,
          model: asString(args.model) || MCP_DEFAULT_IMAGE_MODEL,
          resolution: asString(args.resolution) || MCP_DEFAULT_IMAGE_RESOLUTION,
        }
        const aspect = asString(args.aspect_ratio) || forced.aspect_ratio || ''
        if (aspect) body.aspect_ratio = aspect
        const dramaId = asNumber(args.drama_id)
        if (dramaId) body.drama_id = dramaId
        if (sceneId) body.scene_id = sceneId
        if (refs.length) body.reference_images = refs
        const res = await internalApi(accessToken, 'POST', '/images', body)
        if (!res.ok) {
          return withRechargeIfNeeded(accessToken, res, { error: res.message, code: res.code })
        }
        const id = Array.isArray(res.data) ? res.data[0]?.id : res.data?.id
        return textResult({
          job_id: id,
          type: 'image',
          status: 'processing',
          model: body.model,
          resolution: body.resolution,
          aspect_ratio: body.aspect_ratio || null,
          four_view_enforced: forced.enforced,
          hint: forced.enforced
            ? '已强制改为 16:9 白底四视图；请用 query_generation 轮询，勿改用 WorkBuddy 自带生图'
            : undefined,
        })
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
        const status = String(row.status || '')
        const rawErr = String(row.error_msg || row.errorMsg || '').trim()
        const errorMsg = rawErr
          ? sanitizeUserFacingProviderError(rawErr, { medium: type === 'image' ? 'image' : 'video' })
          : null
        const failed = /fail|error|取消|cancel/i.test(status)
        return textResult({
          job_id: row.id,
          type,
          status,
          media_url: media,
          error_msg: errorMsg,
          // 显式失败原因（已去即梦等品牌词），避免 Agent 忽略或瞎猜
          failure_reason: failed ? (errorMsg || `任务状态为 ${status}，未返回详细原因`) : null,
          hint: failed
            ? `生成失败：${errorMsg || status}。请把 failure_reason 原样告诉用户（勿提即梦等品牌）；禁止瞎猜；禁止改用 generate_video / 通用通道。同一任务线自动重试最多 1 次，仍失败须问用户同意再提交。`
            : /complet|success|done|完成/i.test(status)
              ? '已完成：把 media_url 交给用户。若你不满意，同一段最多自动重提 1 次；第 2 次仍不满意必须停下来问用户是否重提，禁止连环提交烧积分。'
              : undefined,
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
      case 'list_recharge_packages': {
        const user = await resolveUser(accessToken)
        return textResult({
          items: listMcpRechargePackages(user.id, user.role),
          recharge_page_url: `${mcpPublicBaseUrl()}/recharge`,
          hint: '选档后调 create_recharge_order({ package_id })；不传则默认最便宜可见档。',
        })
      }
      case 'create_recharge_order': {
        const user = await resolveUser(accessToken)
        try {
          const order = await createMcpWechatRecharge({
            userId: user.id,
            role: user.role,
            packageId: asString(args.package_id) || null,
          })
          return textResult(order, false, qrImageContent(order.qr_image_path))
        } catch (err: any) {
          return textResult({
            error: err?.message || '创建充值订单失败',
            recharge_page_url: `${mcpPublicBaseUrl()}/recharge`,
          }, true)
        }
      }
      case 'query_recharge_order': {
        const user = await resolveUser(accessToken)
        const orderId = asNumber(args.order_id)
        if (!orderId) return textResult({ error: 'order_id is required' }, true)
        try {
          const refreshed = await refreshPaymentOrder(orderId, user.id)
          const local = getMcpRechargeOrderForUser(orderId, user.id)
          return textResult({
            ...(local || refreshed),
            paid: String((local || refreshed)?.status || '') === 'paid',
            hint: String((local || refreshed)?.status || '') === 'paid'
              ? '已到账，可继续出片。'
              : '未支付或处理中；请让用户继续扫码，稍后重试本工具。',
          })
        } catch (err: any) {
          return textResult({ error: err?.message || '查询失败' }, true)
        }
      }
      case 'resolve_douyin_video': {
        const url = asString(args.url)
        if (!url) return textResult({ error: 'url（抖音分享链接）必填' }, true)
        const res = await internalApi(accessToken, 'POST', '/viral-remake/resolve', { url })
        if (!res.ok) return textResult({ error: res.message }, true)
        return textResult({
          download_url: res.data?.download_url,
          download_headers: res.data?.download_headers,
          title: res.data?.title,
          author_name: res.data?.author_name || null,
          cover_url: res.data?.cover_url || null,
          hint: res.data?.hint
            || '优先 upload_file({ image_url: download_url })→prepare(video_path)；或 prepare({ url: download_url })。禁止压成 360p 再 base64',
        })
      }
      case 'prepare_douyin_remake': {
        const videoPathArg = asString(args.video_path).replace(/^\/+/, '')
        const url = asString(args.url)
        const title = asString(args.title)
        const body: Record<string, unknown> = {}
        if (title) body.title = title
        if (videoPathArg) {
          const vp = videoPathArg.startsWith('static/') ? videoPathArg : `static/${videoPathArg}`
          body.video_path = vp
        } else if (url) {
          body.url = url
        } else {
          return textResult({
            error: '需要 video_path（推荐：resolve_douyin_video→本机下→upload_file）或 url（服务器代下兜底）',
          }, true)
        }
        const res = await internalApi(accessToken, 'POST', '/viral-remake/prepare', body)
        if (!res.ok) return textResult({ error: res.message }, true)
        const pipeline = String(res.data?.pipeline || classifyRemakePipeline(res.data?.duration_sec))
        const clipPath = res.data?.segments?.[0]?.path || res.data?.source_path
        let suggestedModel = ''
        try {
          suggestedModel = remakeDefaultModelForPipeline(pipeline as any)
        } catch (e: any) {
          return textResult({ error: e?.message || '复刻需要 S 2.5 Flash 通道' }, true)
        }
        const dur = Number(res.data?.duration_sec) || 0
        const segCount = Math.max(1, Math.ceil(dur / MID_REMAKE_MAX_SEC - 1e-6))
        return textResult({
          title: res.data?.title,
          duration_sec: res.data?.duration_sec,
          pipeline,
          suggested_model: suggestedModel,
          suggested_resolution: '480p',
          segment_max_sec: MID_REMAKE_MAX_SEC,
          mode_hint: res.data?.mode_hint || '',
          source_path: res.data?.source_path,
          video_path: clipPath,
          cover_url: res.data?.cover_url || null,
          prepared_via: videoPathArg ? 'local_upload' : 'server_download',
          needs_local_segments: pipeline === 'long_prompt',
          hint: pipeline === 'long_prompt'
            ? `原片约 ${Math.round(dur)}s：请本机裁成约 ${segCount} 段（每段≤${MID_REMAKE_MAX_SEC}s），逐段 upload+prepare+generate（固定 S2.5 Flash·480p）；全部成功后调用本机剪映 Skill 拼接。不要整片 generate，不要用 Fast。`
            : `单段≤${MID_REMAKE_MAX_SEC}s：先 generate（不传 script_confirmed）拿剧本草稿确认，再 script_confirmed + S2.5 Flash·480p 提交。`,
        })
      }
      case 'generate_douyin_remake': {
        const videoPath = asString(args.video_path)
        const imagePaths = Array.isArray(args.image_paths)
          ? args.image_paths.map((p) => asString(p)).filter(Boolean)
          : []
        if (!videoPath) return textResult({ error: 'video_path is required' }, true)
        if (!imagePaths.length) return textResult({ error: '至少需要一张换演参考图 image_paths' }, true)
        const duration = asNumber(args.duration_sec)
        const allowTrim = args.allow_trim === true || args.allow_trim === 1 || args.allow_trim === '1'
        const scriptConfirmed = args.script_confirmed === true || args.script_confirmed === 1 || args.script_confirmed === '1'
        const sourcePath = videoPath.replace(/^\/+/, '').startsWith('static/')
          ? videoPath.replace(/^\/+/, '')
          : `static/${videoPath.replace(/^\/+/, '')}`
        const pipeline = duration != null
          ? classifyRemakePipeline(duration)
          : 'mid_ref'

        if (pipeline === 'long_prompt' && !allowTrim) {
          const dur = Number(duration) || 0
          const segCount = Math.max(2, Math.ceil(dur / MID_REMAKE_MAX_SEC - 1e-6))
          return textResult({
            pipeline: 'long_prompt',
            needs_local_segments: true,
            segment_max_sec: MID_REMAKE_MAX_SEC,
            suggested_segments: segCount,
            suggested_model: remakeDefaultModelForPipeline('mid_ref'),
            suggested_resolution: '480p',
            duration_sec: duration,
            hint:
              `原片约 ${Math.round(dur)}s > ${MID_REMAKE_MAX_SEC}s。请本机 ffmpeg 切成约 ${segCount} 段（每段最长 ${MID_REMAKE_MAX_SEC}s），`
              + '逐段 upload_file → prepare_douyin_remake(video_path) → generate_douyin_remake（固定 S2.5 Flash·480p，每段先剧本确认）。'
              + '全部成片下载后，调用本机剪映 Skill 按时间顺序拼接。禁止整片提交，禁止 S2.0 Fast。',
          })
        }

        if (!scriptConfirmed) {
          const draft: RemakeDraft = {
            source_path: sourcePath,
            source_url: `/${sourcePath}`,
            title: asString(args.title) || '抖音复刻',
            duration_sec: Number(duration) || MID_REMAKE_MAX_SEC,
            plot_summary: asString(args.plot_summary) || undefined,
            pipeline: 'mid_ref',
            model: remakeDefaultModelForPipeline('mid_ref'),
          }
          const userNote = asString(args.user_note)
          const localDialogue = asString(args.local_dialogue).trim()
          const fullRewrite = /整段换台词|不要原片.*台词|全部改成|逐句重写|全量对白/.test(
            [userNote, localDialogue, asString(args.script_prompt)].join('\n'),
          )
          if (localDialogue) {
            draft.dialogue_lock = fullRewrite
              ? `【对白原文锁·本机全量】${localDialogue}`
              : `【对白改口·按秒】未列出的句子一律跟@视频1原声，禁止另编。\n${localDialogue}`
          }
          // 对白由 WorkBuddy 本机核对；默认时间轴差分，不跑服务端百炼
          const script = asString(args.script_prompt)
            || draftRemakeScriptPrompt({ draft, userNote })
          const hasLocalDial = /对白改口|对白原文锁|本机听写|约\s*\d+(\.\d+)?\s*s|原「|→「|1[\.\)、]/.test(script)
            || localDialogue.length >= 6
          const creative = remakeNoteLooksLikeCreativeRemake(
            [userNote, draft.plot_summary, script].filter(Boolean).join('\n'),
          )
          return textResult({
            pipeline: 'mid_ref',
            needs_script_confirm: true,
            creative_remake: creative,
            dialogue_mode: fullRewrite ? 'full_rewrite' : 'timed_patch',
            needs_local_dialogue: !hasLocalDial,
            dialogue_lock: draft.dialogue_lock || null,
            script_prompt: script,
            suggested_model: draft.model,
            suggested_resolution: '480p',
            duration_sec: draft.duration_sec,
            hint: hasLocalDial
              ? (fullRewrite
                ? '全量换词模式：确认后原样回传 script_prompt；须含全部对白含收束句，禁止漏句。'
                : '默认按秒改口：确认后原样回传 script_prompt；未列出的台词跟@视频1原声，禁止再写一套残缺白名单。')
              : '请本机听参考片后写入 local_dialogue：默认「约Xs：原「…」→「…」」只列要改的口；仅用户要整段换台词时才交全量表。禁止臆造、禁止等百炼。',
          })
        }

        const confirmNote = asString(args.script_prompt)
          || asString(args.user_note)
          || '按参考图替换原片人物'
        const localDialogueSubmit = asString(args.local_dialogue).trim()
        const fullRewriteSubmit = /整段换台词|不要原片.*台词|全部改成|逐句重写|全量对白|对白原文锁·本机全量/.test(
          [confirmNote, localDialogueSubmit].join('\n'),
        )
        const submitNote = localDialogueSubmit
          ? [
              fullRewriteSubmit
                ? '【对白原文锁·本机全量·最高优先级】下列对白必须完整说出，禁止漏句、删笑点、另编收束句；仅可替换职业/称谓关键词。'
                : '【对白改口·按秒·最高优先级】仅下列时刻改口；未列出的句子一律跟@视频1原声与口型节奏，禁止另编、禁止用残缺白名单覆盖全片。',
              localDialogueSubmit,
              `【换演/用户说明·不得覆盖上方对白规则】\n${confirmNote}`,
            ].join('\n').slice(0, 6000)
          : confirmNote
        const body: Record<string, unknown> = {
          video_path: sourcePath,
          image_paths: imagePaths.map((p) => p.replace(/^\/+/, '')),
          user_note: submitNote,
          model: remakeDefaultModelForPipeline('mid_ref'),
          resolution: '480p',
        }
        if (duration) body.duration_sec = duration
        if (allowTrim) body.allow_trim = true
        const res = await internalApi(accessToken, 'POST', '/viral-remake/generate', body)
        if (!res.ok) {
          return withRechargeIfNeeded(accessToken, res, {
            error: res.message,
            code: res.code,
            hint: '单段须≤30s；固定 S2.5 Flash·480p。超长请本机切段。禁止 Fast。失败时禁止改用 generate_video / 通用通道。积分不足时展示 recharge.order.qr_image_url。',
          })
        }
        return textResult({
          pipeline: 'mid_ref',
          job_id: res.data?.id,
          type: 'video',
          status: res.data?.status || 'processing',
          duration_sec: res.data?.duration_sec,
          credit_cost: res.data?.credit_cost,
          model: body.model,
          resolution: '480p',
          hint:
            'query_generation 轮询本段；失败则原样转述 failure_reason，禁止换通用通道。'
            + '成片不满意：同一段最多自动重提 1 次；再不行必须问用户同意后才能再 generate。多段成功后再剪映 Skill 拼接。',
        })
      }
      default:
        return textResult({ error: `Unknown tool: ${name}` }, true)
    }
  } catch (err: any) {
    return textResult({ error: err?.message || String(err) }, true)
  }
}
