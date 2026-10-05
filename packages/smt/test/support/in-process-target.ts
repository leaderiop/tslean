// A ReplayTarget that runs the real module IN THE TEST PROCESS (T-RUN-02,
// D-06): `await import(<file url>)`, call the export, map the outcome onto the
// port. No worker is spawned. The Lean side is always skipped.
//
// Each replay imports a FRESH copy of the module (a query-string cache-buster
// on the file URL), so module state never carries over between attempts, as
// the production per-call isolation guarantees. The returned value is the
// live object: ensures are evaluated on it, never on a clone.

import { pathToFileURL } from "node:url"
import type { ReplayRequest, ReplayRun, ReplayTarget, TsReplay } from "../../src/replay-target.ts"

const SKIPPED = { k: "skipped", reason: "in-process target" } as const

let counter = 0

function isStackOverflow(error: unknown): boolean {
  return error instanceof RangeError && /Maximum call stack size exceeded/.test(error.message)
}

async function run(request: ReplayRequest): Promise<TsReplay> {
  let mod: Record<string, unknown>
  try {
    counter += 1
    mod = (await import(`${pathToFileURL(request.modulePath).href}?replay=${counter}`)) as Record<string, unknown>
  } catch (error) {
    return { k: "failed", reason: `cannot load module ${request.modulePath}: ${error instanceof Error ? error.message : String(error)}` }
  }
  const target = mod[request.fn.name]
  if (typeof target !== "function") return { k: "failed", reason: `export ${JSON.stringify(request.fn.name)} is not a function` }
  try {
    return { k: "returned", value: (target as (...args: unknown[]) => unknown)(...request.args) }
  } catch (error) {
    if (isStackOverflow(error)) return { k: "outside", reason: "call-stack RangeError: bounded recursion is a realm assumption" }
    return { k: "threw", message: error instanceof Error ? error.message : String(error) }
  }
}

export function inProcessTarget(): ReplayTarget {
  return {
    async replay(request: ReplayRequest): Promise<ReplayRun> {
      return { ts: await run(request), lean: SKIPPED, request: null, faults: [] }
    },
  }
}
