/**
 * 通道4 图片：优先使用后台「设为当前」的即梦 Session。
 */
import { getJimengUserCredit, type JimengUserCredit } from './jimeng-web-client.js'
import {
  getActiveJimengSessionId,
  getJimengWebSession,
  listEnabledJimengWebSessions,
  type JimengWebSession,
} from './jimeng-web-session.js'
import { logTaskPayload, logTaskWarn } from '../utils/task-logger.js'

/** 当前号积分过低时告警阈值（仍会继续用当前号，除非完全查不到 Session） */
export const JIMENG_IMAGE_MIN_USABLE_CREDIT = 10

export type ResolveJimengImageSessionResult = {
  session: JimengWebSession
  source: 'override' | 'active' | 'active_fallback' | 'any_fallback'
  balance: number | null
  giftCredit: number | null
  candidatesChecked: number
}

function usableBalance(credit: JimengUserCredit | null): number | null {
  if (!credit) return null
  return Number(credit.totalCredit) || 0
}

export async function resolveJimengSessionForImageGeneration(opts: {
  preferredSessionId?: string | null
  minCredit?: number
}): Promise<ResolveJimengImageSessionResult> {
  const sessions = listEnabledJimengWebSessions()
  if (!sessions.length) {
    throw new Error('即梦通道4 Session 未配置或均已停用，请联系管理员')
  }

  const preferred = String(opts.preferredSessionId || '').trim()
  if (preferred) {
    const session = getJimengWebSession(preferred)
    if (!session) throw new Error('所选即梦 Session 不存在')
    if (session.disabled) throw new Error('所选即梦 Session 已停用')
    const credit = await getJimengUserCredit(session)
    return {
      session,
      source: 'override',
      balance: usableBalance(credit),
      giftCredit: credit?.giftCredit ?? null,
      candidatesChecked: 1,
    }
  }

  const minCredit = Math.max(1, Number(opts.minCredit) || JIMENG_IMAGE_MIN_USABLE_CREDIT)
  const activeId = getActiveJimengSessionId()
  const active = activeId
    ? (sessions.find(item => item.id === activeId) || getJimengWebSession(activeId))
    : null

  if (active && !active.disabled) {
    // 与 buildJimengCookie 一致：完整 Cookie 或 sessionId 均可；仅两者都空才拒
    if (!String(active.cookie || '').trim() && !String(active.sessionId || '').trim()) {
      throw new Error(
        `当前即梦号「${active.label || active.id}」缺少 Cookie/Session，请在通道4重新粘贴完整 Session/Cookie 后再试`,
      )
    }
    let balance: number | null = null
    let giftCredit: number | null = null
    try {
      const credit = await getJimengUserCredit(active)
      balance = usableBalance(credit)
      giftCredit = credit?.giftCredit ?? null
    } catch (err: any) {
      logTaskWarn('JimengImageBind', 'active-credit-query-failed', {
        sessionId: active.id,
        label: active.label,
        error: err?.message,
      })
    }
    if (balance != null && balance <= minCredit) {
      logTaskWarn('JimengImageBind', 'active-low-balance', {
        sessionId: active.id,
        label: active.label,
        balance,
        gift: giftCredit,
        minCredit,
      })
    }
    logTaskPayload('JimengImageBind', 'pick-active', {
      sessionId: active.id,
      label: active.label,
      balance,
      gift: giftCredit,
      minCredit,
    })
    return {
      session: active,
      source: 'active',
      balance,
      giftCredit,
      candidatesChecked: 1,
    }
  }

  const fallback = sessions[0]
  logTaskWarn('JimengImageBind', 'no-active-fallback-first', {
    sessionId: fallback.id,
    label: fallback.label,
  })
  let balance: number | null = null
  let giftCredit: number | null = null
  try {
    const credit = await getJimengUserCredit(fallback)
    balance = usableBalance(credit)
    giftCredit = credit?.giftCredit ?? null
  } catch {
    /* ignore */
  }
  return {
    session: fallback,
    source: 'any_fallback',
    balance,
    giftCredit,
    candidatesChecked: sessions.length,
  }
}
