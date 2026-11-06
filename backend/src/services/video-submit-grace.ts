import { db, schema } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { now } from '../utils/response.js'
import { logTaskProgress, logTaskWarn } from '../utils/task-logger.js'
import { resolveVideoTaskConfig } from './ai.js'
import type { AIConfig } from './adapters/types'

export const STUDIO_SUBMIT_GRACE_SECONDS = 15

const TERMINAL = new Set(['completed', 'failed', 'cancelled', 'canceled', 'expired'])

const graceTimers = new Map<number, ReturnType<typeof setTimeout>>()

type SubmitDispatcher = (id: number, config: AIConfig) => void

let dispatchSubmit: SubmitDispatcher | null = null

export function registerVideoSubmitGraceDispatcher(fn: SubmitDispatcher) {
  dispatchSubmit = fn
}

function isTerminalStatus(status?: string | null) {
  return TERMINAL.has(String(status || ''))
}

export function clearVideoSubmitGraceTimer(id: number) {
  const timer = graceTimers.get(id)
  if (timer) clearTimeout(timer)
  graceTimers.delete(id)
}

export function scheduleVideoSubmitGrace(id: number, submitAfterAt: string, config?: AIConfig) {
  clearVideoSubmitGraceTimer(id)
  const delayMs = Math.max(0, Date.parse(submitAfterAt) - Date.now())
  if (delayMs <= 0) {
    void flushVideoSubmitGrace(id, config)
    return
  }
  logTaskProgress('VideoTask', 'submit-grace-wait', { id, submitAfterAt, delayMs })
  const timer = setTimeout(() => {
    graceTimers.delete(id)
    void flushVideoSubmitGrace(id, config)
  }, delayMs)
  graceTimers.set(id, timer)
}

export async function flushVideoSubmitGrace(id: number, config?: AIConfig) {
  const [record] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, id)).all()
  if (!record || isTerminalStatus(record.status)) return
  if (record.taskId) return

  if (record.submitAfterAt && Date.parse(record.submitAfterAt) > Date.now()) {
    const cfg = config || resolveVideoTaskConfig(record)
    if (cfg) scheduleVideoSubmitGrace(id, record.submitAfterAt, cfg)
    return
  }

  db.update(schema.videoGenerations)
    .set({ submitAfterAt: null, updatedAt: now() })
    .where(eq(schema.videoGenerations.id, id))
    .run()

  const cfg = config || resolveVideoTaskConfig(record)
  if (!cfg || !dispatchSubmit) {
    logTaskWarn('VideoTask', 'submit-grace-flush-skipped', { id, hasConfig: !!cfg, hasDispatcher: !!dispatchSubmit })
    return
  }

  logTaskProgress('VideoTask', 'submit-grace-flush', { id, provider: cfg.provider })
  dispatchSubmit(id, cfg)
}

export function resumeVideoSubmitGraceTasks() {
  const rows = db.select().from(schema.videoGenerations).all()
    .filter(row => !row.taskId && row.submitAfterAt && !isTerminalStatus(row.status))
  for (const row of rows) {
    const cfg = resolveVideoTaskConfig(row)
    if (!cfg || !row.submitAfterAt) continue
    scheduleVideoSubmitGrace(row.id, row.submitAfterAt, cfg)
  }
}

export function abortVideoSubmitGrace(id: number) {
  clearVideoSubmitGraceTimer(id)
}
