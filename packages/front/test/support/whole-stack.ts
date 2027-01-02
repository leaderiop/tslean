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
interface Frame { getScriptNameOrSourceURL(): string | null; getPosition(): number; getFunctionName(): string | null }

/** What `read` makes of the stack of the caller, its frames at their source positions: the `frames` nearest ones, the caller's own
 * first. Mapping a stack costs more than most reads of the checker, and a run makes its reads from a few thousand stacks, hundreds of
 * thousands of times: `known` holds the answer for each distinct one, by its text before it is mapped (T-P6-119). */
export function ofStack<A>(known: Map<string, A>, frames: number, read: (stack: string) => A): A {
  return ofFrames(known, frames, read, (all) => all.join("\n"))
}

/** {@link ofStack} for a `read` that asks which lines of which functions are in the stack: `known` has its answers by the place of each frame in its script, and not by its text.
 * V8 writes that text anew for each stack, with the line of the place, the type of `this` and the name that the function is called by; for the panic sweeps that was a twelfth of
 * all their work (T-P6-886). A place has one line and one name, but a function can be called under several (`[as x]`): a user whose functions are is told one of them for all.
 * `recurring-panic-reads.test.ts` holds the sweeps against the stack as it is. */
export function ofPlaces<A>(known: Map<string, A>, frames: number, read: (stack: string) => A): A {
  return ofFrames(known, frames, read, (all) => {
    let key = ""
    for (const frame of all as readonly Frame[]) key += `${frame.getScriptNameOrSourceURL()}:${frame.getPosition()}:${frame.getFunctionName()}\n`
    return key
  })
}

function ofFrames<A>(known: Map<string, A>, frames: number, read: (stack: string) => A, keyOf: (frames: readonly unknown[]) => string): A {
  const formatter = Error as unknown as { prepareStackTrace: StackFormatter | undefined; stackTraceLimit: number }
  const prepare = formatter.prepareStackTrace
  const limit = formatter.stackTraceLimit
  let captured: readonly unknown[] = []
  let error: Error
  let key: string
  try {
    // The frames of this function and of the one that the caller calls are the first two, and are left out.
    formatter.stackTraceLimit = frames + 2
    formatter.prepareStackTrace = (_error, all) => {
      captured = all.slice(2)
      return keyOf(captured)
    }
    error = new Error()
    key = error.stack ?? ""
  } finally {
    formatter.prepareStackTrace = prepare
    formatter.stackTraceLimit = limit
  }
  let answer = known.get(key)
  if (answer === undefined) {
    answer = read(prepare === undefined ? `Error\n${captured.map((frame) => `    at ${String(frame)}`).join("\n")}` : String(prepare(error, captured)))
    known.set(key, answer)
  }
  return answer
}

const sources = new Map<string, string>()

/** `new Error().stack` as the caller would read it, for a probe that asks from which line. */
export function sourceStack(): string {
  return ofStack(sources, 11, (stack) => stack).replace(/\n.*/, "")
}
