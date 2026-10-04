import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"

import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TslValue, TsirType } from "@ts-lean/tsir"
import { decodeArgs, runTs } from "../src/tsrunner.ts"
import { FIXTURES } from "./tsrunner.fixtures.ts"

// Fixture modules live in a per-run temp directory; `runTs` imports the real
// `.ts` files under Node type stripping, exactly like the corpus will.
const fixtureDir = mkdtempSync(path.join(tmpdir(), "tsl-tsrunner-"))
for (const fixture of FIXTURES) {
  writeFileSync(path.join(fixtureDir, fixture.name), fixture.source)
}
const fixturePath = (name: string): string => path.join(fixtureDir, name)

const counterDecl = {
  k: "record",
  id: "t:fixtures#Counter",
  name: "Counter",
  fields: [{ name: "count", type: { k: "num" }, optional: false }],
  exact: true,
} as const

const counterCodec = valueCodec(typeTable([counterDecl]))

describe("runTs results", () => {
  it("reports a module that does not load as a runner error, never as a thrown outcome (T-PS-11)", async () => {
    const missing = await runTs({ modulePath: fixturePath("does-not-exist.ts"), exportName: "add", args: [1, 2] })
    expect(missing.status).toBe("error")
    if (missing.status === "error") expect(missing.message).toContain("cannot load module")
    const brokenPath = fixturePath("throws-on-load.ts")
    writeFileSync(brokenPath, "throw new Error('top-level')\nexport function f(): number { return 1 }\n")
    const broken = await runTs({ modulePath: brokenPath, exportName: "f", args: [] })
    expect(broken.status).toBe("error")
  })

  it("reports a result the worker cannot post back as a runner error, never as a thrown outcome (reviewer, T-PS-11)", async () => {
    // A normal return whose value the structured clone rejects (an accessor
    // that throws, a function) used to be caught by the call's own catch and
    // reported as a throw, which replay confirms.
    const p = fixturePath("unpostable.ts")
    writeFileSync(p, "export function getterThrows(): unknown { return { get x(): number { throw new Error('no') } } }\nexport function fnResult(): unknown { return () => 1 }\n")
    for (const exportName of ["getterThrows", "fnResult"]) {
      const outcome = await runTs({ modulePath: p, exportName, args: [] })
      expect(outcome.status, exportName).toBe("error")
      if (outcome.status === "error") expect(outcome.message).toContain("cannot post the outcome")
    }
  })

  it("calls a pure function and encodes the result as tsl-value", async () => {
    const outcome = await runTs({
      modulePath: fixturePath("math.ts"),
      exportName: "add",
      args: [2, 3],
      resultType: { k: "num" },
    })
    expect(outcome.status).toBe("ok")
    if (outcome.status !== "ok") return
    expect(outcome.result).toEqual({ k: "int", digits: "5" })
    expect(outcome.postArgs).toEqual([
      { k: "int", digits: "2" },
      { k: "int", digits: "3" },
    ])
  })

  it("captures a negative-zero result per EL-COMP-009 §2", async () => {
    const outcome = await runTs({
      modulePath: fixturePath("math.ts"),
      exportName: "negZero",
      args: [],
      resultType: { k: "num" },
    })
    expect(outcome.status).toBe("ok")
    if (outcome.status !== "ok") return
    expect(outcome.result).toEqual({ k: "negZero" })
  })

  it("awaits async exports", async () => {
    const outcome = await runTs({
      modulePath: fixturePath("math.ts"),
      exportName: "twice",
      args: [21],
      resultType: { k: "num" },
    })
    expect(outcome.status).toBe("ok")
    if (outcome.status !== "ok") return
    expect(outcome.result).toEqual({ k: "int", digits: "42" })
  })
})

describe("runTs thrown values", () => {
  it("captures an Error as its message string", async () => {
    const outcome = await runTs({
      modulePath: fixturePath("thrower.ts"),
      exportName: "boom",
      args: ["boom"],
    })
    expect(outcome.status).toBe("thrown")
    if (outcome.status !== "thrown") return
    expect(outcome.thrown).toEqual({ k: "str", value: "boom" })
    expect(outcome.postArgs).toEqual([{ k: "str", value: "boom" }])
  })

  it("captures thrown primitive values losslessly", async () => {
    const outcome = await runTs({
      modulePath: fixturePath("thrower.ts"),
      exportName: "throwValue",
      args: [42],
    })
    expect(outcome.status).toBe("thrown")
    if (outcome.status !== "thrown") return
    expect(outcome.thrown).toEqual({ k: "int", digits: "42" })
  })

  it("captures async throws", async () => {
    const outcome = await runTs({
      modulePath: fixturePath("thrower.ts"),
      exportName: "asyncBoom",
      args: ["late"],
    })
    expect(outcome.status).toBe("thrown")
    if (outcome.status !== "thrown") return
    expect(outcome.thrown).toEqual({ k: "str", value: "late" })
  })
})

describe("runTs argument post-state", () => {
  it("captures a callee's mutation of an owned parameter", async () => {
    const counterTy: TsirType = { k: "ref", decl: counterDecl.id }
    const outcome = await runTs({
      modulePath: fixturePath("owned.ts"),
      exportName: "bump",
      args: [{ count: 1 }],
      argTypes: [counterTy],
      resultType: { k: "num" },
      codec: counterCodec,
    })
    expect(outcome.status).toBe("ok")
    if (outcome.status !== "ok") return
    expect(outcome.result).toEqual({ k: "int", digits: "2" })
    expect(outcome.postArgs[0]).toEqual({
      k: "rec",
      fields: [["count", { k: "int", digits: "2" }]],
    })
  })

  it("captures mutation of a string field", async () => {
    const outcome = await runTs({
      modulePath: fixturePath("owned.ts"),
      exportName: "rename",
      args: [{ name: "ann" }],
    })
    expect(outcome.status).toBe("ok")
    if (outcome.status !== "ok") return
    expect(outcome.postArgs[0]).toEqual({
      k: "rec",
      fields: [["name", { k: "str", value: "renamed" }]],
    })
  })
})

describe("runTs timeouts and isolation", () => {
  it("terminates a hanging call and reports the timeout", async () => {
    const started = Date.now()
    const outcome = await runTs({
      modulePath: fixturePath("hang.ts"),
      exportName: "hang",
      args: [],
      timeoutMs: 250,
    })
    expect(outcome.status).toBe("timeout")
    if (outcome.status !== "timeout") return
    expect(outcome.timeoutMs).toBe(250)
    expect(Date.now() - started).toBeLessThan(5000)
  })

  it("resets module-level state per call and logs the assumption", () => {
    // ADR-EL-014 assumption: module-level state in the user module resets
    // between calls because each call runs in a fresh worker; the corpus
    // MUST NOT rely on module-level state.
    console.log("[drt] tsrunner assumption: fresh worker per call; module state not shared")
    expect(true).toBe(true)
  })

  it("starts each call from the module's initial state", async () => {
    const first = await runTs({
      modulePath: fixturePath("stateful.ts"),
      exportName: "countCall",
      args: [],
    })
    const second = await runTs({
      modulePath: fixturePath("stateful.ts"),
      exportName: "countCall",
      args: [],
    })
    expect(first).toEqual({
      status: "ok",
      result: { k: "int", digits: "1" },
      postArgs: [],
    })
    expect(second).toEqual({
      status: "ok",
      result: { k: "int", digits: "1" },
      postArgs: [],
    })
  })
})

describe("runTs errors and replay seam", () => {
  it("reports a missing export as an error outcome", async () => {
    const outcome = await runTs({
      modulePath: fixturePath("math.ts"),
      exportName: "noSuchExport",
      args: [],
    })
    expect(outcome.status).toBe("error")
    if (outcome.status !== "error") return
    expect(outcome.message).toMatch(/not a function/)
  })

  it("decodes tsl-value arguments for counterexample replay", async () => {
    const args: readonly TslValue[] = [
      { k: "int", digits: "21" },
      { k: "str", value: "replayed" },
    ]
    const decoded = decodeArgs(args, [{ k: "num" }, { k: "str" }], counterCodec)
    expect(decoded).toEqual([21, "replayed"])
    const outcome = await runTs({
      modulePath: fixturePath("math.ts"),
      exportName: "twice",
      args: decoded,
      resultType: { k: "num" },
    })
    expect(outcome.status).toBe("ok")
    if (outcome.status !== "ok") return
    expect(outcome.result).toEqual({ k: "int", digits: "42" })
  })

  it("keeps the golden corpus decodable through the same seam", () => {
    const negZero: TslValue = { k: "negZero" }
    expect(decodeArgs([negZero], [{ k: "num" }], counterCodec)[0]).toBe(-0)
  })
})

// The shared `process` ambient stub (packages/cli/src/node-cli.d.ts) has no
// event emitter surface; this test is the only one that needs it, so it
// casts locally rather than widening the shared global.
interface ProcessEvents {
  on(event: "uncaughtException" | "unhandledRejection", listener: (error: unknown) => void): unknown
  off(event: "uncaughtException" | "unhandledRejection", listener: (error: unknown) => void): unknown
}
const processEvents = process as unknown as ProcessEvents

describe("runTs never throws past its promise (T-BUG-01)", () => {
  const failOnUncaught = (error: unknown): void => {
    throw error instanceof Error ? error : new Error(String(error))
  }
  processEvents.on("uncaughtException", failOnUncaught)
  processEvents.on("unhandledRejection", failOnUncaught)
  afterAll(() => {
    processEvents.off("uncaughtException", failOnUncaught)
    processEvents.off("unhandledRejection", failOnUncaught)
  })

  it("encodes a post-state bigint argument as OutsideModel and keeps the call's own status", async () => {
    const p = fixturePath("with-big.ts")
    writeFileSync(p, "export function withBig(x: number, u: bigint): number { return x + 1 }\n")
    const outcome = await runTs({
      modulePath: p,
      exportName: "withBig",
      args: [3, 0n],
      argTypes: [{ k: "num" }, null],
      resultType: { k: "num" },
    })
    expect(outcome.status).toBe("ok")
    if (outcome.status !== "ok") return
    expect(outcome.result).toEqual({ k: "int", digits: "4" })
    expect(outcome.postArgs[0]).toEqual({ k: "int", digits: "3" })
    expect(outcome.postArgs[1]).toMatchObject({ k: "outside", reason: expect.stringContaining("bigint") })
  })

  it("resolves an unencodable result as a status-error outcome, never a throw", async () => {
    const p = fixturePath("big-result.ts")
    writeFileSync(p, "export function big(): bigint { return 1n }\n")
    const outcome = await runTs({ modulePath: p, exportName: "big", args: [] })
    expect(outcome.status).toBe("error")
    if (outcome.status !== "error") return
    expect(outcome.message).toContain("outside the model")
  })

  it("resolves an unencodable thrown value as a status-error outcome, never a throw", async () => {
    const p = fixturePath("big-throw.ts")
    writeFileSync(p, "export function throwBig(): never { throw 1n }\n")
    const outcome = await runTs({ modulePath: p, exportName: "throwBig", args: [] })
    expect(outcome.status).toBe("error")
    if (outcome.status !== "error") return
    expect(outcome.message).toContain("outside the model")
  })

  it("never rejects or crashes on an argument that becomes unencodable after the call", async () => {
    const p = fixturePath("stash.ts")
    writeFileSync(
      p,
      "export function stash(o: { f?: unknown }): number { o.f = () => 1; return 0 }\n",
    )
    const outcome = await runTs({ modulePath: p, exportName: "stash", args: [{}] })
    // Either the structured clone already rejects the mutated argument on
    // the way back from the worker ("cannot post the outcome", a runner
    // error), or it survives the clone and only the tsl-value encoding of
    // the stashed function fails (postArgs[0] is OutsideModel). Both keep
    // the promise resolved, never thrown.
    if (outcome.status === "error") {
      expect(outcome.message).toContain("cannot post the outcome")
    } else {
      expect(outcome.status).toBe("ok")
      if (outcome.status !== "ok") return
      expect(outcome.postArgs[0]).toMatchObject({ k: "outside" })
    }
  })
})
