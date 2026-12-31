import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

import { enumerateFile, enumerateModel, judgeCorpusRun, MODEL_MUTANTS, MUTANT_LEAN, reachers } from "../../../scripts/drt-mutation.mjs"
import type { DrtReport, FunctionReport } from "../src/report.ts"

/* T-P4-07: the mutant enumeration of `scripts/drt-mutation.mjs` (the run
 * itself rebuilds the oracle per mutant and is the P4-EXIT measurement, not
 * a unit test). */

const REPO = resolve(import.meta.dirname, "../../..")
const APPS = "lean/TsLeanCorpus/Apps"
const files = readdirSync(join(REPO, APPS)).filter((f) => f.endsWith(".lean")).sort().map((f) => ({ file: `${APPS}/${f}`, text: readFileSync(join(REPO, APPS, f), "utf8") }))

const SAMPLE = `import TsLean
import TsLeanCorpus.Shapes

namespace TsLeanCorpus.Apps.Demo
-- generated from apps/demo.ts — do not edit
def pick {ε : Type} (a : TsLean.JsNum) (b : TsLean.JsNum) (s : TsLean.JsString) : TsLean.JsResult ε Bool :=
  do
    if (s == (TsLean.JsString.ofUtf16 "x")) then
      return true
    let lt_1 ← TsLean.JsNum.lt a (TsLean.JsNum.int 3)
    let eq_2 ← TsLean.JsNum.strictEq a b
    return (lt_1 && (s == (TsLean.JsString.ofUtf16 "y")))
end TsLeanCorpus.Apps.Demo
`

describe("drt-mutation: translator mutants (T-P4-07)", () => {
  const mutants = enumerateFile(SAMPLE, "lean/TsLeanCorpus/Apps/Demo.lean")
  const byOp = (op: string) => mutants.filter((m) => m.op === op)

  it("names each mutant by module, declaration, operator and occurrence", () => {
    expect(mutants.map((m) => m.id)).toEqual(expect.arrayContaining([
      "apps/demo.ts#pick:rel-flip:lt->le:0",
      "apps/demo.ts#pick:rel-swap:lt->gt:0",
      "apps/demo.ts#pick:const+1:0",
      "apps/demo.ts#pick:const-1:0",
      "apps/demo.ts#pick:if-negate:0",
      "apps/demo.ts#pick:eq-negate:0",
      "apps/demo.ts#pick:str-eq-negate:0",
      "apps/demo.ts#pick:drop-left-and:0",
      "apps/demo.ts#pick:drop-right-and:0",
    ]))
    expect(new Set(mutants.map((m) => m.id)).size).toBe(mutants.length)
  })

  it("rewrites exactly one site", () => {
    expect(byOp("rel-flip:lt->le")[0]!.mutated).toBe("    let lt_1 ← TsLean.JsNum.le a (TsLean.JsNum.int 3)")
    expect(byOp("const+1")[0]!.mutated).toBe("    let lt_1 ← TsLean.JsNum.lt a (TsLean.JsNum.int 4)")
    expect(byOp("const-1")[0]!.mutated).toBe("    let lt_1 ← TsLean.JsNum.lt a (TsLean.JsNum.int 2)")
    expect(byOp("if-negate")[0]!.mutated).toBe("    if ¬((s == (TsLean.JsString.ofUtf16 \"x\"))) then")
    expect(byOp("eq-negate")[0]!.mutated).toBe("    let eq_2 ← TsLeanCorpus.Mutant.strictNe a b")
    expect(byOp("drop-left-and")[0]!.mutated).toBe("    return ((s == (TsLean.JsString.ofUtf16 \"y\")))")
    expect(byOp("drop-right-and")[0]!.mutated).toBe("    return (lt_1)")
    // a string `==` inside an `if` condition is covered by if-negate, not str-eq-negate
    expect(byOp("str-eq-negate")).toHaveLength(1)
    expect(byOp("str-eq-negate")[0]!.mutated).toContain("(s != (TsLean.JsString.ofUtf16 \"y\"))")
  })

  it("enumerates the reviewer-seeded corpus flip (PredicateTree.evalTree `lt` → `le`)", () => {
    const tree = files.find((f) => f.file.endsWith("/PredicateTree.lean"))!
    const flip = enumerateFile(tree.text, tree.file).find((m) => m.id === "apps/predicate-tree.ts#evalTree:rel-flip:lt->le:0")
    expect(flip?.mutated).toMatch(/TsLean\.JsNum\.le field self\.bound/)
  })

  it("covers every relational site of the corpus with its strict/non-strict sibling", () => {
    const all = files.flatMap((f) => enumerateFile(f.text, f.file))
    const sites = files.reduce((n, f) => n + [...f.text.matchAll(/TsLean\.JsNum\.(lt|le|gt|ge)\b/g)].length, 0)
    expect(all.filter((m) => m.op.startsWith("rel-flip:")).length).toBe(sites)
    expect(sites).toBeGreaterThan(0)
  })
})

describe("drt-mutation: model mutants and reachability (T-P4-07)", () => {
  it("redirects every corpus reference of the definition, and is unreachable without one", () => {
    const model = enumerateModel([{ file: "lean/TsLeanCorpus/Apps/Demo.lean", text: SAMPLE }])
    const ne = model.find((m) => m.op === "nat-sub")!
    expect(ne.edits).toEqual([])
    const withSub = enumerateModel([{ file: "x.lean", text: "let a ← TsLean.JsNum.sub x y\nlet b ← TsLean.JsNum.sub y x\nTsLean.JsNum.subtle" }])
    const sub = withSub.find((m) => m.op === "nat-sub")!
    expect(sub.edits[0]!.hits).toBe(2)
    expect(sub.edits[0]!.text).toContain("TsLeanCorpus.Mutant.natSub x y")
    expect(sub.edits[0]!.text).toContain("TsLean.JsNum.subtle")
  })

  it("defines every replacement in the scratch mutant module", () => {
    for (const m of MODEL_MUTANTS) expect(MUTANT_LEAN).toContain(`def ${m.replacement.split(".").at(-1)}`)
    expect(MUTANT_LEAN).toContain("def strictNe")
  })

  it("runs a mutated module's declarations and every corpus module importing it", () => {
    const reach = reachers([
      { file: "lean/TsLeanCorpus/Apps/A.lean", text: "import TsLean\n-- generated from apps/a.ts\n" },
      { file: "lean/TsLeanCorpus/Apps/B.lean", text: "import TsLeanCorpus.Apps.A\n-- generated from apps/b.ts\n" },
      { file: "lean/TsLeanCorpus/Apps/C.lean", text: "import TsLeanCorpus.Apps.B\n-- generated from apps/c.ts\n" },
      { file: "lean/TsLeanCorpus/Apps/D.lean", text: "import TsLean\n-- generated from apps/d.ts\n" },
    ])
    expect(reach("lean/TsLeanCorpus/Apps/A.lean")).toEqual(["apps/a.ts", "apps/b.ts", "apps/c.ts"])
    expect(reach("lean/TsLeanCorpus/Apps/D.lean")).toEqual(["apps/d.ts"])
  })
})

describe("drt-mutation: judging a corpus mutant's run (T-P4-13)", () => {
  const fr = (key: string, outside: Record<string, number>, cases = 10): FunctionReport => {
    const out = Object.values(outside).reduce((a, b) => a + b, 0)
    return { key, seed: 1, cases, distinctInputs: cases, ok: cases - out, throw: 0, outOfModel: out, outside, outOfModelRatio: out / cases, divergences: 0, harness: 0 }
  }
  const report = (functions: FunctionReport[]): DrtReport => ({
    format: "tsl-drt-report/2", modules: [{ path: "apps/s.ts", tsirHash: "a".repeat(64) }], profile: "pr", seed: 7, casesPerFunction: 10, timeoutMs: 5000, verdict: "pass",
    totals: { exported: functions.length, compared: functions.length, functions: functions.length, cases: 10, agree: 10, ok: 10, throw: 0, outOfModel: 0, outside: {}, situations: {}, divergences: 0, flaky: 0, harness: 0 },
    functions, notRun: [], warnings: [], blindSpots: [], divergences: [], harness: [],
  })
  const baseline = report([fr("v:apps/s.ts#simplify", {}), fr("v:apps/s.ts#other", { "fail:nonIntegral": 2 })])
  const M = ["apps/s.ts"]

  it("a mutant whose only effect is a model failure where the original answered is KILLED by the outside pin (it was outside-only)", () => {
    const j = judgeCorpusRun(report([fr("v:apps/s.ts#simplify", { "fail:unsupported": 46 }), fr("v:apps/s.ts#other", { "fail:nonIntegral": 2 })]), baseline, M)
    expect(j).toMatchObject({ status: "killed", killedBy: { key: "v:apps/s.ts#simplify", kind: "outside-drift", casesToDetect: null, occurrences: 46 }, detail: "v:apps/s.ts#simplify: fail:unsupported 0 -> 46" })
  })

  it("a run with cases that were cut short says so, whether the mutant is outside-only or survived (T-P6-408)", () => {
    const text = "3 case(s) had no end and were stopped early, after others of the same function: the difference may be in one of them"
    const other = fr("v:apps/s.ts#other", { "fail:nonIntegral": 2 })
    const only = judgeCorpusRun(report([{ ...fr("v:apps/s.ts#simplify", { "div?": 6 }), cutShort: 3 }, other]), baseline, M)
    expect(only).toMatchObject({ status: "outside-only", run: { cutShort: 3 }, detail: `v:apps/s.ts#simplify: outside {} -> {"div?":6}; ${text}` })
    const looping = { ...fr("v:apps/s.ts#simplify", { "div?": 6 }), cutShort: 3 }
    expect(judgeCorpusRun(report([looping, other]), report([looping, other]), M)).toMatchObject({ status: "survived", run: { cutShort: 3 }, detail: text })
    const none = judgeCorpusRun(baseline, baseline, M)
    expect(none).toMatchObject({ status: "survived" })
    expect(none.detail).toBeUndefined()
    expect(none.run).not.toHaveProperty("cutShort")
  })

  it("an outside count that only falls, or rises only for an exempt reason (a timeout), stays outside-only; no change is survived", () => {
    expect(judgeCorpusRun(report([fr("v:apps/s.ts#simplify", {}), fr("v:apps/s.ts#other", { "fail:nonIntegral": 1 })]), baseline, M)).toMatchObject({ status: "outside-only" })
    expect(judgeCorpusRun(report([fr("v:apps/s.ts#simplify", { "div?": 1 }), fr("v:apps/s.ts#other", { "fail:nonIntegral": 2 })]), baseline, M)).toMatchObject({ status: "outside-only" })
    expect(judgeCorpusRun(baseline, baseline, M)).toMatchObject({ status: "survived" })
  })

  it("a confirmed divergence still kills first; a module with no compared case in the baseline is uncompared when nothing rose", () => {
    const diverged = { ...report([fr("v:apps/s.ts#simplify", { "fail:unsupported": 3 })]), divergences: [{ key: "v:apps/s.ts#simplify", kind: "value", status: "confirmed", caseIndex: 4, occurrences: 1, input: [], minimal: null } as unknown as DrtReport["divergences"][number]] }
    expect(judgeCorpusRun(diverged, baseline, M)).toMatchObject({ status: "killed", killedBy: { kind: "value", casesToDetect: 5 } })
    const external = report([fr("v:apps/s.ts#simplify", { "none:external": 10 })])
    expect(judgeCorpusRun(external, external, M)).toMatchObject({ status: "uncompared" })
  })

  it("a flaky or harness record is an error before outside drift can kill: the run is not a judgement of the mutant", () => {
    const risen = report([fr("v:apps/s.ts#simplify", { "fail:unsupported": 46 }), fr("v:apps/s.ts#other", { "fail:nonIntegral": 2 })])
    const flaky = { ...risen, totals: { ...risen.totals, flaky: 1 }, divergences: [{ key: "v:apps/s.ts#simplify", kind: "value", status: "flaky", caseIndex: 0, occurrences: 1, input: [], minimal: null } as unknown as DrtReport["divergences"][number]] }
    expect(judgeCorpusRun(flaky, baseline, M)).toMatchObject({ status: "error", detail: expect.stringContaining("flaky/harness records only") })
    const harness = { ...risen, totals: { ...risen.totals, harness: 1 }, harness: [{ key: "v:apps/s.ts#simplify", detail: "oracle request error" } as unknown as DrtReport["harness"][number]] }
    expect(judgeCorpusRun(harness, baseline, M)).toMatchObject({ status: "error", detail: expect.stringContaining("oracle request error") })
  })
})
