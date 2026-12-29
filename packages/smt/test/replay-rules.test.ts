// T-RUN-02 (D-06 Decision 8, spec 010 §7): the replay confirmation rules,
// tested through `replayCounterexample` with a SCRIPTED target. No module is
// loaded and no worker is spawned: the rules are exercised as rules. Every row
// of the table is one TsReplay the target can answer.

import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { RESULT_LOCAL } from "@ts-lean/tsir"
import { replayCounterexample } from "../src/reify.ts"
import type { LeanReplay, TsReplay } from "../src/replay-target.ts"
import type { ReplayStatus } from "../src/reify.ts"
import { scriptedTarget, type ScriptedRow } from "./support/scripted-target.ts"
import { SOLVER_TIMEOUT_MS } from "./support/solver-bound.ts"

const SPAN = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const numVar = (name: string): TsirExpr => ({ k: "var", ref: `l:${name}`, type: NUM, span: SPAN }) as unknown as TsirExpr
const resultVar = { k: "var", ref: RESULT_LOCAL, type: NUM, span: SPAN } as unknown as TsirExpr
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
const GE = [num("ge", resultVar, numVar("x"))]
const dec = moduleOf("dec", GE)
const row = (ts: TsReplay, args: readonly unknown[] = [0]): ScriptedRow => ({ fn: "dec", args, ts })

describe("the TS side of replay (D-06 Decision 8)", () => {
  describe("threw", () => {
    it("confirms (spec query): the bounded encoding has no throwing path", async () => {
      const target = scriptedTarget([row({ k: "threw", message: "boom" })])
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence.confirmed).toBe(true)
      expect(evidence.replay).toEqual({ status: "thrown", detail: "boom" })
      expect(evidence.args).toEqual([0])
    })
    it("confirms (no-fail query), whatever the exact flag says", async () => {
      for (const exact of [true, false, undefined]) {
        const target = scriptedTarget([row({ k: "threw", message: "x must be positive" })])
        const evidence = await replayCounterexample(MODULE_PATH, moduleOf("dec", null), "dec", { model: MODEL, depth: 1, query: "no-fail", ...exactOf(exact) }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
        expect(evidence.confirmed).toBe(true)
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
          const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, query, ...exactOf(exact) }, { target, refine: 0, timeoutMs: SOLVER_TIMEOUT_MS })
          expect(evidence.confirmed).toBe(false)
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
        const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
        expect(evidence.confirmed).toBe(false)
        expect(evidence.reason).toBe(`replay failed: ${reason}`)
        expect(evidence.replay).toEqual({ status: "failed", detail: reason })
      }
    })
  })

  describe("timeout (the call did not finish): unconfirmed, its own status, the reason wording unchanged", () => {
    it("is `timeout`, not `failed`, and not a throw", async () => {
      const target = scriptedTarget([row({ k: "timeout", reason: "timed out after 5000 ms" })])
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence.confirmed).toBe(false)
      expect(evidence.reason).toBe("replay failed: timed out after 5000 ms")
      expect(evidence.replay).toEqual({ status: "timeout", detail: "timed out after 5000 ms" })
    })
  })

  describe("replay.status is the closed set the report's replayStatus is (spec 010 §7)", () => {
    const CASES: ReadonlyArray<readonly [TsReplay, ReplayStatus, boolean]> = [
      [{ k: "returned", value: -1 }, "ok", true],
      [{ k: "threw", message: "boom" }, "thrown", true],
      [{ k: "outside", reason: "stack" }, "outside", false],
      [{ k: "failed", reason: "died" }, "failed", false],
      [{ k: "timeout", reason: "timed out after 1 ms" }, "timeout", false],
    ]
    for (const [ts, status, confirmed] of CASES) {
      it(`${ts.k} -> ${status} (${confirmed ? "confirmed" : "not confirmed"})`, async () => {
        const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target: scriptedTarget([row(ts)]), refine: 0, timeoutMs: SOLVER_TIMEOUT_MS })
        expect(evidence.replay.status).toBe(status)
        expect(evidence.confirmed).toBe(confirmed)
      })
    }
    it("a replay that never ran (an undecodable model, a missing function) is `failed`, never a status that could confirm", async () => {
      const target = scriptedTarget([])
      const bad = await replayCounterexample(MODULE_PATH, dec, "dec", { model: "(define-fun |v:l:x| () JsNum\n  (seq.unit jsNaN))", depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(bad.replay.status).toBe("failed")
      expect(bad.lean).toEqual({ k: "skipped", reason: "the replay did not run" })
    })
  })

  describe("returned", () => {
    it("violating an ensures confirms; the evidence carries the real result", async () => {
      const target = scriptedTarget([row({ k: "returned", value: -1 })])
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence.confirmed).toBe(true)
      expect(evidence.reason).toBe("an ensures clause is violated by the real result")
      expect(evidence.replay).toEqual({ status: "ok", detail: -1 })
    })

    it("an equality ensures records what it demanded (T-PS-20)", async () => {
      const eq = moduleOf("dec", [num("eq", resultVar, num("add", numVar("x"), lit(1)))])
      const target = scriptedTarget([row({ k: "returned", value: 7 })])
      const evidence = await replayCounterexample(MODULE_PATH, eq, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence.confirmed).toBe(true)
      expect(evidence.expected).toEqual({ value: 1 })
    })

    it("satisfying every ensures is unconfirmed: an encoder bug when the counterexample was exact", async () => {
      for (const exact of [true, undefined]) {
        const target = scriptedTarget([row({ k: "returned", value: 5 })])
        const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, ...exactOf(exact) }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
        expect(evidence.confirmed).toBe(false)
        expect(evidence.reason).toBe("encoder bug: the real result satisfies every ensures (the encoding disagrees with real TypeScript)")
      }
    })

    it("satisfying every ensures is unconfirmed: a havoc artifact when the counterexample was inexact", async () => {
      const target = scriptedTarget([row({ k: "returned", value: 5 })])
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, exact: false }, { target, refine: 0, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence.confirmed).toBe(false)
      expect(evidence.reason).toMatch(/^not confirmed \(havoc over-approximation\): the real result satisfies every ensures/)
    })

    it("no-fail: a safe integer is unconfirmed, a non-safe result confirms", async () => {
      const nofail = moduleOf("dec", null)
      const safe = scriptedTarget([row({ k: "returned", value: 9007199254740991 })])
      const unconfirmed = await replayCounterexample(MODULE_PATH, nofail, "dec", { model: MODEL, depth: 1, query: "no-fail" }, { target: safe, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(unconfirmed.confirmed).toBe(false)
      expect(unconfirmed.reason).toContain("the real result 9007199254740991 is a safe integer")
      for (const value of [Number.NaN, Infinity, -Infinity, 2 ** 53, 0.5, 1n, "s", undefined]) {
        const target = scriptedTarget([row({ k: "returned", value })])
        const evidence = await replayCounterexample(MODULE_PATH, nofail, "dec", { model: MODEL, depth: 1, query: "no-fail" }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
        expect(evidence.confirmed, String(value)).toBe(true)
        expect(evidence.reason).toBe(`the real result ${String(value)} is not a safe integer`)
      }
    })

    it("the ensures are evaluated on the very value the target returned (no copy)", async () => {
      const live = { n: 1 }
      const field = { k: "field", obj: resultVar, name: "n", optionalChain: false, type: NUM, span: SPAN } as unknown as TsirExpr
      const mod = moduleOf("dec", [num("eq", field, lit(2))])
      const target = scriptedTarget([row({ k: "returned", value: live })])
      const evidence = await replayCounterexample(MODULE_PATH, mod, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence.confirmed).toBe(true)
      expect(evidence.replay.detail).toBe(live)
    })
  })

  describe("what is asked of the target", () => {
    it("one request per attempt, with the absolute module path, the function and the reified arguments", async () => {
      const target = scriptedTarget([row({ k: "returned", value: -1 })])
      await replayCounterexample("rel/index.ts", dec, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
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
      const evidence = await replayCounterexample(MODULE_PATH, mod, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence.confirmed).toBe(false)
      expect(evidence.reason).toContain("violate the requires")
      expect(target.requests).toEqual([])
    })

    it("a model that does not reify, a missing function and a missing ensures are never replayed", async () => {
      const target = scriptedTarget([])
      const bad = await replayCounterexample(MODULE_PATH, dec, "dec", { model: "(define-fun |v:l:x| () JsNum\n  (seq.unit jsNaN))", depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(bad.confirmed).toBe(false)
      expect(bad.reason).toContain("not a JsNum value")
      const missing = await replayCounterexample(MODULE_PATH, dec, "nope", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(missing.reason).toContain("function nope not found")
      const noSpec = await replayCounterexample(MODULE_PATH, moduleOf("dec", null), "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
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
    it(`${first.k} on the model's magnitude, a throw on a representative: confirmed`, async () => {
      const target = scriptedTarget([row(first, [3.5]), row({ k: "threw", message: "boom" }, [0.5])])
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: FRACTION, depth: 1, exact: true }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence.confirmed).toBe(true)
      expect(evidence.args).toEqual([0.5])
      expect(target.requests.map((r) => r.args)).toEqual([[3.5], [0.5]])
    })
  }

  it("every decoding outside the model: unconfirmed, with the last attempt's reason", async () => {
    const reason = "call-stack RangeError: bounded recursion is a realm assumption"
    const target = scriptedTarget([(request) => ({ fn: "dec", args: request.args, ts: { k: "outside", reason } })])
    const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: FRACTION, depth: 1, exact: true }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(false)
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
    ...moduleOf("f", [num("gt", resultVar, lit(0))], [], [{ k: "if", cond: num("gt", numVar("a"), lit(0)), then: [ret(neg1)], else: [] } as TsirStmt, ret(lit(1))]),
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
    const evidence = await replayCounterexample(MODULE_PATH, withParam, "f", { model: FIRST, depth: 3, query: "spec", exact: false }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(true)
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
    const evidence = await replayCounterexample(MODULE_PATH, withParam, "f", { model: FIRST, depth: 3, query: "spec", exact: false }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(false)
    expect(evidence.refinements).toBe(3)
    expect(evidence.reason).toMatch(/^outside the model: call-stack RangeError/)
    expect(evidence.reason).toContain("3 further model(s) re-solved with the replayed inputs blocked, none confirmed")
    expect(target.requests.length).toBeGreaterThanOrEqual(4)
  }, 120_000)

  it("an exact counterexample is replayed once and never re-solved", async () => {
    const target = script([{ k: "failed", reason: "the worker died" }])
    const evidence = await replayCounterexample(MODULE_PATH, withParam, "f", { model: FIRST, depth: 3, query: "spec", exact: true }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(false)
    expect(evidence.refinements).toBeUndefined()
    expect(target.requests).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// T-RUN-03 (D-06 Decision 7): the Lean side never changes a verdict; it adds a finding.
// ---------------------------------------------------------------------------

describe("the TS/Lean table (D-06 Decision 7): the verdict is the TS side's alone, the Lean side adds findings", () => {
  const diverge = (kind = "ok/ok"): LeanReplay => ({ k: "diverge", kind, ts: "ok 3", lean: '{"ok":4}' })
  const REQUEST = '{"fn":"v:index.ts#dec","args":[{"int":"0"}]}'
  const confirms: TsReplay = { k: "returned", value: -1 } // violates `__result >= x` at x = 0
  const satisfies: TsReplay = { k: "returned", value: 5 }

  type Expectation = "none" | "translation-divergence" | "harness"
  const TABLE: ReadonlyArray<readonly [string, TsReplay, LeanReplay, boolean, Expectation]> = [
    ["confirms / agree", confirms, { k: "agree" }, true, "none"],
    ["confirms / diverge", confirms, diverge(), true, "translation-divergence"],
    ["confirms / outside", confirms, { k: "outside", reason: "fail:unsupported" }, true, "none"],
    ["confirms / skipped", confirms, { k: "skipped", reason: "disabled" }, true, "none"],
    ["a throw confirms / diverge", { k: "threw", message: "boom" }, diverge("error/ok"), true, "translation-divergence"],
    ["does not confirm / diverge", satisfies, diverge(), false, "translation-divergence"],
    ["does not confirm / agree", satisfies, { k: "agree" }, false, "none"],
    ["does not confirm / outside", satisfies, { k: "outside", reason: "div?" }, false, "none"],
    ["does not confirm / skipped", satisfies, { k: "skipped", reason: "no oracle entry: refused" }, false, "none"],
    ["outside / diverge from a captured value", { k: "outside", reason: "erased" }, diverge("shape"), false, "translation-divergence"],
    ["failed / diverge from a captured value", { k: "failed", reason: "died" }, diverge("shape"), false, "translation-divergence"],
    ["outside / agree", { k: "outside", reason: "erased" }, { k: "agree" }, false, "none"],
    ["failed / skipped", { k: "failed", reason: "died" }, { k: "skipped", reason: "x" }, false, "none"],
    // One rule (review F3): `lean` is `diverge` exactly when the attempt has a translation-divergence finding. A target
    // with no TS value to compare (the call timed out) reports `outside` (the cli adapter does), which records none.
    ["timeout / diverge (timeout/ok) is still a divergence finding", { k: "timeout", reason: "timed out" }, diverge("timeout/ok"), false, "translation-divergence"],
    ["failed / diverge (timeout/throw) is still a divergence finding", { k: "failed", reason: "died" }, diverge("timeout/throw"), false, "translation-divergence"],
    ["timeout / outside (what the adapter reports for timeout/ok)", { k: "timeout", reason: "timed out" }, { k: "outside", reason: "timeout/ok: the TypeScript call timed out, so no TypeScript value was captured to compare with the model's answer" }, false, "none"],
    ["confirms / harness", confirms, { k: "harness", detail: "oracle protocol violation" }, true, "harness"],
    ["does not confirm / harness", satisfies, { k: "harness", detail: "ambiguity" }, false, "harness"],
    ["failed / harness", { k: "failed", reason: "died" }, { k: "harness", detail: "node runner: died" }, false, "harness"],
  ]

  for (const [name, ts, lean, confirmed, finding] of TABLE) {
    it(`${name}: ${confirmed ? "confirmed" : "not confirmed"}, finding ${finding}`, async () => {
      const target = scriptedTarget([{ fn: "dec", args: [0], ts, lean, request: REQUEST }])
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, exact: true }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence.confirmed).toBe(confirmed)
      // The Lean side is recorded as it was, whatever it said.
      expect(evidence.lean).toEqual(lean)
      expect(evidence.request).toBe(REQUEST)
      expect(evidence.findings.map((f) => f.k)).toEqual(finding === "none" ? [] : [finding])
      // The row's `lean` and its findings never disagree: diverge <=> a translation-divergence finding.
      expect(lean.k === "diverge").toBe(evidence.findings.some((f) => f.k === "translation-divergence"))
      if (finding === "translation-divergence" && lean.k === "diverge") {
        expect(evidence.findings[0]).toEqual({ k: "translation-divergence", args: [0], request: REQUEST, kind: lean.kind, ts: lean.ts, lean: lean.lean })
      }
      if (finding === "harness" && lean.k === "harness") expect(evidence.findings[0]).toEqual({ k: "harness", args: [0], detail: lean.detail })
    })
  }

  it("the Lean side never upgrades or downgrades: every Lean answer gives the confirmation the TS side alone gives", async () => {
    const answers: LeanReplay[] = [{ k: "agree" }, diverge(), diverge("shape"), { k: "outside", reason: "div?" }, { k: "harness", detail: "h" }, { k: "skipped", reason: "s" }]
    for (const ts of [confirms, satisfies, { k: "threw", message: "boom" }, { k: "outside", reason: "o" }, { k: "failed", reason: "f" }, { k: "timeout", reason: "t" }] as const) {
      const confirmations = new Set<boolean>()
      const reasons = new Set<string | undefined>()
      for (const lean of answers) {
        const target = scriptedTarget([{ fn: "dec", args: [0], ts, lean }])
        const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, exact: true }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
        confirmations.add(evidence.confirmed)
        reasons.add(evidence.reason)
        expect(evidence.replay.status).toBe(ts.k === "returned" ? "ok" : ts.k === "threw" ? "thrown" : ts.k)
      }
      expect([...confirmations], JSON.stringify(ts)).toHaveLength(1)
      expect([...reasons], JSON.stringify(ts)).toHaveLength(1)
    }
  })

  it("an attempt that never reached the target records a skipped Lean side and no finding", async () => {
    const mod = moduleOf("dec", GE, [num("gt", numVar("x"), lit(5))])
    const evidence = await replayCounterexample(MODULE_PATH, mod, "dec", { model: MODEL, depth: 1 }, { target: scriptedTarget([]), timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence).toMatchObject({ lean: { k: "skipped", reason: "the replay did not run" }, findings: [], faults: [], request: null })
  })
})

describe("findings and faults accumulate across every attempt (fraction sets and block-and-re-solve rounds)", () => {
  const FRACTION = "(define-fun |v:l:x| () JsNum\n  (jsFrac 3 (/ 1.0 2.0)))"
  const diverge = (ts: string): LeanReplay => ({ k: "diverge", kind: "ok/ok", ts, lean: "L" })

  it("every fraction decoding's divergence is kept, in order, whichever attempt confirms", async () => {
    const target = scriptedTarget([
      { fn: "dec", args: [3.5], ts: { k: "returned", value: 99 }, lean: diverge("first"), request: "r1" },
      { fn: "dec", args: [0.5], ts: { k: "threw", message: "boom" }, lean: diverge("second"), request: "r2" },
    ])
    const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: FRACTION, depth: 1, exact: true }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(true)
    expect(evidence.args).toEqual([0.5])
    expect(evidence.findings.map((f) => (f.k === "translation-divergence" ? [f.ts, f.args] : f.k))).toEqual([["first", [3.5]], ["second", [0.5]]])
    // The reported attempt (the confirming one) is the one whose Lean side and request line the evidence carries.
    expect(evidence.lean).toEqual(diverge("second"))
    expect(evidence.request).toBe("r2")
  })

  it("block-and-re-solve rounds keep adding findings; the reported attempt stays the first model's when none confirms", async () => {
    const f = {
      ...moduleOf("f", [num("gt", resultVar, lit(0))], [], [{ k: "if", cond: num("gt", numVar("a"), lit(0)), then: [{ k: "return", value: { k: "num", op: "neg", args: [lit(1)], type: NUM, span: SPAN } } as TsirStmt], else: [] } as TsirStmt, { k: "return", value: lit(1) } as TsirStmt]),
    } as unknown as TsirModule
    const withParam = { ...f, functions: [{ ...f.functions[0]!, params: [{ id: "l:a", name: "a", type: NUM }] } as unknown as TsirFunction] } as unknown as TsirModule
    const target = scriptedTarget([
      (request, nth) => ({ fn: "f", args: request.args, ts: { k: "outside", reason: "stack" }, lean: diverge(`attempt ${nth}`), request: `req ${nth}` }),
    ])
    const evidence = await replayCounterexample(MODULE_PATH, withParam, "f", { model: "(define-fun |v:l:a| () JsNum\n  (jsInt (- 3)))", depth: 3, query: "spec", exact: false }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(false)
    expect(evidence.refinements).toBe(3)
    // One finding per request, in request order, across the first model and the three rounds.
    expect(evidence.findings).toHaveLength(target.requests.length)
    expect(target.requests.length).toBeGreaterThanOrEqual(4)
    expect(evidence.findings.map((x) => (x.k === "translation-divergence" ? x.ts : x.k))).toEqual(target.requests.map((_, i) => `attempt ${i}`))
    expect(evidence.lean).toEqual(diverge("attempt 0"))
    expect(evidence.request).toBe("req 0")
  }, 120_000)
})

describe("runner faults (D-06 A1) are recorded and never change a verdict (spec 010 §7)", () => {
  const rejection = { message: "rej", afterCall: -1 }

  it("a confirming replay that leaked a rejection is confirmed with its fault, never a clean confirmation", async () => {
    const clean = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target: scriptedTarget([row({ k: "returned", value: -1 })]), timeoutMs: SOLVER_TIMEOUT_MS })
    const leaky = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target: scriptedTarget([{ ...row({ k: "returned", value: -1 }), faults: [rejection] }]), timeoutMs: SOLVER_TIMEOUT_MS })
        expect(leaky.confirmed).toBe(true)
    expect(leaky.reason).toBe(clean.reason)
    expect(leaky.replay).toEqual(clean.replay)
    expect(leaky.faults).toEqual([rejection])
    expect(leaky.findings).toEqual([{ k: "fault", args: [0], message: "rej", afterCall: -1 }])
    // The leak-free run has neither.
    expect(clean.faults).toEqual([])
    expect(clean.findings).toEqual([])
  })

  it("an unconfirmed replay keeps its faults too, and a fault does not turn it into anything else", async () => {
    for (const ts of [{ k: "returned", value: 5 }, { k: "threw", message: "boom" }, { k: "outside", reason: "o" }, { k: "failed", reason: "f" }, { k: "timeout", reason: "t" }] as const) {
      const without = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, exact: true }, { target: scriptedTarget([row(ts)]), timeoutMs: SOLVER_TIMEOUT_MS })
      const withFault = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, exact: true }, { target: scriptedTarget([{ ...row(ts), faults: [rejection] }]), timeoutMs: SOLVER_TIMEOUT_MS })
      expect(withFault.confirmed, ts.k).toBe(without.confirmed)
      expect(withFault.reason, ts.k).toBe(without.reason)
      expect(withFault.faults, ts.k).toEqual([rejection])
    }
  })

  it("one entry per message per attempt: the same rejection twice in one attempt is named once", async () => {
    const twice = { ...row({ k: "returned", value: -1 }), faults: [rejection, { message: "rej", afterCall: 0 }, { message: "tick", afterCall: 0 }] }
    const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target: scriptedTarget([twice]), timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.faults).toEqual([rejection, { message: "tick", afterCall: 0 }])
    expect(evidence.findings.filter((f) => f.k === "fault")).toHaveLength(2)
  })

  it("what the target could not decide is a harness finding, never a fault of the module, and changes no verdict (T-P6-281)", async () => {
    const reason = "whether the module leaves a runner fault is undecided"
    for (const ts of [{ k: "returned", value: -1 }, { k: "returned", value: 5 }] as const) {
      const scripted = scriptedTarget([{ ...row(ts), faults: [rejection] }])
      const undecided = { replay: async (request: Parameters<typeof scripted.replay>[0]) => ({ ...(await scripted.replay(request)), undecided: [reason, reason] }) }
      const decided = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, exact: true }, { target: scripted, timeoutMs: SOLVER_TIMEOUT_MS })
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, exact: true }, { target: undecided, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence).toEqual({ ...decided, findings: [{ k: "harness", args: [0], detail: reason }, ...decided.findings] })
      expect(evidence.faults).toEqual([rejection])
    }
  })

  it("faults accumulate across the fraction decodings and the block-and-re-solve rounds, in order", async () => {
    const FRACTION = "(define-fun |v:l:x| () JsNum\n  (jsFrac 3 (/ 1.0 2.0)))"
    const fractions = await replayCounterexample(
      MODULE_PATH,
      dec,
      "dec",
      { model: FRACTION, depth: 1, exact: true },
      { target: scriptedTarget([{ ...row({ k: "returned", value: 99 }, [3.5]), faults: [{ message: "first", afterCall: -1 }] }, { ...row({ k: "threw", message: "boom" }, [0.5]), faults: [{ message: "second", afterCall: -1 }] }]), timeoutMs: SOLVER_TIMEOUT_MS },
    )
    expect(fractions.confirmed).toBe(true)
    expect(fractions.faults.map((f) => f.message)).toEqual(["first", "second"])
    expect(fractions.findings.map((f) => (f.k === "fault" ? f.message : f.k))).toEqual(["first", "second"])

    const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
    const f = moduleOf("f", [num("gt", resultVar, lit(0))], [], [{ k: "if", cond: num("gt", numVar("a"), lit(0)), then: [ret({ k: "num", op: "neg", args: [lit(1)], type: NUM, span: SPAN } as unknown as TsirExpr)], else: [] } as TsirStmt, ret(lit(1))])
    const withParam = { ...f, functions: [{ ...f.functions[0]!, params: [{ id: "l:a", name: "a", type: NUM }] } as unknown as TsirFunction] } as unknown as TsirModule
    const target = scriptedTarget([(request, nth) => ({ fn: "f", args: request.args, ts: { k: "outside", reason: "stack" }, faults: [{ message: `leak ${nth}`, afterCall: nth - 1 }] })])
    const rounds = await replayCounterexample(MODULE_PATH, withParam, "f", { model: "(define-fun |v:l:a| () JsNum\n  (jsInt (- 3)))", depth: 3, query: "spec", exact: false }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(rounds.confirmed).toBe(false)
    expect(rounds.faults.map((x) => x.message)).toEqual(target.requests.map((_, i) => `leak ${i}`))
    expect(rounds.refinements).toBe(3)
  }, 120_000)
})

describe("a declaration that the target cannot call (T-P6-628)", () => {
  const unable = { ...scriptedTarget([]), unable: () => "nobody can call it" }

  it("is not run and no other model is asked for, whatever the exact flag says; the model's input is shown", async () => {
    for (const exact of [true, false, undefined]) {
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1, ...exactOf(exact) }, { target: unable, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence).toMatchObject({
        confirmed: false, args: [0], reason: "not replayed: nobody can call it", replay: { status: "failed", detail: "nobody can call it" },
        lean: { k: "skipped", reason: "not replayed: nobody can call it" }, findings: [], faults: [], request: null,
      })
      expect(evidence.refinements).toBeUndefined()
    }
    expect(unable.requests).toEqual([])
  })

  it("says the same of a model that does not decode, without an input", async () => {
    const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model: "(define-fun |v:l:x| () Int\n  oops)", depth: 1 }, { target: unable, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence).toMatchObject({ confirmed: false, args: [], reason: "not replayed: nobody can call it" })
  })

  it("where no function of this name is found, no other value of the model and no other model is tried; what the module left is kept", async () => {
    const FRACTION = "(define-fun |v:l:x| () JsNum\n  (jsFrac 3 (/ 1.0 2.0)))"
    for (const model of [FRACTION, MODEL]) {
      const target = scriptedTarget([(request) => ({ ...row({ k: "absent", reason: "no such export" }, request.args), lean: { k: "skipped", reason: "not replayed: no such export" }, faults: [{ message: "left", afterCall: 0 }] })])
      const evidence = await replayCounterexample(MODULE_PATH, dec, "dec", { model, depth: 1, exact: false }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence).toMatchObject({ confirmed: false, reason: "not replayed: no such export", replay: { status: "failed", detail: "no such export" }, findings: [{ k: "fault", message: "left" }] })
      expect(evidence.refinements).toBeUndefined()
      expect(target.requests).toHaveLength(1)
    }
  })

  it("a target that can call it is asked", async () => {
    const target = { ...scriptedTarget([row({ k: "threw", message: "boom" })]), unable: () => undefined }
    expect((await replayCounterexample(MODULE_PATH, dec, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })).confirmed).toBe(true)
  })
})
