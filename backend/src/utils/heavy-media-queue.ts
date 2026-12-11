/**
 * 重媒体任务内部队列（复刻下载/切段、大视频 OSS 上传等）
 * 小内存机器上串行执行，避免并发尖峰把整机打挂。
 *
 * 支持同异步嵌套：已在队列槽内时直接执行，避免 remake→OSS 死锁。
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { logTaskProgress } from './task-logger.js'

export type HeavyMediaKind = 'remake' | 'oss_upload' | 'download'

/** 全局重任务并发（可用 HEAVY_MEDIA_CONCURRENCY 覆盖；默认 2） */
const HEAVY_MEDIA_LIMIT = Math.max(1, Number(process.env.HEAVY_MEDIA_CONCURRENCY || 2) || 2)

type Waiter = {
  kind: HeavyMediaKind
  label: string
  resolve: () => void
}

const als = new AsyncLocalStorage<boolean>()
let active = 0
const waiters: Waiter[] = []

export function getHeavyMediaQueueSnapshot() {
  return {
    active,
    waiting: waiters.length,
    limit: HEAVY_MEDIA_LIMIT,
    kinds_waiting: waiters.reduce<Record<string, number>>((acc, w) => {
      acc[w.kind] = (acc[w.kind] || 0) + 1
      return acc
    }, {}),
  }
}

function tryWake() {
  while (active < HEAVY_MEDIA_LIMIT && waiters.length) {
    const next = waiters.shift()
    if (!next) break
    active += 1
    next.resolve()
  }
}

/**
 * 占用一个重媒体槽执行任务。槽内可嵌套调用（不重复占槽）。
 */
export async function withHeavyMediaTask<T>(
  kind: HeavyMediaKind,
  label: string,
  fn: () => Promise<T>,
  meta?: Record<string, unknown>,
): Promise<T> {
  if (als.getStore()) {
    return fn()
  }

  const snap = getHeavyMediaQueueSnapshot()
  if (active >= HEAVY_MEDIA_LIMIT) {
    logTaskProgress('HeavyMedia', 'queue-wait', {
      kind,
      label,
      ...snap,
      ...meta,
    })
  }

  await new Promise<void>((resolve) => {
    if (active < HEAVY_MEDIA_LIMIT) {
      active += 1
      resolve()
      return
    }
    waiters.push({ kind, label, resolve })
  })

  logTaskProgress('HeavyMedia', 'queue-acquired', {
    kind,
    label,
    ...getHeavyMediaQueueSnapshot(),
    ...meta,
  })

  try {
    return await als.run(true, fn)
  } finally {
    active = Math.max(0, active - 1)
    logTaskProgress('HeavyMedia', 'queue-released', {
      kind,
      label,
      ...getHeavyMediaQueueSnapshot(),
      ...meta,
    })
    tryWake()
  }
}

export function isInsideHeavyMediaTask(): boolean {
  return !!als.getStore()
}
