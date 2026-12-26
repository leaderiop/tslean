/** The stack of the caller with every frame (T-P6-326). Node keeps the ten nearest frames, so a test that injects a fault where the
 * stack names a function further out injects none once a call is added in between, or misses the deeper reads of it. */
export function wholeStack(): string {
  const traces = Error as unknown as { stackTraceLimit: number }
  const limit = traces.stackTraceLimit
  traces.stackTraceLimit = Infinity
  try {
    return new Error().stack ?? ""
  } finally {
    traces.stackTraceLimit = limit
  }
}
