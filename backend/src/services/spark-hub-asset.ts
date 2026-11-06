/**
 * 通道10 · 星火社区 Seedance 人像/素材提审
 * POST /task/seedance_asset_audit/submit
 * POST /task/seedance_asset_audit/status
 * Header: X-API-Key
 */
import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { logTaskError, logTaskProgress } from '../utils/task-logger.js'
import { isOssConfigured, resolveMediaUrlForExternalApi } from '../utils/oss-upload.js'
import {
  SPARK_HUB_ASSET_STATUS_PATH,
  SPARK_HUB_ASSET_SUBMIT_PATH,
  SPARK_HUB_DEFAULT_BASE_URL,
  isSparkHubProvider,
} from '../constants/spark-hub.js'
import { findSparkHubVideoConfig } from '../utils/spark-hub-video-options.js'
import { isPlaceholderApiKey } from '../utils/official-volcengine-video.js'
import {
  findCharacterOutfit,
  findCharacterOutfitCandidate,
} from '../utils/character-image-variants.js'
import { toAssetUri, normalizeAssetId } from '../constants/seedance-portrait.js'

export type SparkHubAssetStatus = 'pending' | 'processing' | 'active' | 'failed'

function resolveSparkHubApi(): { baseUrl: string; apiKey: string; configId: number | null; configName: string | null } {
  const config = findSparkHubVideoConfig()
  const apiKey = String(config?.apiKey || process.env.SHANGHAIOPC_AK || process.env.shanghaiopc_ak || '').trim()
  if (!apiKey || isPlaceholderApiKey(apiKey)) {
    throw new Error('通道10 API Key 未配置，请设置 SHANGHAIOPC_AK 或在「设置 → AI 配置」中填写星火 Key')
  }
  if (config && !isSparkHubProvider(config.provider)) {
    throw new Error('通道10 视频配置不正确')
  }
  return {
    baseUrl: String(config?.baseUrl || SPARK_HUB_DEFAULT_BASE_URL).trim().replace(/\/+$/, ''),
    apiKey,
    configId: config?.id ?? null,
    configName: String((config as any)?.name || (config as any)?.configName || '') || null,
  }
}

async function sparkHubRequest(
  method: 'GET' | 'POST',
  path: string,
  body?: Record<string, unknown>,
): Promise<any> {
  const { baseUrl, apiKey } = resolveSparkHubApi()
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`
  const resp = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-API-Key': apiKey,
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await resp.text()
  let json: any
  try {
    json = text ? JSON.parse(text) : {}
  } catch {
    throw new Error(`星火素材接口非 JSON 响应（HTTP ${resp.status}）：${text.slice(0, 200)}`)
  }
  const code = Number(json?.code)
  if (code && code !== 200) {
    throw new Error(String(json?.error || json?.message || `星火素材接口错误(${code})`))
  }
  if (!resp.ok) {
    throw new Error(String(json?.error || json?.message || `星火素材接口失败 HTTP ${resp.status}`))
  }
  return json?.data ?? json
}

async function resolvePublicImageUrl(localPath: string, dramaId?: number | null): Promise<string> {
  const raw = String(localPath || '').trim()
  if (/^https?:\/\//i.test(raw)) return raw
  if (/^asset:\/\//i.test(raw)) return raw

  const normalized = raw.startsWith('/static/')
    ? raw.slice(1)
    : raw.startsWith('static/')
      ? raw
      : `static/${raw.replace(/^\/+/, '')}`

  if (isOssConfigured()) {
    const ossUrl = await resolveMediaUrlForExternalApi(normalized, dramaId)
    if (ossUrl?.startsWith('http')) return ossUrl
  }
  throw new Error('通道10 提审需要公网图片 URL，请检查 OSS 配置')
}

function mapSparkStatus(raw?: string | null): SparkHubAssetStatus {
  const s = String(raw || '').trim().toLowerCase()
  if (s === 'active' || s === 'succeeded' || s === 'success' || s === 'completed') return 'active'
  if (s === 'failed' || s === 'failure' || s === 'error') return 'failed'
  if (s === 'pending' || s === 'processing' || s === 'running' || s === 'queued') return 'processing'
  return 'processing'
}

function extractAssetId(data: any): string | null {
  const id = String(data?.asset_id || data?.assetId || '').trim()
  if (id) return normalizeAssetId(id) || id.replace(/^asset:\/\//i, '')
  const url = String(data?.asset_url || data?.assetUrl || '').trim()
  if (/^asset:\/\//i.test(url)) return url.replace(/^asset:\/\//i, '')
  return null
}

function updatePrimarySparkFields(characterId: number, fields: {
  sparkHubAssetId?: string | null
  sparkHubAssetStatus?: string | null
}) {
  const patch: Record<string, unknown> = { updatedAt: now() }
  if (fields.sparkHubAssetId !== undefined) patch.sparkHubAssetId = fields.sparkHubAssetId
  if (fields.sparkHubAssetStatus !== undefined) patch.sparkHubAssetStatus = fields.sparkHubAssetStatus
  db.update(schema.characters).set(patch).where(eq(schema.characters.id, characterId)).run()
}

/** 造型/备选图：复用 seedance_* JSON 字段名空间的并行 spark_hub_* */
function patchOutfitSparkFields(
  characterId: number,
  outfitId: string,
  candidateId: string | null,
  fields: {
    spark_hub_asset_id?: string | null
    spark_hub_asset_status?: string | null
    spark_hub_certified_url?: string | null
  },
) {
  // 通过扩展 seedance 更新函数无法直接写 spark 字段；走 JSON 手工合并
  const [char] = db.select().from(schema.characters).where(eq(schema.characters.id, characterId)).all()
  if (!char) return
  let entries: any[] = []
  try {
    entries = char.referenceImages ? JSON.parse(char.referenceImages) : []
  } catch {
    entries = []
  }
  if (!Array.isArray(entries)) entries = []

  const next = entries.map((item) => {
    if (!item || item.kind !== 'outfit' || String(item.outfit_id) !== outfitId) return item
    if (candidateId) {
      const candidates = Array.isArray(item.candidates) ? item.candidates.map((c: any) => {
        if (String(c?.id) !== candidateId) return c
        return {
          ...c,
          ...(fields.spark_hub_asset_id !== undefined ? { spark_hub_asset_id: fields.spark_hub_asset_id } : {}),
          ...(fields.spark_hub_asset_status !== undefined ? { spark_hub_asset_status: fields.spark_hub_asset_status } : {}),
          ...(fields.spark_hub_certified_url !== undefined ? { spark_hub_certified_url: fields.spark_hub_certified_url } : {}),
        }
      }) : item.candidates
      const patched = { ...item, candidates }
      const cand = candidates?.find((c: any) => String(c?.id) === candidateId)
      if (cand && String(cand.url || '').replace(/^\/+/, '') === String(item.url || '').replace(/^\/+/, '')) {
        if (fields.spark_hub_asset_id !== undefined) patched.spark_hub_asset_id = fields.spark_hub_asset_id
        if (fields.spark_hub_asset_status !== undefined) patched.spark_hub_asset_status = fields.spark_hub_asset_status
        if (fields.spark_hub_certified_url !== undefined) patched.spark_hub_certified_url = fields.spark_hub_certified_url
      }
      return patched
    }
    return {
      ...item,
      ...(fields.spark_hub_asset_id !== undefined ? { spark_hub_asset_id: fields.spark_hub_asset_id } : {}),
      ...(fields.spark_hub_asset_status !== undefined ? { spark_hub_asset_status: fields.spark_hub_asset_status } : {}),
      ...(fields.spark_hub_certified_url !== undefined ? { spark_hub_certified_url: fields.spark_hub_certified_url } : {}),
    }
  })

  db.update(schema.characters).set({
    referenceImages: JSON.stringify(next),
    updatedAt: now(),
  }).where(eq(schema.characters.id, characterId)).run()
}

function readExistingSparkAsset(
  char: typeof schema.characters.$inferSelect,
  outfitId: string | null,
  candidateId: string | null,
): { imagePath: string | null; assetId: string | null; status: string } {
  if (outfitId && candidateId) {
    const candidate = findCharacterOutfitCandidate(char.referenceImages, outfitId, candidateId)
    return {
      imagePath: candidate?.url || null,
      assetId: String((candidate as any)?.spark_hub_asset_id || '').trim() || null,
      status: String((candidate as any)?.spark_hub_asset_status || '').toLowerCase(),
    }
  }
  if (outfitId) {
    const outfit = findCharacterOutfit(char.referenceImages, outfitId)
    const matched = (outfit?.candidates || []).find(c =>
      String(c.url || '').replace(/^\/+/, '') === String(outfit?.url || '').replace(/^\/+/, ''),
    )
    const src: any = matched || outfit
    return {
      imagePath: outfit?.url || null,
      assetId: String(src?.spark_hub_asset_id || '').trim() || null,
      status: String(src?.spark_hub_asset_status || '').toLowerCase(),
    }
  }
  return {
    imagePath: char.imageUrl || char.localPath || null,
    assetId: String(char.sparkHubAssetId || '').trim() || null,
    status: String(char.sparkHubAssetStatus || '').toLowerCase(),
  }
}

export async function syncCharacterSparkHubAsset(
  characterId: number,
  options?: { force?: boolean; outfitId?: string | null; candidateId?: string | null },
) {
  const [char] = db.select().from(schema.characters).where(eq(schema.characters.id, characterId)).all()
  if (!char) throw new Error('角色不存在')

  const outfitId = String(options?.outfitId || '').trim() || null
  const candidateId = String(options?.candidateId || '').trim() || null
  if (outfitId && !findCharacterOutfit(char.referenceImages, outfitId)) {
    throw new Error('服装造型不存在')
  }

  const existing = readExistingSparkAsset(char, outfitId, candidateId)
  if (!existing.imagePath) {
    throw new Error(outfitId ? '请先上传该造型图片' : '请先生成或上传角色立绘')
  }

  const resolvedCandidateId = candidateId
    || (outfitId
      ? ((findCharacterOutfit(char.referenceImages, outfitId)?.candidates || []).find(c =>
          String(c.url || '').replace(/^\/+/, '') === String(existing.imagePath || '').replace(/^\/+/, ''),
        )?.id || null)
      : null)

  if (!options?.force && existing.assetId && existing.status === 'active') {
    try {
      const st = await sparkHubRequest('POST', SPARK_HUB_ASSET_STATUS_PATH, { asset_id: existing.assetId })
      if (mapSparkStatus(st?.status) === 'active') {
        return {
          character: char,
          asset_id: existing.assetId,
          asset_uri: toAssetUri(existing.assetId) || `asset://${existing.assetId}`,
          group_id: null,
          status: 'active' as const,
          skipped: true,
          outfit_id: outfitId,
          candidate_id: resolvedCandidateId,
          provider: 'spark_hub' as const,
        }
      }
    } catch {
      // continue resubmit
    }
  }

  if (outfitId) {
    patchOutfitSparkFields(characterId, outfitId, resolvedCandidateId, {
      spark_hub_asset_status: 'processing',
    })
  } else {
    updatePrimarySparkFields(characterId, { sparkHubAssetStatus: 'processing' })
  }

  logTaskProgress('SparkHubAsset', 'sync-start', {
    characterId,
    outfitId,
    candidateId: resolvedCandidateId,
  })

  try {
    const imageUrl = await resolvePublicImageUrl(existing.imagePath, char.dramaId)
    const submitted = await sparkHubRequest('POST', SPARK_HUB_ASSET_SUBMIT_PATH, {
      url: imageUrl,
      AssetType: 'Image',
    })
    const assetId = extractAssetId(submitted)
    if (!assetId) throw new Error('星火提审未返回 asset_id')

    if (outfitId) {
      patchOutfitSparkFields(characterId, outfitId, resolvedCandidateId, {
        spark_hub_asset_id: assetId,
        spark_hub_asset_status: mapSparkStatus(submitted?.status),
        spark_hub_certified_url: existing.imagePath,
      })
    } else {
      updatePrimarySparkFields(characterId, {
        sparkHubAssetId: assetId,
        sparkHubAssetStatus: mapSparkStatus(submitted?.status),
      })
    }

    // poll until active/failed
    let finalStatus: SparkHubAssetStatus = mapSparkStatus(submitted?.status)
    let lastError = ''
    for (let i = 0; i < 60 && finalStatus === 'processing'; i++) {
      await new Promise(r => setTimeout(r, 3000))
      const st = await sparkHubRequest('POST', SPARK_HUB_ASSET_STATUS_PATH, { asset_id: assetId })
      finalStatus = mapSparkStatus(st?.status)
      lastError = String(st?.error || '')
      if (finalStatus === 'active' || finalStatus === 'failed') break
    }

    if (outfitId) {
      patchOutfitSparkFields(characterId, outfitId, resolvedCandidateId, {
        spark_hub_asset_status: finalStatus,
        spark_hub_certified_url: existing.imagePath,
      })
    } else {
      updatePrimarySparkFields(characterId, { sparkHubAssetStatus: finalStatus })
    }

    if (finalStatus === 'failed') {
      throw new Error(lastError || '星火人像审核未通过')
    }
    if (finalStatus !== 'active') {
      // still processing — return processing for frontend poll
      const [updated] = db.select().from(schema.characters).where(eq(schema.characters.id, characterId)).all()
      return {
        character: updated!,
        asset_id: assetId,
        asset_uri: toAssetUri(assetId) || `asset://${assetId}`,
        group_id: null,
        status: 'processing' as const,
        outfit_id: outfitId,
        candidate_id: resolvedCandidateId,
        provider: 'spark_hub' as const,
      }
    }

    const [updated] = db.select().from(schema.characters).where(eq(schema.characters.id, characterId)).all()
    logTaskProgress('SparkHubAsset', 'sync-done', { characterId, assetId })
    return {
      character: updated!,
      asset_id: assetId,
      asset_uri: toAssetUri(assetId) || `asset://${assetId}`,
      group_id: null,
      status: 'active' as const,
      outfit_id: outfitId,
      candidate_id: resolvedCandidateId,
      provider: 'spark_hub' as const,
    }
  } catch (err: any) {
    logTaskError('SparkHubAsset', 'sync-failed', { characterId, error: err.message })
    if (outfitId) {
      patchOutfitSparkFields(characterId, outfitId, resolvedCandidateId, {
        spark_hub_asset_status: 'failed',
      })
    } else {
      updatePrimarySparkFields(characterId, { sparkHubAssetStatus: 'failed' })
    }
    throw err
  }
}

export async function refreshCharacterSparkHubAssetStatus(
  characterId: number,
  options?: { outfitId?: string | null; candidateId?: string | null },
) {
  const [char] = db.select().from(schema.characters).where(eq(schema.characters.id, characterId)).all()
  if (!char) throw new Error('角色不存在')
  const outfitId = String(options?.outfitId || '').trim() || null
  const candidateId = String(options?.candidateId || '').trim() || null
  const existing = readExistingSparkAsset(char, outfitId, candidateId)
  if (!existing.assetId) {
    return {
      character: char,
      asset_id: null,
      asset_uri: null,
      status: null,
      provider: 'spark_hub' as const,
      outfit_id: outfitId,
      candidate_id: candidateId,
    }
  }

  const st = await sparkHubRequest('POST', SPARK_HUB_ASSET_STATUS_PATH, { asset_id: existing.assetId })
  const status = mapSparkStatus(st?.status)
  if (outfitId) {
    patchOutfitSparkFields(characterId, outfitId, candidateId, { spark_hub_asset_status: status })
  } else {
    updatePrimarySparkFields(characterId, { sparkHubAssetStatus: status })
  }
  const [updated] = db.select().from(schema.characters).where(eq(schema.characters.id, characterId)).all()
  return {
    character: updated!,
    asset_id: existing.assetId,
    asset_uri: toAssetUri(existing.assetId) || `asset://${existing.assetId}`,
    status,
    failed_reason: status === 'failed' ? String(st?.error || '审核未通过') : null,
    provider: 'spark_hub' as const,
    outfit_id: outfitId,
    candidate_id: candidateId,
  }
}

export async function cancelCharacterSparkHubAsset(
  characterId: number,
  options?: { outfitId?: string | null; candidateId?: string | null },
) {
  // 上游文档无删除接口：仅清空本站记录
  const [char] = db.select().from(schema.characters).where(eq(schema.characters.id, characterId)).all()
  if (!char) throw new Error('角色不存在')
  const outfitId = String(options?.outfitId || '').trim() || null
  const candidateId = String(options?.candidateId || '').trim() || null
  const existing = readExistingSparkAsset(char, outfitId, candidateId)
  if (outfitId) {
    patchOutfitSparkFields(characterId, outfitId, candidateId, {
      spark_hub_asset_id: null,
      spark_hub_asset_status: null,
      spark_hub_certified_url: null,
    })
  } else {
    updatePrimarySparkFields(characterId, {
      sparkHubAssetId: null,
      sparkHubAssetStatus: null,
    })
  }
  const [updated] = db.select().from(schema.characters).where(eq(schema.characters.id, characterId)).all()
  return {
    character: updated!,
    asset_id: null,
    deleted_asset_id: existing.assetId,
    status: null,
    provider: 'spark_hub' as const,
    outfit_id: outfitId,
    candidate_id: candidateId,
  }
}
