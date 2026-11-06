type CacheEntry<T> = {
  at: number
  value: T
}

export function createTtlPromiseCache<T>(ttlMs: number) {
  let entry: CacheEntry<T> | null = null
  let inflight: Promise<T> | null = null

  return {
    invalidate() {
      entry = null
    },
    async get(loader: () => Promise<T>): Promise<T> {
      const now = Date.now()
      if (entry && now - entry.at < ttlMs) return entry.value
      if (inflight) return inflight
      inflight = Promise.resolve()
        .then(loader)
        .then((value) => {
          entry = { at: Date.now(), value }
          return value
        })
        .finally(() => {
          inflight = null
        })
      return inflight
    },
  }
}
