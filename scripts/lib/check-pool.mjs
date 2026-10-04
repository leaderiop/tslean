/**
 * Bounded-concurrency pool for `pnpm check` (T-TRK-02). No dependency.
 *
 * `runPool(items, width, worker)` runs `worker(item)` for every item with at
 * most `width` in flight. The worker resolves to an exit status (0 = ok).
 * Fail-fast: once one worker returns non-zero or rejects, NO new item is
 * started; the children already running are allowed to finish. The result
 * lists the failed items in input order. A rejection is reported as a failure
 * and its error is kept in `errors` (same order as `failed`).
 *
 * `width` below 1 (or not an integer) is clamped to 1, so `TSL_CHECK_JOBS=1`
 * reproduces the serial loop exactly.
 */
export async function runPool(items, width, worker) {
  const size = Number.isInteger(width) && width >= 1 ? width : 1
  const failures = []
  let next = 0
  let stop = false
  const lane = async () => {
    while (!stop && next < items.length) {
      const index = next++
      let status
      let error
      try {
        status = await worker(items[index])
      } catch (caught) {
        status = 1
        error = caught
      }
      if (status !== 0) {
        stop = true
        failures.push({ index, status, error })
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, lane))
  failures.sort((a, b) => a.index - b.index)
  return {
    failed: failures.map((f) => items[f.index]),
    statuses: failures.map((f) => f.status),
    errors: failures.map((f) => f.error),
  }
}

/** `TSL_CHECK_JOBS`: the in-process pool width (default min(4, cores/3), at least 1). */
export function checkJobs(env = process.env, cores = (globalThis.navigator?.hardwareConcurrency ?? 4)) {
  const raw = env.TSL_CHECK_JOBS
  if (raw !== undefined && raw !== "") {
    const value = Number(raw)
    if (!Number.isInteger(value) || value < 1) throw new RangeError(`TSL_CHECK_JOBS must be an integer >= 1, got "${raw}"`)
    return value
  }
  return Math.max(1, Math.min(4, Math.floor(cores / 3)))
}
