import { mkdtempSync, writeFileSync } from "node:fs"
import * as nodeOs from "node:os"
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

// T-TRK-33: the bounds of this file are bounds on a HANG, and a hang bound is stretched by the same factor as tsrunner.test.ts (that file's
// LOAD_FACTOR: the 1-minute load per core at file start, floor 4, cap 16). It is derived here again because the two files share nothing but the
// fixtures, and the fixtures must not read the load. The property itself is unchanged: 1000 sequences, the same seeds, the same shrink behaviour;
// the fixture delays of its rows (`lateThrow` 20, `leakyIn` 20, `slow` 40) are not ordered against any bound here (the expectation is the outcome
// kind, which a late fault never changes), so they stay as they are. At a 1-minute load of 250 this file took 40 s alone and more than its
// former fixed 180 s when the other importer ran beside it.
const { loadavg, cpus } = nodeOs as unknown as { loadavg(): number[]; cpus(): unknown[] }
const LOAD_FACTOR = Math.min(16, Math.max(4, Math.ceil(loadavg()[0]! / cpus().length)))
const scaled = (ms: number): number => ms * LOAD_FACTOR

// A runner that loses a reply fails an assertion within the hang bound (naming the sequence) instead of hanging the suite.
async function watched<T>(work: Promise<T>, label: string, ms = scaled(30000)): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const dog = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`watchdog: ${label} did not resolve within ${ms} ms`)), ms) })
  try {
    return await Promise.race([work, dog])
  } finally {
    clearTimeout(timer)
  }
}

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
  // Exotic rows (review round 1). Rows whose cost depends on machine load (deepArray, asyncStack, the huge values) have their own deterministic tests. exitLater kills the worker with process.exit, a real death (D-06 A1), so it is the one late fault that may legitimately cost a call that is running at that moment: it is tested deterministically.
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
  // D-06 A1 (C06.8): a fault that belongs to no call never changes the outcome of any call, the leaky one or its neighbours. The expectation is exact: "returned", not "returned or runner".
  { call: call("leaky"), kinds: ["returned"] },
  { call: call("leakyTimer"), kinds: ["returned"] },
  { call: call("lateReject"), kinds: ["returned"] },
  { call: call("lateThrow", 20), kinds: ["returned"] },
  { call: call("leakyHostile"), kinds: ["returned"] },
  { call: call("leakyIn", 20), kinds: ["returned"] },
  { call: { exportName: "slow", kind: "function", async: true, args: [40] }, kinds: ["returned"] },
]

describe("openTsRunner: totality", () => {
  it("resolves every call of a random pipelined sequence, in order, with no uncaught exception (1000 sequences)", async () => {
    const uncaught: unknown[] = []
    const onUncaught = (e: unknown): void => { uncaught.push(e) }
    proc.on("uncaughtException", onUncaught)
    proc.on("unhandledRejection", onUncaught)
    try {
      // Timing is not part of any expectation. A row that must time out never completes, so a short per-call budget (150 ms) is always enough for it; every other call gets a budget (120 s) no loaded machine exhausts, and the load timeout is as generous. Four independent streams of 250 sequences run concurrently to keep the wall time down.
      const stream = (seed: number): Promise<void> => fc.assert(
        fc.asyncProperty(
          fc.array(fc.nat({ max: BEHAVIOURS_TABLE.length - 1 }), { minLength: 1, maxLength: 4 }),
          fc.constantFrom<"per-call" | "per-module">("per-call", "per-module"),
          async (picks, isolation) => {
            const chosen = picks.map((i) => BEHAVIOURS_TABLE[i]!)
            const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 120000, isolation, loadTimeoutMs: 120000 })
            try {
              const outs = await watched(runner.run(chosen.map((b) => (b.kinds.includes("timeout") ? { ...b.call, timeoutMs: 150 } : b.call))), `sequence ${chosen.map((b) => b.call.exportName).join(",")} (${isolation})`)
              expect(outs).toHaveLength(chosen.length)
              outs.forEach((out, i) => expect(chosen[i]!.kinds, `call ${i} (${chosen[i]!.call.exportName}) gave ${out.k}`).toContain(out.k))
            } finally {
              runner.close()
            }
          },
        ),
        { numRuns: 250, seed, endOnFailure: true },
      )
      await Promise.all([20261004, 20261005, 20261006, 20261007].map(stream))
    } finally {
      proc.off("uncaughtException", onUncaught)
      proc.off("unhandledRejection", onUncaught)
    }
    expect(uncaught).toEqual([])
  }, scaled(180000))
})
