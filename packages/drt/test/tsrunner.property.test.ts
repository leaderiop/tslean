import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import * as fc from "fast-check"
import { afterAll, describe, expect, it } from "vitest"

import { openTsRunner } from "../src/tsrunner.ts"
import type { TsCall, TsOutcome } from "../src/tsrunner.ts"
import { FIXTURES } from "./tsrunner.fixtures.ts"

// Totality (D-06 "Runner property test"): random pipelined sequences of every
// behaviour the table covers. Every promise resolves, results come back in
// order and one per call, and no uncaught exception or unhandled rejection
// ever fires in the process.
const fixtureDir = mkdtempSync(path.join(tmpdir(), "tsl-tsrunner-prop-"))
for (const fixture of FIXTURES) writeFileSync(path.join(fixtureDir, fixture.name), fixture.source)
const BEHAVIOURS = path.join(fixtureDir, "behaviours.ts")

interface Emitter {
  on(event: string, listener: (e: unknown) => void): void
  off(event: string, listener: (e: unknown) => void): void
}
const proc = process as unknown as Emitter

const call = (exportName: string, ...args: unknown[]): TsCall => ({ exportName, kind: "function", async: false, args })

interface Behaviour {
  readonly call: TsCall
  /** The outcome kind(s) the call may produce on a healthy worker. */
  readonly kinds: readonly TsOutcome["k"][]
}

const BEHAVIOURS_TABLE: readonly Behaviour[] = [
  { call: call("add", 1, 2), kinds: ["returned"] },
  { call: call("big"), kinds: ["returned"] },
  { call: call("bigIn", 7n), kinds: ["returned"] },
  { call: call("instance"), kinds: ["returned"] },
  { call: call("accessor"), kinds: ["returned"] },
  { call: call("hole"), kinds: ["returned"] },
  { call: call("symbolResult"), kinds: ["runner"] },
  { call: call("functionResult"), kinds: ["runner"] },
  { call: call("add", () => 1, 2), kinds: ["runner"] },
  { call: call("boom", "x"), kinds: ["threw"] },
  { call: call("throwValue", 3), kinds: ["threw"] },
  { call: call("throwFunction"), kinds: ["runner"] },
  { call: call("bump", { count: 1 }), kinds: ["returned"] },
  { call: { exportName: "twice", kind: "function", async: true, args: [4] }, kinds: ["returned"] },
  { call: call("recurse", 0), kinds: ["stack"] },
  { call: call("notCallable"), kinds: ["runner"] },
  { call: call("missing"), kinds: ["runner"] },
  { call: call("countCall"), kinds: ["returned"] },
  { call: call("hang"), kinds: ["timeout"] },
  { call: call("exit"), kinds: ["runner"] },
  // Exotic rows (review round 1). The late-fault rows (exitLater, lateThrow, lateReject) kill the worker after the call returned, so a later call of a random sequence may legitimately see `died`; they have their own deterministic tests, as have the rows whose cost depends on machine load (deepArray, asyncStack, the huge values).
  { call: call("nameGetterThrows"), kinds: ["runner"] },
  { call: call("messageGetterThrows"), kinds: ["runner"] },
  { call: call("throwProxy"), kinds: ["runner"] },
  { call: call("throwErrorProxy"), kinds: ["runner"] },
  { call: call("returnProxy"), kinds: ["runner"] },
  { call: call("returnProxyInArray"), kinds: ["runner"] },
  { call: call("returnRevoked"), kinds: ["runner"] },
  { call: call("retCircular"), kinds: ["returned"] },
  { call: call("diamond"), kinds: ["returned"] },
  { call: { exportName: "asyncLoop", kind: "function", async: true, args: [] }, kinds: ["timeout"] },
  { call: { exportName: "asyncLoopMacro", kind: "function", async: true, args: [] }, kinds: ["timeout"] },
  { call: { exportName: "neverResolves", kind: "function", async: true, args: [] }, kinds: ["timeout"] },
  { call: { exportName: "thenable", kind: "function", async: true, args: [] }, kinds: ["returned"] },
  { call: call("thenable"), kinds: ["runner"] },
  { call: { exportName: "thenableThrows", kind: "function", async: true, args: [] }, kinds: ["threw"] },
  { call: call("mutateBigint", { x: 0 }), kinds: ["returned"] },
  { call: call("mutateFunction", { x: 0 }), kinds: ["runner"] },
  { call: call("dateResult"), kinds: ["returned"] },
  { call: call("regexpResult"), kinds: ["returned"] },
  { call: call("nullProto"), kinds: ["returned"] },
  { call: call("emitUncaught"), kinds: ["returned"] },
]

describe("openTsRunner: totality", () => {
  it("resolves every call of a random pipelined sequence, in order, with no uncaught exception (1000 sequences)", async () => {
    const uncaught: unknown[] = []
    const onUncaught = (e: unknown): void => { uncaught.push(e) }
    proc.on("uncaughtException", onUncaught)
    proc.on("unhandledRejection", onUncaught)
    try {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.nat({ max: BEHAVIOURS_TABLE.length - 1 }), { minLength: 1, maxLength: 4 }),
          fc.constantFrom<"per-call" | "per-module">("per-call", "per-module"),
          async (picks, isolation) => {
            const chosen = picks.map((i) => BEHAVIOURS_TABLE[i]!)
            const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 150, isolation, loadTimeoutMs: 5000 })
            try {
              const outs = await runner.run(chosen.map((b) => b.call))
              expect(outs).toHaveLength(chosen.length)
              outs.forEach((out, i) => expect(chosen[i]!.kinds, `call ${i} (${chosen[i]!.call.exportName}) gave ${out.k}`).toContain(out.k))
            } finally {
              runner.close()
            }
          },
        ),
        { numRuns: 1000, seed: 20261004 },
      )
    } finally {
      proc.off("uncaughtException", onUncaught)
      proc.off("unhandledRejection", onUncaught)
    }
    expect(uncaught).toEqual([])
  }, 1200000)
})
