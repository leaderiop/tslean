import { Session } from "node:inspector"

/** How often the functions of `packages/x/src` ran during `work`: the steps it takes, whatever else the machine does. `named`: those of this name alone. */
export async function callsMade(work: () => unknown, named?: string): Promise<number> {
  const session = new Session()
  session.connect()
  const post = (method: string, params: object = {}): unknown => {
    let answer: unknown
    session.post(method, params, (error, result) => {
      if (error !== null) throw error
      answer = result
    })
    return answer
  }
  try {
    post("Profiler.enable")
    post("Profiler.startPreciseCoverage", { callCount: true, detailed: false })
    await work()
    const { result } = post("Profiler.takePreciseCoverage") as { readonly result: readonly { readonly url: string; readonly functions: readonly { readonly functionName: string; readonly ranges: readonly { readonly count: number }[] }[] }[] }
    let calls = 0
    for (const { url, functions } of result) if (/\/packages\/\w+\/src\//.test(url)) for (const { functionName, ranges } of functions) if (named === undefined || functionName === named) calls += ranges[0]!.count
    return calls
  } finally {
    post("Profiler.stopPreciseCoverage")
    session.disconnect()
  }
}
