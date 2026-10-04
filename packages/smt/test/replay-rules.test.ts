// T-RUN-02 (D-06 Decision 8, spec 010 §7): the replay confirmation rules,
// tested through `replayCounterexample` with a SCRIPTED target. No module is
// loaded and no worker is spawned: the rules are exercised as rules. Every row
// of the table is one TsReplay the target can answer.

import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { replayCounterexample } from "../src/reify.ts"
import type { TsReplay } from "../src/replay-target.ts"
import { scriptedTarget, type ScriptedRow } from "./support/scripted-target.ts"

const SPAN = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const numVar = (name: string): TsirExpr => ({ k: "var", ref: `l:${name}`, type: NUM, span: SPAN }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => ({ k: "lit", value, type: NUM, span: SPAN }) as unknown as TsirExpr
const num = (op: string, ...args: TsirExpr[]): TsirExpr => ({ k: "num", op, args, type: BOOL, span: SPAN }) as unknown as TsirExpr

const exactOf = (exact: boolean | undefined): { readonly exact?: boolean } => (exact === undefined ? {} : { exact })
const MODULE_PATH = "/virtual/index.ts"
const MODEL = "(define-fun |v:l:x| () Int\n  0)"

function moduleOf(name: string, ensures: readonly TsirExpr[] | null, requires: readonly TsirExpr[] = [], body: readonly TsirStmt[] = []): TsirModule {
  return {
    path: "index.ts",
    types: [],
    functions: [
      {
        id: `v:index.ts#${name}`,
        name,
        exported: true,
        typeParams: [],
        params: [{ id: "l:x", name: "x", type: NUM }],
        result: NUM,
        throws: null,
        effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
        ownership: null,
        body,
        span: SPAN,
        specs: ensures === null ? null : { requires, ensures },
      },
    ],
    constants: [],
    externals: [],
    assumptions: [],
  } as unknown as TsirModule
}

// dec(x) with `ensures __result >= x`; the model says x = 0.
const GE = [num("ge", numVar("__result"), numVar("x"))]
const dec = moduleOf("dec", GE)
const row = (ts: TsReplay, args: readonly unknown[] = [0]): ScriptedRow => ({ fn: "dec", args, ts })

describe("the TS side of replay (D-06 Decision 8)", () => {
  describe("threw", () => {
    it("confirms (spec query): the bounded encoding has no throwing path", async () => {
      const target = scriptedTarget([row({ k: "threw", message: "boom" })])
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target })
      expect(evidence.verdict).toBe("REFUTED")
      expect(evidence.replay).toEqual({ status: "thrown", detail: "boom" })
      expect(evidence.args).toEqual([0])
    })
    it("confirms (no-fail query), whatever the exact flag says", async () => {
      for (const exact of [true, false, undefined]) {
        const target = scriptedTarget([row({ k: "threw", message: "x must be positive" })])
        const evidence = await replayCounterexample(MODULE_PATH, moduleOf("dec", null), "dec", { model: MODEL, depth: 1, query: "no-fail", ...exactOf(exact) }, { target })
        expect(evidence.verdict).toBe("REFUTED")
        expect(evidence.replay).toEqual({ status: "thrown", detail: "x must be positive" })
      }
    })
  })

  describe("outside (a call-stack overflow, erased facts): never confirms (C06.5)", () => {
    const reason = "call-stack RangeError: bounded recursion is a realm assumption"
    for (const query of ["spec", "no-fail"] as const) {
      for (const exact of [true, false, undefined]) {
        it(`${query} / exact ${String(exact)}: unconfirmed, reason names the model boundary`, async () => {
          const target = scriptedTarget([row({ k: "outside", reason })])
          const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, query, ...exactOf(exact) }, { target, refine: 0 })
          expect(evidence.verdict).toBe("unconfirmed")
          expect(evidence.reason).toBe(`outside the model: ${reason}`)
          expect(evidence.replay).toEqual({ status: "outside", detail: reason })
          expect(evidence.args).toEqual([0])
        })
      }
    }
  })

  describe("failed (the runner or the timeout): unconfirmed with its reason", () => {
    it("is not a throw, whatever the reason says", async () => {
      for (const reason of ["cannot load module /x.ts: boom", "timed out after 5000 ms", "the worker died"]) {
        const target = scriptedTarget([row({ k: "failed", reason })])
        const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target })
        expect(evidence.verdict).toBe("unconfirmed")
        expect(evidence.reason).toBe(`replay failed: ${reason}`)
        expect(evidence.replay).toEqual({ status: "error", detail: reason })
      }
    })
  })

  describe("returned", () => {
    it("violating an ensures confirms; the evidence carries the real result", async () => {
      const target = scriptedTarget([row({ k: "returned", value: -1 })])
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target })
      expect(evidence.verdict).toBe("REFUTED")
      expect(evidence.reason).toBe("an ensures clause is violated by the real result")
      expect(evidence.replay).toEqual({ status: "ok", detail: -1 })
    })

    it("an equality ensures records what it demanded (T-PS-20)", async () => {
      const eq = moduleOf("dec", [num("eq", numVar("__result"), num("add", numVar("x"), lit(1)))])
      const target = scriptedTarget([row({ k: "returned", value: 7 })])
      const evidence = await replayCounterexample(MODULE_PATH, eq, "dec", { model: MODEL, depth: 1 }, { target })
      expect(evidence.verdict).toBe("REFUTED")
      expect(evidence.expected).toEqual({ value: 1 })
    })

    it("satisfying every ensures is unconfirmed: an encoder bug when the counterexample was exact", async () => {
      for (const exact of [true, undefined]) {
        const target = scriptedTarget([row({ k: "returned", value: 5 })])
        const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, ...exactOf(exact) }, { target })
        expect(evidence.verdict).toBe("unconfirmed")
        expect(evidence.reason).toBe("encoder bug: the real result satisfies every ensures (the encoding disagrees with real TypeScript)")
      }
    })

    it("satisfying every ensures is unconfirmed: a havoc artifact when the counterexample was inexact", async () => {
      const target = scriptedTarget([row({ k: "returned", value: 5 })])
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, exact: false }, { target, refine: 0 })
      expect(evidence.verdict).toBe("unconfirmed")
      expect(evidence.reason).toMatch(/^not confirmed \(havoc over-approximation\): the real result satisfies every ensures/)
    })

    it("no-fail: a safe integer is unconfirmed, a non-safe result confirms", async () => {
      const nofail = moduleOf("dec", null)
      const safe = scriptedTarget([row({ k: "returned", value: 9007199254740991 })])
      const unconfirmed = await replayCounterexample(MODULE_PATH, nofail, "dec", { model: MODEL, depth: 1, query: "no-fail" }, { target: safe })
      expect(unconfirmed.verdict).toBe("unconfirmed")
      expect(unconfirmed.reason).toContain("the real result 9007199254740991 is a safe integer")
      for (const value of [Number.NaN, Infinity, -Infinity, 2 ** 53, 0.5, 1n, "s", undefined]) {
        const target = scriptedTarget([row({ k: "returned", value })])
        const evidence = await replayCounterexample(MODULE_PATH, nofail, "dec", { model: MODEL, depth: 1, query: "no-fail" }, { target })
        expect(evidence.verdict, String(value)).toBe("REFUTED")
        expect(evidence.reason).toBe(`the real result ${String(value)} is not a safe integer`)
      }
    })

    it("the ensures are evaluated on the very value the target returned (no copy)", async () => {
      const live = { n: 1 }
      const field = { k: "field", obj: numVar("__result"), name: "n", optionalChain: false, type: NUM, span: SPAN } as unknown as TsirExpr
      const mod = moduleOf("dec", [num("eq", field, lit(2))])
      const target = scriptedTarget([row({ k: "returned", value: live })])
      const evidence = await replayCounterexample(MODULE_PATH, mod, "dec", { model: MODEL, depth: 1 }, { target })
      expect(evidence.verdict).toBe("REFUTED")
      expect(evidence.replay.detail).toBe(live)
    })
  })

  describe("what is asked of the target", () => {
    it("one request per attempt, with the absolute module path, the function and the reified arguments", async () => {
      const target = scriptedTarget([row({ k: "returned", value: -1 })])
      await replayCounterexample("rel/index.ts", dec, "dec", { model: MODEL, depth: 1 }, { target })
      expect(target.requests).toHaveLength(1)
      const [request] = target.requests
      expect(request!.modulePath).toBe(resolve("rel/index.ts"))
      expect(request!.module).toBe(dec)
      expect(request!.fn).toBe(dec.functions[0])
      expect(request!.args).toEqual([0])
    })

    it("inputs the requires exclude are never replayed: unconfirmed, the target sees nothing", async () => {
      const mod = moduleOf("dec", GE, [num("gt", numVar("x"), lit(5))])
      const target = scriptedTarget([])
      const evidence = await replayCounterexample(MODULE_PATH, mod, "dec", { model: MODEL, depth: 1 }, { target })
      expect(evidence.verdict).toBe("unconfirmed")
      expect(evidence.reason).toContain("violate the requires")
      expect(target.requests).toEqual([])
    })

    it("a model that does not reify, a missing function and a missing ensures are never replayed", async () => {
      const target = scriptedTarget([])
      const bad = await replayCounterexample(MODULE_PATH, dec, "dec", { model: "(define-fun |v:l:x| () JsNum\n  (jsWeird 1))", depth: 1 }, { target })
      expect(bad.verdict).toBe("unconfirmed")
      expect(bad.reason).toContain("not a JsNum value")
      const missing = await replayCounterexample(MODULE_PATH, dec, "nope", { model: MODEL, depth: 1 }, { target })
      expect(missing.reason).toContain("function nope not found")
      const noSpec = await replayCounterexample(MODULE_PATH, moduleOf("dec", null), "dec", { model: MODEL, depth: 1 }, { target })
      expect(noSpec.reason).toContain("no ensures")
      expect(target.requests).toEqual([])
    })
  })
})

describe("the fraction decodings of one model continue past an attempt that does not confirm", () => {
  // The model's own magnitude is tried first (3.5), then the representative sets (0.5, ...).
  const FRACTION = "(define-fun |v:l:x| () JsNum\n  (jsFrac 3 (/ 1.0 2.0)))"
  for (const first of [
    { k: "outside", reason: "call-stack RangeError: bounded recursion is a realm assumption" },
    { k: "failed", reason: "timed out after 5000 ms" },
    { k: "returned", value: 99 },
  ] as const) {
    it(`${first.k} on the model's magnitude, a throw on a representative: REFUTED`, async () => {
      const target = scriptedTarget([row(first, [3.5]), row({ k: "threw", message: "boom" }, [0.5])])
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: FRACTION, depth: 1, exact: true }, { target })
      expect(evidence.verdict).toBe("REFUTED")
      expect(evidence.args).toEqual([0.5])
      expect(target.requests.map((r) => r.args)).toEqual([[3.5], [0.5]])
    })
  }

  it("every decoding outside the model: unconfirmed, with the last attempt's reason", async () => {
    const reason = "call-stack RangeError: bounded recursion is a realm assumption"
    const target = scriptedTarget([(request) => ({ fn: "dec", args: request.args, ts: { k: "outside", reason } })])
    const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: FRACTION, depth: 1, exact: true }, { target })
    expect(evidence.verdict).toBe("unconfirmed")
    expect(evidence.reason).toBe(`outside the model: ${reason}`)
    expect(target.requests.length).toBeGreaterThan(1)
  })
})

describe("block and re-solve continues past anything that does not confirm", () => {
  // f(a) returns -1 for a > 0, else 1; ensures __result > 0 fails exactly for a > 0.
  const SP = SPAN
  const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
  const neg1 = { k: "num", op: "neg", args: [lit(1)], type: NUM, span: SP } as unknown as TsirExpr
  const f = {
    ...moduleOf("f", [num("gt", numVar("__result"), lit(0))], [], [{ k: "if", cond: num("gt", numVar("a"), lit(0)), then: [ret(neg1)], else: [] } as TsirStmt, ret(lit(1))]),
  } as unknown as TsirModule
  const withParam = {
    ...f,
    functions: [{ ...f.functions[0]!, params: [{ id: "l:a", name: "a", type: NUM }] } as unknown as TsirFunction],
  } as unknown as TsirModule
  const FIRST = "(define-fun |v:l:a| () JsNum\n  (jsInt (- 3)))"

  const script = (kinds: readonly TsReplay[]) =>
    scriptedTarget([
      (request, nth) => {
        const ts = kinds[Math.min(nth, kinds.length - 1)]!
        return { fn: "f", args: request.args, ts }
      },
    ])

  it("outside, failed and a satisfied ensures are each skipped; the first throw confirms with the rounds counted", async () => {
    const target = script([
      { k: "outside", reason: "call-stack RangeError: bounded recursion is a realm assumption" },
      { k: "failed", reason: "timed out after 5000 ms" },
      { k: "returned", value: 1 },
      { k: "threw", message: "boom" },
    ])
    const evidence = await replayCounterexample(MODULE_PATH, withParam, "f", { model: FIRST, depth: 3, query: "spec", exact: false }, { target })
    expect(evidence.verdict).toBe("REFUTED")
    // A re-solved model may decode to several fraction representatives, each its own request: the script is
    // consumed by request, so the throw can land in the first round or a later one.
    expect(evidence.refinements).toBeGreaterThanOrEqual(1)
    expect(evidence.replay).toEqual({ status: "thrown", detail: "boom" })
    expect(evidence.model).not.toBe(FIRST)
    // The first request is the counterexample's own input; the confirming one is the last.
    expect(target.requests[0]!.args).toEqual([-3])
    expect(target.requests).toHaveLength(4)
    expect(target.requests[3]!.args).toEqual(evidence.args)
  }, 120_000)

  it("every attempt outside the model: unconfirmed after the rounds, the first answer kept (stack never confirms)", async () => {
    const reason = "call-stack RangeError: bounded recursion is a realm assumption"
    const target = script([{ k: "outside", reason }])
    const evidence = await replayCounterexample(MODULE_PATH, withParam, "f", { model: FIRST, depth: 3, query: "spec", exact: false }, { target })
    expect(evidence.verdict).toBe("unconfirmed")
    expect(evidence.refinements).toBe(3)
    expect(evidence.reason).toMatch(/^outside the model: call-stack RangeError/)
    expect(evidence.reason).toContain("3 further model(s) re-solved with the replayed inputs blocked, none confirmed")
    expect(target.requests.length).toBeGreaterThanOrEqual(4)
  }, 120_000)

  it("an exact counterexample is replayed once and never re-solved", async () => {
    const target = script([{ k: "failed", reason: "the worker died" }])
    const evidence = await replayCounterexample(MODULE_PATH, withParam, "f", { model: FIRST, depth: 3, query: "spec", exact: true }, { target })
    expect(evidence.verdict).toBe("unconfirmed")
    expect(evidence.refinements).toBeUndefined()
    expect(target.requests).toHaveLength(1)
  })
})
