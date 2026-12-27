/** The stack of the caller by the names of its functions, for a probe that asks who reads and not from which line. The runner maps
 * every frame of `new Error().stack` to its source position, which costs more than most reads; this stack is not mapped (T-P6-383). */
export function stackOfNames(): string {
  const formatter = Error as unknown as { prepareStackTrace: unknown }
  const mapped = formatter.prepareStackTrace
  formatter.prepareStackTrace = undefined
  try {
    return new Error().stack ?? ""
  } finally {
    formatter.prepareStackTrace = mapped
  }
}

/** `stackOfNames` with every frame (T-P6-326). Node keeps the ten nearest frames, so a test that injects a fault where the
 * stack names a function further out injects none once a call is added in between, or misses the deeper reads of it. */
export function wholeStack(): string {
  const traces = Error as unknown as { stackTraceLimit: number }
  const limit = traces.stackTraceLimit
  traces.stackTraceLimit = Infinity
  try {
    return stackOfNames()
  } finally {
    traces.stackTraceLimit = limit
  }
}

type StackFormatter = (error: Error, frames: readonly unknown[]) => unknown

/** What `read` makes of the stack of the caller, its frames at their source positions: the `frames` nearest ones, the caller's own
 * first. Mapping a stack costs more than most reads of the checker, and a run makes its reads from a few thousand stacks, hundreds of
 * thousands of times: `known` holds the answer for each distinct one, by its text before it is mapped (T-P6-119). */
export function ofStack<A>(known: Map<string, A>, frames: number, read: (stack: string) => A): A {
  const formatter = Error as unknown as { prepareStackTrace: StackFormatter | undefined; stackTraceLimit: number }
  const prepare = formatter.prepareStackTrace
  const limit = formatter.stackTraceLimit
  let captured: readonly unknown[] = []
  let error: Error
  let raw: string
  try {
    // This function's own frame is the first, and is left out.
    formatter.stackTraceLimit = frames + 1
    formatter.prepareStackTrace = (_error, all) => {
      captured = all.slice(1)
      return captured.join("\n")
    }
    error = new Error()
    raw = error.stack ?? ""
  } finally {
    formatter.prepareStackTrace = prepare
    formatter.stackTraceLimit = limit
  }
  let answer = known.get(raw)
  if (answer === undefined) {
    answer = read(prepare === undefined ? `Error\n${captured.map((frame) => `    at ${String(frame)}`).join("\n")}` : String(prepare(error, captured)))
    known.set(raw, answer)
  }
  return answer
}

const sources = new Map<string, string>()

/** `new Error().stack` as the caller would read it, for a probe that asks from which line. */
export function sourceStack(): string {
  return ofStack(sources, 11, (stack) => stack).replace(/\n.*/, "")
}
