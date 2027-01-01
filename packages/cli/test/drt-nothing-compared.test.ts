import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { DRT_REPORT_FORMAT, mergeReports, modulesNotCompared } from "@ts-lean/drt/without-runner"
import type { DrtReport, FunctionReport, NotRun } from "@ts-lean/drt"
import { describe, expect, it, vi } from "vitest"
import { NOT_COMPARED_BOUNDARY, claimInvariants, notComparedDeclarations, testedDeclarations } from "../src/claims.ts"
import { NOTHING_COMPARED_EXIT, comparedLines, exitOf, exitOfBoth, owed, runDrtCommand, summaryLine, verdictLine } from "../src/commands/drt.ts"
import { renderSummary } from "../src/commands/report.ts"
import { comparedFunctions, staleComparison } from "../src/commands/verify.ts"
import { combine, plain, resum, world } from "./support/claims-world.ts"
import type { World } from "./support/claims-world.ts"

/* T-P6-411 (EL-COMP-009 §8.6, EL-COMP-013 §7): nothing compared is no agreement. The DRT says how much it compared with Node
 * and does not pass when that is nothing; a theorem about a function that no comparison reached says so and stays PROVEN. */

const REPO = resolve(import.meta.dirname, "../../..")

const ran = (key: string, over: Partial<FunctionReport> = {}): FunctionReport =>
  ({ key, seed: 1, cases: 4, distinctInputs: 4, ok: 4, throw: 0, outOfModel: 0, outside: {}, outOfModelRatio: 0, divergences: 0, harness: 0, ...over })
const outside = (key: string): FunctionReport => ran(key, { ok: 0, outOfModel: 4, outside: { "fail:unsupported": 4 }, outOfModelRatio: 1 })
const refused = (key: string): NotRun => ({ key, exported: true, reason: "no oracle: unknown has no tsl-value/0 form" })
const inner = (key: string): NotRun => ({ key, exported: false, reason: "not exported" })
/** The report a run of one process gives: `mergeReports` computes the totals and the verdict anew. */
const report = (functions: readonly FunctionReport[], notRun: readonly NotRun[], over: Partial<DrtReport> = {}): DrtReport =>
  mergeReports([{
    format: DRT_REPORT_FORMAT, modules: [], profile: "pr", seed: 7, casesPerFunction: 4, timeoutMs: 100, verdict: "pass",
    totals: { exported: 0, compared: 0, functions: 0, cases: 0, agree: 0, ok: 0, throw: 0, outOfModel: 0, outside: {}, situations: {}, divergences: 0, flaky: 0, harness: 0 },
    functions, notRun, warnings: [], blindSpots: [], divergences: [], harness: [], ...over,
  }])

it("calls that were given and not compared are told for each function, also where all were left out, and summed in the first line (T-P6-831)", () => {
  const [A, B, C] = ["v:a.ts#f", "v:b.ts#g", "v:c.ts#h"]
  const r = report([ran(A, { given: { cases: 1, ok: 1, same: 1, inexact: 2, left: { "a value holds itself": 1, "too deep": 3 } } }), ran(B, { given: { cases: 0, ok: 0, left: { "too deep": 5 } } }), ran(C, { given: { cases: 1, ok: 1 } })], [])
  expect(comparedLines(r)).toEqual([
    `drt: of the calls given for ${A}, 2 were compared (2 compared on a copy that is not exactly the input) and not compared were 4 (1 a value holds itself; 3 too deep)`,
    `drt: of the calls given for ${B}, 0 were compared and not compared were 5 (5 too deep); it was compared on drawn values only`,
  ])
  expect(summaryLine(r)).toMatch(/divergences 0, flaky 0, harness 0, calls given and not compared 9 \(1 a value holds itself; 8 too deep\), calls given and compared on a copy that is not exactly the input 2$/)
  const copied = report([ran(C, { given: { cases: 1, ok: 1, inexact: 1 } })], [])
  expect(comparedLines(copied)).toEqual([`drt: of the calls given for ${C}, 1 were compared (1 compared on a copy that is not exactly the input)`])
  expect(summaryLine(report([ran(C, { given: { cases: 1, ok: 1 } })], []))).toMatch(/harness 0$/)
})

describe("the verdict of a run says how much it compared", () => {
  const A = "v:a.ts#f"
  const B = "v:b.ts#g"
  it.each([
    ["no exported function", [], [inner(A)], "pass", 0, "drt: NOTHING TO COMPARE: no exported function was extracted (seed 7)", 0, 0],
    ["all compared", [ran(A), ran(B)], [inner("v:a.ts#k")], "pass", 0, "drt: PASS: compared 2 of 2 extracted exported functions (seed 7)", 2, 2],
    ["one that only throws is compared", [ran(A, { ok: 0, throw: 4 })], [], "pass", 0, "drt: PASS: compared 1 of 1 extracted exported function (seed 7)", 1, 1],
    ["some compared", [ran(A)], [refused(B)], "pass", 0, "drt: PASS: compared 1 of 2 extracted exported functions (seed 7)", 2, 1],
    ["none has a form on the wire", [], [refused(A), refused(B), inner("v:a.ts#k")], "nothing-compared", 3, "drt: NOTHING COMPARED: 0 of 2 extracted exported functions compared with Node, so this run says nothing about the translation (seed 7)", 2, 0],
    ["every case outside the model", [outside(A)], [], "nothing-compared", 3, "drt: NOTHING COMPARED: 0 of 1 extracted exported function compared with Node, so this run says nothing about the translation (seed 7)", 1, 0],
  ] as const)("%s", (_, functions, notRun, verdict, code, line, exported, compared) => {
    const r = report(functions, notRun)
    expect(r.verdict).toBe(verdict)
    expect(r.totals).toMatchObject({ exported, compared })
    expect(exitOf(r, true)).toBe(code)
    expect(verdictLine(r, true)).toBe(line)
    expect(exitOf(r, false)).toBe(1)
    expect(verdictLine(r, false)).toMatch(/^drt: FAIL: /)
  })

  it("a run without an exported function passes for whole modules that export nothing, not for one declaration or beside a refusal", () => {
    const none = report([], [inner(A)])
    expect(owed(none, [], 0)).toBe(none)
    expect(owed(none, ["v:a.ts"], 0)).toBe(none)
    for (const asked of [owed(none, [A], 0), owed(none, ["v:a.ts", "v:b.ts#k"], 0), owed(none, [], 1), owed(none, ["v:a.ts"], 1)]) {
      expect([asked.verdict, exitOf(asked, true)]).toEqual(["nothing-compared", 3])
      expect(verdictLine(asked, true)).toBe("drt: NOTHING COMPARED: no exported function was extracted, so this run says nothing about the translation (seed 7)")
    }
    // it changes no other verdict
    const some = report([ran(A)], [refused(B)])
    expect(owed(some, [A], 1)).toBe(some)
    const wrong = report([], [inner(A)], { harness: [{ key: A, caseIndex: 0, input: [], detail: "x" }] as unknown as DrtReport["harness"] })
    expect(owed(wrong, [A], 1)).toBe(wrong)
  })

  it.each([
    ["an inner function", "v:apps/json-depth-guard.ts#exceedsJsonDepthRec", 3, "nothing-compared", "NOTHING COMPARED: no exported function was extracted"],
    ["a class member", "v:apps/class-service-port.ts#Directory.findUser", 0, "pass", "PASS: compared 1 of 1 extracted exported function"],
    ["a function that the front end refused", "v:apps/matcher-union.ts#valueRefKind", 3, null, "NOTHING COMPARED: the front end refused all that was asked for (1 function or constant)"],
    ["a module of which the front end refused the only function", "v:apps/cross-module-tagged-error.ts", 3, null, "NOTHING COMPARED: the front end refused all that was asked for"],
    ["a name that is not there", "v:apps/json-depth-guard.ts#nope", 2, null, null],
  ] as const)("ts-lean drt --only %s", async (_, only, code, verdict, words) => {
    const out = mkdtempSync(join(tmpdir(), "tsl-nothing-"))
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      expect(await runDrtCommand(["--root", REPO, "--no-build", "--only", only, "--out", out])).toBe(code)
      const said = log.mock.calls.join("\n")
      // It says that the oracle may be older than the Lean text, in each run that takes one (T-P6-459).
      expect(said.includes("drt: --no-build: .lake/build/bin/tsl-oracle is taken as it was last built")).toBe(verdict !== null)
      if (words !== null) expect(said).toContain(`drt: ${words}`)
      expect(/PASS|NOTHING TO COMPARE/.test(said)).toBe(verdict === "pass")
      expect(verdict === null ? readdirSync(out) : JSON.parse(readFileSync(join(out, "pr.json"), "utf8")).verdict).toEqual(verdict ?? [])
    } finally {
      log.mockRestore()
      err.mockRestore()
      rmSync(out, { recursive: true, force: true })
    }
  }, 60_000)

  it("the modules of the corpus outside `apps/` are named (T-P6-459)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-outside-"))
    const golden = join(REPO, "fixtures/golden/tsir")
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const manifest = JSON.parse(readFileSync(join(golden, "manifest.json"), "utf8"))
      writeFileSync(join(dir, "lib__permission-support.tsir.json"), readFileSync(join(golden, "apps__permission-support.tsir.json"), "utf8").replaceAll("apps/", "lib/"))
      writeFileSync(join(dir, "manifest.json"), `${JSON.stringify({ ...manifest, modules: ["lib/permission-support.ts"], refused: [], typeSpans: [], realmReliances: [], schemaDomains: [] }, null, 2)}\n`)
      expect([await runDrtCommand(["--root", REPO, "--tsir", dir, "--no-build", "--out", join(dir, "out")]), err.mock.calls.join()]).toEqual([2, "drt: --only matches no declaration"])
      expect(log.mock.calls.join("\n")).toBe("drt: NOT COMPARED: 1 module outside `apps/`: lib/permission-support.ts")
    } finally {
      log.mockRestore()
      err.mockRestore()
      rmSync(dir, { recursive: true, force: true })
    }
  }, 60_000)

  it("a failure stays a failure when nothing agreed: a divergence, and a harness error", () => {
    const wrong = report([ran(A, { ok: 0, divergences: 4 })], [])
    expect([wrong.verdict, wrong.totals.compared, exitOf(wrong, true)]).toEqual(["fail", 1, 1])
    const broken = report([ran(A, { cases: 1, ok: 0, harness: 1 })], [], { harness: [{ key: A, caseIndex: 0, input: [], detail: "x" }] as unknown as DrtReport["harness"] })
    expect([broken.verdict, broken.totals.compared, exitOf(broken, true)]).toEqual(["fail", 0, 1])
    expect(NOTHING_COMPARED_EXIT).toBe(3)
    // over several zones, in either order
    expect([[0, 0], [0, 3], [3, 0], [3, 1], [1, 3], [0, 1], [1, 0]].map(([a, b]) => exitOfBoth(a!, b!))).toEqual([0, 3, 3, 1, 1, 1, 1])
  })

  it("the modules in which nothing was compared are named, unless that is the whole run; one that exports nothing is none", () => {
    const some = report([ran(A), outside("v:c.ts#h")], [refused(B), refused("v:a.ts#z"), inner("v:d.ts#k")])
    expect(modulesNotCompared(some)).toEqual(["b.ts", "c.ts"])
    expect(comparedLines(some)).toEqual(["drt: nothing was compared with Node in 2 modules: b.ts, c.ts"])
    expect(comparedLines(report([ran(A)], [inner(B)]))).toEqual([])
    expect(comparedLines(report([], [refused(B)]))).toEqual([])
  })

  it("what no case shows of a compared function is said once, with every function that it concerns (T-P6-610)", () => {
    const C = "v:a.ts#c"
    expect(comparedLines(report([ran(A, { notCompared: ["x", "y"] }), ran(C, { notCompared: ["x"] })], []))).toEqual([`drt: not compared in 2 functions: x: ${C}, ${A}`, `drt: not compared in 1 function: y: ${A}`])
  })

  it("what the front end refused is in no number, and a line says how many", () => {
    expect(comparedLines(report([], []), 1)).toEqual(["drt: 1 function or constant refused by the front end, never compared and in no number here"])
    expect(comparedLines(report([ran(A)], [refused(B)]), 3)).toEqual(["drt: nothing was compared with Node in 1 module: b.ts", "drt: 3 functions or constants refused by the front end, never compared and in no number here"])
  })
})

describe("a declaration is compared by itself or through a compared one that calls it", () => {
  it("follows the calls to their end, also round a cycle, and never backwards", () => {
    const deps = new Map([["f", ["g"]], ["g", ["h", "f"]], ["caller", ["f", "alone"]]])
    expect([...notComparedDeclarations(["f", "g", "h", "caller", "alone"], ["f"], deps, () => false)]).toEqual(["caller", "alone"])
    expect([...notComparedDeclarations(["f"], [], deps, () => false)]).toEqual(["f"])
  })

  it("a comparison that ran changed code anywhere in its reach counts for nothing", () => {
    const deps = new Map([["f", ["g"]], ["g", ["h"]], ["k", ["m"]], ["h", []]])
    const all = ["f", "g", "h", "k", "m"]
    const left = (stale: string): string[] => [...notComparedDeclarations(all, ["f", "k"], deps, (id) => id === stale)]
    expect(left("h")).toEqual(["f", "g", "h"])
    expect(left("m")).toEqual(["k", "m"])
    expect(left("f")).toEqual(["f", "g", "h"])
    expect(left("other")).toEqual([])
  })

  it("verify reads the compared functions of a report of this format that ran on the TSIR it verifies", () => {
    const now = new Map([["a.ts", "1"], ["b.ts", "2"]])
    const doc = { format: DRT_REPORT_FORMAT, modules: [{ path: "a.ts", tsirHash: "1" }, { path: "b.ts", tsirHash: "old" }], functions: [ran("v:a.ts#f"), outside("v:a.ts#g"), ran("v:a.ts#d", { ok: 0, divergences: 1 }), ran("v:b.ts#h")] }
    const left = (d: unknown): string[] => [...notComparedDeclarations(["v:a.ts#f", "v:a.ts#g", "v:a.ts#d", "v:b.ts#h", "v:c.ts#new"], testedDeclarations(comparedFunctions(d, now).fidelity), new Map([["v:a.ts#d", ["x:lib"]]]), comparedFunctions(d, now).isStale)]
    // `d` was refuted: that is no comparison that agreed, and `verify` gives it a boundary of its own (T-P6-607).
    expect(left(doc)).toEqual(["v:a.ts#g", "v:a.ts#d", "v:b.ts#h", "v:c.ts#new"])
    expect(comparedFunctions(doc, now).fidelity.get("v:a.ts#d")?.level).toBe("REFUTED")
    // `f` calls a function of the changed module: Node and Lean ran another one.
    const calls = comparedFunctions({ ...doc, modules: doc.modules }, now)
    expect([...notComparedDeclarations(["v:a.ts#f", "v:b.ts#h"], testedDeclarations(calls.fidelity), new Map([["v:a.ts#f", ["v:b.ts#h"]]]), calls.isStale)]).toEqual(["v:a.ts#f", "v:b.ts#h"])
    for (const none of [{ ...doc, format: "tsl-drt-report/1" }, null, undefined]) expect(left(none)).toHaveLength(5)
  })

  it("a report that ran on another TSIR of a module is named, with what to run (T-P6-441)", () => {
    const doc = { modules: [{ path: "a.ts", tsirHash: "1" }, { path: "b.ts", tsirHash: "old" }, { path: "gone.ts", tsirHash: "3" }] }
    expect(staleComparison("pr.json", doc, new Map([["a.ts", "1"], ["b.ts", "2"], ["new.ts", "4"]]))).toBe(
      "verify: STALE COMPARISON: pr.json ran on another TSIR of b.ts, so no comparison with Node counts there; run `pnpm ts-lean drt --profile pr`, commit pr.json, then verify again",
    )
    expect(staleComparison("pr.json", doc, new Map([["a.ts", "1"], ["b.ts", "old"]]))).toBeNull()
    expect(staleComparison("pr.json", null, new Map([["a.ts", "1"]]))).toBeNull()
  })
})

describe("a PROVEN theorem about a function that was never compared says so (tsl-claims/1)", () => {
  /** The world with a theorem about `h`, which the DRT did not run; `change` edits it before the combination. */
  const withTheorem = (id: string, change: (w: World) => void = () => {}): any => {
    const w = world()
    w.verify.declarations.find((d: any) => d.id === id).theorems = [{ name: "thm_x", status: "PROVEN" }]
    w.verify.theorems.push({ name: "thm_x", status: "PROVEN", kernelChecked: true, axioms: [], about: [id], boundaries: [], assumptions: [], hypotheses: [] })
    change(w)
    resum(w)
    return plain(combine(w))
  }
  const theoremOf = (doc: any, id: string): any => doc.declarations.find((d: any) => d.id === id).theorems.find((t: any) => t.name === "thm_x")

  it("it keeps its level, carries the boundary, and the verdict holds; the summary counts it", () => {
    const doc = withTheorem("v:b.ts#h")
    const t = theoremOf(doc, "v:b.ts#h")
    expect(t.headline.level).toBe("PROVEN")
    expect(t.boundaries).toEqual([NOT_COMPARED_BOUNDARY])
    expect(doc.verdict).toBe("pass")
    expect(claimInvariants(doc)).toEqual([])
    expect(renderSummary(doc).filter((l) => l.includes(NOT_COMPARED_BOUNDARY))).toEqual([expect.stringContaining("1 PROVEN theorem(s) are about a function that was never compared with Node")])
  })

  it("a theorem that is not PROVEN has the boundary too, and is not counted among the PROVEN ones", () => {
    const doc = withTheorem("v:b.ts#h", (w) => {
      Object.assign(w.verify.theorems.at(-1), { status: "UNPROVEN", axioms: ["sorryAx"] })
      w.verify.declarations.find((d: any) => d.id === "v:b.ts#h").theorems[0].status = "UNPROVEN"
    })
    expect(theoremOf(doc, "v:b.ts#h")).toMatchObject({ headline: { level: "UNPROVEN" }, boundaries: [NOT_COMPARED_BOUNDARY] })
    expect(renderSummary(doc).filter((l) => l.includes(NOT_COMPARED_BOUNDARY))).toEqual([])
  })

  it("a function that a compared one calls carries none, and verify's own judgement is replaced", () => {
    const stale = (w: World): void => void (w.verify.theorems.at(-1).boundaries = [NOT_COMPARED_BOUNDARY])
    const called = withTheorem("v:b.ts#h", (w) => {
      stale(w)
      w.verify.declarations.find((d: any) => d.id === "v:a.ts#f").deps = ["v:a.ts#g", "v:b.ts#h"]
    })
    expect(theoremOf(called, "v:b.ts#h").boundaries).toEqual([])
    const own = withTheorem("v:a.ts#g", stale)
    expect(theoremOf(own, "v:a.ts#g").boundaries).toEqual([])
    expect(renderSummary(own).filter((l) => l.includes(NOT_COMPARED_BOUNDARY))).toEqual([])
  })

  it("a compared caller ran the old text of a changed callee: neither counts as compared, in the document and in its check", () => {
    const doc = withTheorem("v:b.ts#h", (w) => {
      w.verify.declarations.find((d: any) => d.id === "v:a.ts#f").deps = ["v:a.ts#g", "v:b.ts#h"]
      w.drt.modules = w.drt.modules.map((m: any) => (m.path === "b.ts" ? { ...m, tsirHash: "d".repeat(64) } : m))
    })
    expect(doc.stale).toContainEqual(expect.objectContaining({ source: "drt", module: "b.ts" }))
    expect(theoremOf(doc, "v:b.ts#h").boundaries).toEqual([NOT_COMPARED_BOUNDARY])
    expect(claimInvariants(doc).filter((v) => v.includes("boundaries"))).toEqual([])
    theoremOf(doc, "v:b.ts#h").boundaries = []
    expect(claimInvariants(doc).join("\n")).toContain(`boundaries: missing ${NOT_COMPARED_BOUNDARY}`)
  })

  it("a theorem about two functions of which one was compared carries it, and the check of the document agrees", () => {
    const doc = withTheorem("v:b.ts#h", (w) => {
      w.verify.theorems.at(-1).about = ["v:a.ts#g", "v:b.ts#h"]
      w.verify.declarations.find((d: any) => d.id === "v:a.ts#g").theorems = [{ name: "thm_x", status: "PROVEN" }]
    })
    for (const id of ["v:a.ts#g", "v:b.ts#h"]) expect(theoremOf(doc, id).boundaries, id).toEqual([NOT_COMPARED_BOUNDARY])
    expect(claimInvariants(doc)).toEqual([])
  })

  it("a function that differs from Node was compared", () => {
    const doc = withTheorem("v:a.ts#f", (w) => {
      Object.assign(w.drt.functions.find((f: any) => f.key === "v:a.ts#f"), { ok: 0, divergences: 4 })
      w.drt.divergences = [{ key: "v:a.ts#f", kind: "value", status: "confirmed", input: [], replay: "x" }]
    })
    expect(theoremOf(doc, "v:a.ts#f").boundaries).toEqual(["fidelity-refuted"])
  })

  it("the gate judges the boundary again: one left out and one invented are violations", () => {
    const without = withTheorem("v:b.ts#h")
    theoremOf(without, "v:b.ts#h").boundaries = []
    expect(claimInvariants(without).join("\n")).toContain(`boundaries: missing ${NOT_COMPARED_BOUNDARY}`)
    const invented = withTheorem("v:a.ts#g")
    theoremOf(invented, "v:a.ts#g").boundaries = [NOT_COMPARED_BOUNDARY]
    expect(claimInvariants(invented).join("\n")).toContain(`boundaries: carries ${NOT_COMPARED_BOUNDARY}`)
  })
})

describe("the committed PR report of the corpus", () => {
  it("has the numbers of its own rows, and passes", () => {
    const pin = JSON.parse(readFileSync(join(REPO, ".reports/tsl/drt/pr.json"), "utf8")) as DrtReport
    expect(pin.format).toBe(DRT_REPORT_FORMAT)
    expect(pin.verdict).toBe("pass")
    expect(mergeReports([pin]).totals).toEqual(pin.totals)
  })
})
