/**
 * 实战营作业系统自动检查（第 COURSE_AUTO_CHECK_FROM_DAY 天起）
 * 原则：只拦明显胡交；拿不准一律放行。不做人审门禁。
 */
import { eq, inArray } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { getActiveConfig, getTextProviderBaseUrl } from './ai.js'
import { logTaskProgress, logTaskWarn } from '../utils/task-logger.js'
import {
  COURSE_AUTO_CHECK_FROM_DAY,
  getCourseTask,
  type CourseTaskDef,
} from '../data/comic-course-curriculum.js'

export const COURSE_CHECK_ETA_MINUTES = 3

export type CourseAutoCheckVerdict = 'pass' | 'reject'

export type CourseAutoCheckResult = {
  verdict: CourseAutoCheckVerdict
  reason: string
  confidence: 'high' | 'medium' | 'low'
  model?: string
  raw?: string
}

function parseIdList(raw: unknown): number[] {
  if (Array.isArray(raw)) return raw.map(Number).filter((n) => Number.isFinite(n) && n > 0)
  try {
    const v = JSON.parse(String(raw || '[]'))
    return Array.isArray(v) ? v.map(Number).filter((n) => Number.isFinite(n) && n > 0) : []
  } catch {
    return []
  }
}

function parseMeta(raw: unknown): Record<string, unknown> {
  try {
    const v = JSON.parse(String(raw || '{}'))
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function buildTaskBrief(task: CourseTaskDef) {
  return [
    `标题：${task.title}`,
    `简介：${task.brief || ''}`,
    `要求摘录：${String(task.requirement || '').slice(0, 1200)}`,
    task.durationSec ? `建议时长：${task.durationSec}秒` : '',
  ].filter(Boolean).join('\n')
}

async function chatJson(system: string, user: string): Promise<{ text: string; model: string } | null> {
  const cfg = getActiveConfig('text')
  if (!cfg?.apiKey || !cfg.model) return null
  const base = getTextProviderBaseUrl(cfg).replace(/\/+$/, '')
  const url = `${base}/chat/completions`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0.1,
      max_tokens: 300,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`text api ${res.status}: ${body.slice(0, 200)}`)
  }
  const data: any = await res.json()
  const text = String(data?.choices?.[0]?.message?.content || '').trim()
  return { text, model: cfg.model }
}

async function judgeVideoRelevance(opts: {
  task: CourseTaskDef
  day: number
  prompts: string[]
  durations: number[]
}): Promise<CourseAutoCheckResult> {
  const promptBlob = opts.prompts.map((p, i) => `#${i + 1}（${opts.durations[i] || '?'}s）：${(p || '（无提示词）').slice(0, 500)}`).join('\n')
  const system = `你是漫剧实战营作业初检员。只判断学员提交的成片提示词/描述，是否与「本条作业」明显相关。
规则：
1. 只有「明显完全无关 / 空白乱交 / 明显另一部剧或另一练习」才 reject。
2. 刀法不完美、表演一般、略偏题但看得出在做本条 → pass。
3. 拿不准 → pass。
4. 只输出 JSON：{"verdict":"pass"|"reject","confidence":"high"|"medium"|"low","reason":"给学员看的一句中文，温和、可执行"}`

  const user = `课程日：第${opts.day}天
【本条作业】
${buildTaskBrief(opts.task)}

【学员提交的生成提示词】
${promptBlob || '（无）'}`

  try {
    const out = await chatJson(system, user)
    if (!out) {
      return {
        verdict: 'pass',
        reason: '系统检查暂不可用，已先计入进度；教练如有问题会再联系你。',
        confidence: 'low',
      }
    }
    const raw = out.text
    const m = raw.match(/\{[\s\S]*\}/)
    const parsed = m ? JSON.parse(m[0]) : null
    const verdict = parsed?.verdict === 'reject' ? 'reject' : 'pass'
    const confidence = ['high', 'medium', 'low'].includes(String(parsed?.confidence))
      ? String(parsed.confidence) as 'high' | 'medium' | 'low'
      : 'low'
    let reason = String(parsed?.reason || '').trim()
    if (!reason) {
      reason = verdict === 'reject'
        ? '这版和本条练习要点不太对应，请对照任务说明再交一版。'
        : '已通过系统检查。'
    }
    // 宁放过：非 high 置信度的 reject 一律放行
    if (verdict === 'reject' && confidence !== 'high') {
      return {
        verdict: 'pass',
        reason: '已通过系统检查。',
        confidence,
        model: out.model,
        raw,
      }
    }
    return {
      verdict,
      reason,
      confidence,
      model: out.model,
      raw,
    }
  } catch (err: any) {
    logTaskWarn('CourseAutoCheck', 'llm-failed', { message: err?.message || String(err) })
    return {
      verdict: 'pass',
      reason: '系统检查异常，已先计入进度。',
      confidence: 'low',
    }
  }
}

export async function runCourseHomeworkAutoCheck(submissionId: number): Promise<void> {
  const [sub] = db.select().from(schema.courseTaskSubmissions).where(
    eq(schema.courseTaskSubmissions.id, submissionId),
  ).all()
  if (!sub) return
  if (Number(sub.day) < COURSE_AUTO_CHECK_FROM_DAY) return
  if (String(sub.status) !== 'checking') return

  const task = getCourseTask(sub.day, sub.taskKey)
  if (!task) {
    finalizeCheck(sub, {
      verdict: 'pass',
      reason: '任务已更新，本次先计入进度。',
      confidence: 'low',
    })
    return
  }

  if (task.type !== 'video' && task.type !== 'image') {
    finalizeCheck(sub, {
      verdict: 'pass',
      reason: '已通过系统检查。',
      confidence: 'high',
    })
    return
  }

  const ids = parseIdList(sub.resourceIds)
  if (task.type === 'video') {
    const rows = ids.length
      ? db.select().from(schema.videoGenerations).where(inArray(schema.videoGenerations.id, ids)).all()
      : []
    const result = await judgeVideoRelevance({
      task,
      day: sub.day,
      prompts: rows.map((r) => String(r.prompt || '')),
      durations: rows.map((r) => Number(r.duration) || 0),
    })
    finalizeCheck(sub, result)
    return
  }

  const rows = ids.length
    ? db.select().from(schema.imageGenerations).where(inArray(schema.imageGenerations.id, ids)).all()
    : []
  const result = await judgeVideoRelevance({
    task,
    day: sub.day,
    prompts: rows.map((r) => String(r.prompt || '')),
    durations: rows.map(() => 0),
  })
  finalizeCheck(sub, result)
}

function finalizeCheck(
  sub: typeof schema.courseTaskSubmissions.$inferSelect,
  result: CourseAutoCheckResult,
) {
  const ts = now()
  const meta = parseMeta(sub.meta)
  meta.auto_check = {
    verdict: result.verdict,
    reason: result.reason,
    confidence: result.confidence,
    model: result.model || null,
    checked_at: ts,
    eta_minutes: COURSE_CHECK_ETA_MINUTES,
  }
  const passed = result.verdict === 'pass'
  db.update(schema.courseTaskSubmissions).set({
    status: passed ? 'passed' : 'needs_revision',
    reviewMatch: passed ? 'match' : 'mismatch',
    reviewNote: result.reason,
    reviewedBy: null,
    reviewedAt: ts,
    meta: JSON.stringify(meta),
    updatedAt: ts,
  }).where(eq(schema.courseTaskSubmissions.id, sub.id)).run()

  logTaskProgress('CourseAutoCheck', passed ? 'passed' : 'needs_revision', {
    submissionId: sub.id,
    day: sub.day,
    taskKey: sub.taskKey,
    confidence: result.confidence,
  })
}

/** 提交后异步触发；失败不抛给请求方 */
export function scheduleCourseHomeworkAutoCheck(submissionId: number) {
  setTimeout(() => {
    runCourseHomeworkAutoCheck(submissionId).catch((err) => {
      logTaskWarn('CourseAutoCheck', 'schedule-failed', {
        submissionId,
        message: err?.message || String(err),
      })
      try {
        const [sub] = db.select().from(schema.courseTaskSubmissions).where(
          eq(schema.courseTaskSubmissions.id, submissionId),
        ).all()
        if (sub && String(sub.status) === 'checking') {
          finalizeCheck(sub, {
            verdict: 'pass',
            reason: '系统检查超时，已先计入进度。',
            confidence: 'low',
          })
        }
      } catch {
        /* ignore */
      }
    })
  }, 50)
}

/** 读取时若 checking 过久，放行，避免卡进度 */
export function rescueStaleCheckingSubmission(sub: typeof schema.courseTaskSubmissions.$inferSelect) {
  if (String(sub.status) !== 'checking') return sub
  if (Number(sub.day) < COURSE_AUTO_CHECK_FROM_DAY) return sub
  const updated = Date.parse(String(sub.updatedAt || sub.submittedAt || ''))
  if (!Number.isFinite(updated)) return sub
  if (Date.now() - updated < COURSE_CHECK_ETA_MINUTES * 60 * 1000 * 2) return sub
  finalizeCheck(sub, {
    verdict: 'pass',
    reason: '系统检查较慢，已先计入进度。',
    confidence: 'low',
  })
  return db.select().from(schema.courseTaskSubmissions).where(
    eq(schema.courseTaskSubmissions.id, sub.id),
  ).all()[0] || sub
}

export function dayUsesAutoCheck(day: number) {
  return Number(day) >= COURSE_AUTO_CHECK_FROM_DAY
}

export function submissionCountsAsComplete(status: string, day: number) {
  const s = String(status || '')
  if (dayUsesAutoCheck(day)) {
    return s === 'passed' || s === 'submitted'
  }
  return s !== 'rejected' && s !== 'needs_revision' && s !== 'checking'
}
