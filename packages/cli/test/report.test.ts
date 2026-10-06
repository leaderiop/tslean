import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { combineClaims } from "../src/claims.ts"
import { runReport } from "../src/commands/report.ts"
import { combine, plain, resum, world } from "./support/claims-world.ts"
import type { World } from "./support/claims-world.ts"

/** T-CLAIM-05: `ts-lean report` and its gate, on hand-built evidence documents (no process, no Lean): the command
 * and the gate's `main` run in this process. The corpus run is check step 90. */
const gate: any = await import(pathToFileURL(join(process.cwd(), "scripts/check-report-claims.mjs")).href)

let dir: string
let out: string[]
let err: string[]
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tsl-report-test-"))
  out = []
  err = []
  vi.spyOn(console, "log").mockImplementation((...a) => void out.push(a.join(" ")))
  vi.spyOn(console, "error").mockImplementation((...a) => void err.push(a.join(" ")))
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(dir, { recursive: true, force: true })
})

const put = (name: string, value: unknown): string => {
  const file = join(dir, name)
  writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value))
  return file
}
const files = (w: World, extra: Record<string, unknown> = {}) => ({
  verify: put("verify.json", extra.verify ?? w.verify),
  smt: put("smt.json", extra.smt ?? w.smt),
  drt: put("drt.json", extra.drt ?? w.drt),
  divergences: put("divergences.json", extra.divergences ?? w.divergences),
})
const report = async (w: World, extra: Record<string, unknown> = {}, outName = "claims.json"): Promise<number> => {
  const f = files(w, extra)
  return runReport(["--verify", f.verify, "--smt", f.smt, "--drt", f.drt, "--divergences", f.divergences, "--out", join(dir, outName)])
}
const written = (name = "claims.json"): any => JSON.parse(readFileSync(join(dir, name), "utf8"))
const checkFile = (doc: unknown): number => {
  err.length = 0
  out.length = 0
  return gate.main([put(`doc-${Math.random().toString(36).slice(2)}.json`, doc)])
}
const refuted = (over: Record<string, unknown> = {}) => ({ module: "a.ts", fn: "f", verdict: "REFUTED", query: "spec", input: { x: { int: "1" } }, result: { k: "ok" }, replayStatus: "ok", ...over })
const decl = (doc: any, id: string): any => doc.declarations.find((d: any) => d.id === id)

describe("ts-lean report", () => {
  it("writes the canonical tsl-claims/0 of clean evidence (exit 0) and prints a summary per level", async () => {
    expect(await report(world())).toBe(0)
    const doc = written()
    expect(doc.format).toBe("tsl-claims/0")
    expect(doc.verdict).toBe("pass")
    expect(doc.inputs.verify.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(doc.inputs.divergences.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(readFileSync(join(dir, "claims.json"), "utf8")).toBe(`${JSON.stringify(sortKeys(doc), null, 2)}\n`)
    const text = out.join("\n")
    for (const level of ["PROVEN", "BOUNDED", "TESTED", "REFUTED", "ASSUMED", "unconfirmed", "unknown", "untested", "stale"]) expect(text).toContain(`${level}: `)
    expect(text).toContain("TESTED: 2")
    expect(text).toContain("report: verdict pass")
  })
  it("every level appears: PROVEN with its ASSUMED, BOUNDED(N), TESTED(K, seed) with outOfModel, REFUTED from smt and from drt, and the non-claims", async () => {
    const w = world()
    w.smt.functions = [
      { module: "a.ts", fn: "f", verdict: "BOUNDED", query: "spec", depth: 3 },
      { module: "a.ts", fn: "g", verdict: "unconfirmed", query: "spec", reason: "did not reproduce", input: { x: { int: "2" } }, result: { k: "ok" }, replayStatus: "ok" },
      { module: "b.ts", fn: "h", verdict: "REFUTED", query: "spec", input: { x: { int: "3" } }, result: { k: "thrown" }, replayStatus: "thrown" },
    ]
    w.verify.declarations.find((d: any) => d.id === "v:b.ts#h").deps = []
    w.drt.divergences = [{ key: "v:a.ts#g", kind: "value", status: "confirmed", input: [], replay: "r" }]
    w.drt.functions[1].divergences = 1
    w.drt.verdict = "fail"
    w.divergences.divergences = w.drt.divergences
    resum(w)
    expect(await report(w)).toBe(1)
    const doc = written()
    expect(decl(doc, "v:a.ts#f").spec.headline).toEqual({ level: "BOUNDED", depth: 3 })
    expect(decl(doc, "v:a.ts#f").fidelity.headline).toEqual({ level: "TESTED", cases: 10, seed: 7, profile: "pr", outOfModel: 1 })
    expect(decl(doc, "v:a.ts#f").theorems[0].headline).toEqual({ level: "PROVEN" })
    expect(decl(doc, "v:a.ts#f").assumed).toHaveLength(1)
    expect(decl(doc, "v:a.ts#g").spec.headline.level).toBe("unconfirmed")
    expect(decl(doc, "v:a.ts#g").fidelity.headline.level).toBe("REFUTED")
    expect(decl(doc, "v:b.ts#h").spec.headline.level).toBe("REFUTED")
    expect(decl(doc, "v:b.ts#h").fidelity.headline.level).toBe("untested")
    expect(doc.summary).toMatchObject({ PROVEN: 1, BOUNDED: 1, TESTED: 1, REFUTED: 2, unconfirmed: 1, untested: 1, ASSUMED: 1 })
    expect(out.join("\n")).toContain("report: FAIL: v:b.ts#h: spec is REFUTED")
    expect(gate.checkClaims(doc).length).toBeGreaterThan(0)
  })
  it("a stale smt module (hash differs): the verdict fails (exit 1) and stale lists it", async () => {
    const w = world()
    w.smt.modules = [{ path: "a.ts", tsirHash: "c".repeat(64) }, w.smt.modules[1]]
    resum(w)
    expect(await report(w)).toBe(1)
    expect(written().stale).toEqual([{ source: "smt", module: "a.ts", reason: expect.stringContaining("changed since the evidence was produced") }])
  })
  it("a REFUTED spec beside a BOUNDED from another source is a contradiction: exit 1", async () => {
    const w = world()
    w.smt.functions = [{ module: "a.ts", fn: "f", verdict: "BOUNDED", query: "spec", depth: 3 }, refuted()]
    resum(w)
    expect(await report(w)).toBe(1)
    expect(written().contradictions).toEqual([{ id: "v:a.ts#f", property: "spec", levels: ["BOUNDED", "REFUTED"] }])
  })
  it("a theorem about f whose dependency g has REFUTED fidelity gets the boundary fidelity-refuted: exit 1", async () => {
    const w = world()
    w.drt.divergences = [{ key: "v:a.ts#g", kind: "value", status: "confirmed", input: [], replay: "r" }]
    w.drt.functions[1].divergences = 1
    w.drt.verdict = "fail"
    w.divergences.divergences = w.drt.divergences
    resum(w)
    expect(await report(w)).toBe(1)
    expect(decl(written(), "v:a.ts#f").theorems[0].boundaries).toContain("fidelity-refuted")
  })
  it("two runs on the same inputs write byte-identical output", async () => {
    const w = world()
    await report(w, {}, "one.json")
    await report(w, {}, "two.json")
    expect(readFileSync(join(dir, "one.json"), "utf8")).toBe(readFileSync(join(dir, "two.json"), "utf8"))
  })
  it("a tsl-report/0 input exits 2 with the message and writes nothing", async () => {
    const w = world()
    expect(await report(w, { verify: { ...w.verify, format: "tsl-report/0" } })).toBe(2)
    expect(err.join("\n")).toContain("unsupported document: tsl-report/0 (regenerate the report: ts-lean verify --gate --report <file>)")
    expect(() => readFileSync(join(dir, "claims.json"), "utf8")).toThrow()
  })
  it("a tsl-drt-report/0 (or any other DRT format) exits 2 with the regeneration hint (C08.9)", async () => {
    const w = world()
    expect(await report(w, { drt: { ...w.drt, format: "tsl-drt-report/0" } })).toBe(2)
    expect(err.join("\n")).toContain("unsupported document: tsl-drt-report/0 (regenerate the report: ts-lean drt --profile pr --out <dir>)")
    err.length = 0
    expect(await report(w, { drt: { ...w.drt, format: "tsl-drt-report/7" } })).toBe(2)
    expect(err.join("\n")).toContain("regenerate the report: ts-lean drt --profile pr --out <dir>")
    err.length = 0
    expect(await report(w, { smt: { ...w.smt, reportVersion: "smt-analyze/2" } })).toBe(2)
    expect(err.join("\n")).toContain("unsupported document: smt-analyze/2 (regenerate the report: ts-lean analyze --out <file>)")
  })
  it("usage errors, unreadable and non-JSON inputs exit 2; --help exits 0", async () => {
    const w = world()
    const f = files(w)
    expect(await runReport(["--verify", f.verify])).toBe(2)
    expect(await runReport(["--bogus"])).toBe(2)
    expect(await runReport(["--verify", join(dir, "missing.json"), "--smt", f.smt, "--drt", f.drt, "--out", join(dir, "o.json")])).toBe(2)
    expect(await runReport(["--verify", put("bad.json", "{nope"), "--smt", f.smt, "--drt", f.drt, "--out", join(dir, "o.json")])).toBe(2)
    expect(await runReport(["--help"])).toBe(0)
    expect(out.join("\n")).toContain("ts-lean report")
  })
  it("a forged input (PROVEN over sorryAx in the verify report) fails the verdict and is judged UNPROVEN, never PROVEN", async () => {
    const w = world()
    w.verify.theorems[0].axioms = ["propext", "sorryAx"]
    resum(w)
    expect(await report(w)).toBe(1)
    const doc = written()
    expect(decl(doc, "v:a.ts#f").theorems[0].headline.level).toBe("UNPROVEN")
    expect(doc.verdictReasons.join("\n")).toContain("verify input: theorems[0]")
  })
  it("a combined document that violates its own invariants is an internal error: exit 1, nothing written", async () => {
    const w = world()
    const f = files(w)
    const forging = (...a: Parameters<typeof combineClaims>) => {
      const d = plain(combineClaims(...a))
      d.declarations[1].theorems[0].evidence.axioms = ["sorryAx"]
      return d
    }
    expect(await runReport(["--verify", f.verify, "--smt", f.smt, "--drt", f.drt, "--out", join(dir, "claims.json")], forging)).toBe(1)
    expect(err.join("\n")).toContain("internal error")
    expect(err.join("\n")).toContain("theorems[0].headline")
    expect(() => readFileSync(join(dir, "claims.json"), "utf8")).toThrow()
  })
  it("a divergences file of another run fails the verdict", async () => {
    const w = world()
    expect(await report(w, { divergences: { ...w.divergences, seed: 99 } })).toBe(1)
    expect(written().verdictReasons.join("\n")).toContain("divergences: profile/seed")
  })
})

describe("scripts/check-report-claims.mjs <document>", () => {
  it("passes the clean document, and says the module hashes were not re-derived", () => {
    expect(checkFile(plain(combine(world())))).toBe(0)
    expect(out.join("\n")).toContain("NOT re-derived")
  })
  it("T-PS-07: a PROVEN theorem whose axioms include sorryAx exits 1", () => {
    const d = plain(combine(world()))
    decl(d, "v:a.ts#f").theorems[0].evidence.axioms = ["propext", "sorryAx"]
    expect(checkFile(d)).toBe(1)
    expect(err.join("\n")).toContain("check-report-claims: declarations[1].theorems[0].headline: recorded PROVEN")
  })
  it("a PROVEN without the kernel replay exits 1", () => {
    const d = plain(combine(world()))
    decl(d, "v:a.ts#f").theorems[0].evidence.kernelChecked = false
    expect(checkFile(d)).toBe(1)
  })
  it("TSL-S8: a REFUTED spec whose replay record lacks input or result, or has confirmed: false, exits 1", () => {
    const w = world()
    w.smt.functions = [refuted()]
    resum(w)
    const clean = plain(combine(w))
    expect(checkFile(clean)).toBe(1) // REFUTED fails the verdict by itself ...
    const noInput = structuredClone(clean)
    delete decl(noInput, "v:a.ts#f").spec.evidence[0][0].replay.input
    noInput.verdict = "pass"
    noInput.verdictReasons = []
    expect(checkFile(noInput)).toBe(1)
    expect(err.join("\n")).toContain("without the replay record (input and result)")
    const noResult = structuredClone(clean)
    delete decl(noResult, "v:a.ts#f").spec.evidence[0][0].replay.ts
    expect(checkFile(noResult)).toBe(1)
    expect(err.join("\n")).toContain("without the replay record (input and result)")
    const unconfirmed = structuredClone(clean)
    decl(unconfirmed, "v:a.ts#f").spec.evidence[0][0].replay.confirmed = false
    expect(checkFile(unconfirmed)).toBe(1)
    expect(err.join("\n")).toContain("spec.headline: recorded REFUTED")
  })
  it("a stale module, a contradiction and a fidelity-refuted boundary each fail the document", () => {
    const stale = world()
    stale.smt.modules = [{ path: "a.ts", tsirHash: "c".repeat(64) }, stale.smt.modules[1]]
    resum(stale)
    expect(checkFile(plain(combine(stale)))).toBe(1)
    expect(err.join("\n")).toContain("because: stale smt evidence")
    const contradiction = world()
    contradiction.smt.functions = [{ module: "a.ts", fn: "f", verdict: "BOUNDED", query: "spec", depth: 3 }, refuted()]
    resum(contradiction)
    expect(checkFile(plain(combine(contradiction)))).toBe(1)
    expect(err.join("\n")).toContain("contradiction in spec")
    const boundary = world()
    boundary.drt.divergences = [{ key: "v:a.ts#g", kind: "value", status: "confirmed", input: [], replay: "r" }]
    boundary.drt.functions[1].divergences = 1
    boundary.divergences.divergences = boundary.drt.divergences
    resum(boundary)
    expect(checkFile(plain(combine(boundary)))).toBe(1)
    expect(err.join("\n")).toContain("carries the boundary fidelity-refuted")
  })
  it("a forged pass over a failing document (reasons deleted) still exits 1, and a TESTED over a divergence exits 1", () => {
    const stale = world()
    stale.smt.modules = [{ path: "a.ts", tsirHash: "c".repeat(64) }, stale.smt.modules[1]]
    resum(stale)
    const d = plain(combine(stale))
    d.verdict = "pass"
    d.verdictReasons = []
    expect(checkFile(d)).toBe(1)
    expect(err.join("\n")).toContain("verdict: pass but stale evidence is recorded")
    const t = plain(combine(world()))
    decl(t, "v:a.ts#f").fidelity.evidence.drt.divergences.push({ kind: "value", status: "confirmed", input: [], replay: "r" })
    expect(checkFile(t)).toBe(1)
  })
  it("a forged row status or summary exits 1 (C08.8)", () => {
    const flip = plain(combine(world()))
    decl(flip, "v:b.ts#r").translation.status = "translated"
    expect(checkFile(flip)).toBe(1)
    const build = plain(combine(world()))
    build.steps.find((s: any) => s.step === "build").status = "fail"
    expect(checkFile(build)).toBe(1)
    expect(err.join("\n")).toContain("built but the recorded verify step build is fail")
    const sum = plain(combine(world()))
    sum.summary.PROVEN = Number.NaN
    expect(checkFile(JSON.parse(JSON.stringify(sum)))).toBe(1)
  })
  it("a declaration of a module absent from modules, and an unreferenced module entry, exit 1 (C08.7)", () => {
    const a = plain(combine(world()))
    a.modules = a.modules.filter((m: any) => m.path !== "b.ts")
    expect(checkFile(a)).toBe(1)
    expect(err.join("\n")).toContain("a declaration refers to module b.ts, which has no modules[] entry")
    const b = plain(combine(world()))
    b.modules.push({ path: "zz.ts", tsirHash: "e".repeat(64) })
    expect(checkFile(b)).toBe(1)
    expect(err.join("\n")).toContain("zz.ts is referred to by no declaration")
  })
  it("a tsl-drt-report/0 or another format is refused with exit 1 (the gate) and the hint, an unreadable or non-JSON file too", () => {
    expect(checkFile({ format: "tsl-drt-report/0" })).toBe(1)
    expect(err.join("\n")).toContain("regenerate the report: ts-lean drt --profile pr --out <dir>")
    expect(checkFile({ format: "tsl-report/1" })).toBe(1) // a verify report is not a claims document
    expect(err.join("\n")).toContain("not a tsl-claims/0 document")
    expect(gate.main([join(dir, "nope.json")])).toBe(1)
    expect(gate.main([put("bad.json", "{")])).toBe(1)
    expect(gate.main(["--what"])).toBe(2)
  })
  it("F1: documents that used to make the gate throw are located violations with exit 1", () => {
    const cases: [(d: any) => void, string][] = [
      [(d) => delete decl(d, "v:a.ts#f").theorems, "declarations[1].theorems: not an array"],
      [(d) => delete decl(d, "v:a.ts#f").spec.supporting, "declarations[1].spec.supporting: not an array"],
      [(d) => delete decl(d, "v:a.ts#f").fidelity.headline, "declarations[1].fidelity.headline: not a judgement with a claim level"],
      [(d) => delete decl(d, "v:a.ts#f").assumed, "declarations[1].assumed: not an array"],
      [(d) => (decl(d, "v:a.ts#f").spec = { level: "PROVEN" }), "declarations[1].spec.headline: not a judgement with a claim level"],
      [(d) => (d.summary.constructor = 0), "summary.constructor: not a claim level"],
    ]
    for (const [mutate, text] of cases) {
      const d = plain(combine(world()))
      mutate(d)
      err.length = 0
      expect(checkFile(d)).toBe(1)
      expect(err.join("\n")).toContain(`check-report-claims: ${text}`)
      expect(err.join("\n")).not.toContain("internal error")
    }
  })
  it("the combined documents of the report command pass the gate when their verdict passes", async () => {
    await report(world())
    expect(gate.main([join(dir, "claims.json")])).toBe(0)
  })
})

describe("scripts/check-report-claims.mjs without an argument: the hashes and rows are re-derived (C08.7, C08.8)", () => {
  const fresh = [{ path: "a.ts", tsirHash: "a".repeat(64) }, { path: "b.ts", tsirHash: "b".repeat(64) }]
  it("accepts the document of the verified TSIR", () => {
    expect(gate.freshHashViolations(plain(combine(world())), fresh)).toEqual([])
  })
  it("a tsirHash replaced by another valid 64-hex string fails, so does a missing or an extra module", () => {
    const d = plain(combine(world()))
    d.modules[0].tsirHash = "f".repeat(64)
    expect(gate.freshHashViolations(d, fresh)).toEqual([`modules: a.ts tsirHash ${"f".repeat(64)} is not the fresh extraction's ${"a".repeat(64)}`])
    const gone = plain(combine(world()))
    gone.modules.pop()
    expect(gate.freshHashViolations(gone, fresh)).toEqual(["modules: b.ts is in the fresh extraction but has no entry"])
    expect(gate.freshHashViolations(plain(combine(world())), fresh.slice(0, 1))).toEqual(["modules: b.ts is not a module of the fresh extraction"])
  })
  it("a declaration row that differs from the verify report's row fails; so does a missing or an extra row", () => {
    const w = world()
    const d = plain(combine(w))
    expect(gate.rowViolations(d, plain(w.verify))).toEqual([])
    decl(d, "v:b.ts#r").translation.status = "translated"
    expect(gate.rowViolations(d, plain(w.verify))).toEqual(["declarations[4]: v:b.ts#r statuses differ from the verify report's row"])
    const dropped = plain(combine(w))
    decl(dropped, "v:a.ts#f").theorems = []
    expect(gate.rowViolations(dropped, plain(w.verify))).toEqual(["declarations[1]: v:a.ts#f theorems differ from the verify report's row"])
    const short = plain(combine(w))
    short.declarations.pop()
    expect(gate.rowViolations(short, plain(w.verify))).toEqual(["declarations: 4 rows for 5 verify declarations"])
    const extra = plain(combine(w))
    extra.declarations[0].id = "t:a.ts#Other"
    expect(gate.rowViolations(extra, plain(w.verify))[0]).toContain("is not a declaration of the verify report")
  })
  it("F3: an edited theorem trust list, modelFault, deps or assumptions differs from the verify report (fresh-extraction mode)", () => {
    const w = world()
    const v = plain(w.verify)
    const edit = (mutate: (d: any) => void): string[] => {
      const d = plain(combine(w))
      mutate(d)
      return gate.rowViolations(d, v)
    }
    const thm = (d: any): any => decl(d, "v:a.ts#f").theorems[0]
    expect(edit((d) => (thm(d).about = ["v:a.ts#f", "v:a.ts#g"]))).toEqual(["declarations[1].theorems[0]: thm_f about differs from the verify report's"])
    expect(edit((d) => (thm(d).assumed = []))).toEqual(["declarations[1].theorems[0]: thm_f assumed differs from the verify report's assumptions"])
    expect(edit((d) => (thm(d).boundaries = []))).toEqual(["declarations[1].theorems[0]: thm_f boundaries differ from the verify report's (apart from the derived fidelity-refuted)"])
    expect(edit((d) => (thm(d).boundaries = ["fidelity-refuted", "model-fault"]))).toEqual([])
    expect(edit((d) => (thm(d).evidence.axioms = ["Classical.choice"]))).toEqual(["declarations[1].theorems[0]: thm_f kernelChecked or axioms differ from the verify report's"])
    expect(edit((d) => (thm(d).evidence.kernelChecked = false))).toEqual(["declarations[1].theorems[0]: thm_f kernelChecked or axioms differ from the verify report's"])
    expect(edit((d) => (thm(d).headline = { level: "UNPROVEN" }))).toEqual([
      "declarations[1]: v:a.ts#f theorems differ from the verify report's row",
      'declarations[1].theorems[0]: thm_f status "UNPROVEN" is not the verify report\'s "PROVEN"',
    ])
    expect(edit((d) => (thm(d).name = "ghost")).some((x) => x.includes("ghost is not a theorem of the verify report"))).toBe(true)
    expect(edit((d) => (decl(d, "v:a.ts#f").modelFault = "none"))).toEqual(['declarations[1]: v:a.ts#f modelFault "none" is not the verify report\'s "possible"'])
    expect(edit((d) => (decl(d, "v:a.ts#f").deps = []))).toEqual(["declarations[1]: v:a.ts#f deps differ from the verify report's row"])
    expect(edit((d) => (decl(d, "v:a.ts#f").assumed = []))).toEqual(["declarations[1]: v:a.ts#f assumptions differ from the verify report's row"])
  })
  it("the gate's derivations are total: malformed documents give violations, never an exception", () => {
    const w = world()
    const v = plain(w.verify)
    for (const bad of [null, 1, "x", [], {}, { declarations: [null, 1, "x", []] }, { declarations: [{ id: "v:a.ts#f", theorems: [null, 3, { name: 4 }], assumed: [null] }] }, { modules: [null, 4] }]) {
      expect(() => gate.rowViolations(bad, v)).not.toThrow()
      expect(() => gate.freshHashViolations(bad, [{ path: "a.ts", tsirHash: "a".repeat(64) }])).not.toThrow()
      expect(() => gate.checkClaims(bad)).not.toThrow()
    }
    expect(() => gate.rowViolations(plain(combine(w)), null)).not.toThrow()
    expect(() => gate.rowViolations(plain(combine(w)), { declarations: [null], theorems: [3] })).not.toThrow()
  })
})

describe("F5: a value nested thousands of levels deep is a located violation in the gate and the command, never an exception", () => {
  const nested = (depth: number): unknown => {
    let v: unknown = []
    for (let i = 0; i < depth; i++) v = [v]
    return v
  }
  const DEPTHS = [3000, 6000, 15000, 40000]
  it("a verdictReasons entry (or the verdict) that is a deep array is printed bounded, in path mode and in checkClaims", () => {
    for (const depth of DEPTHS) {
      const deep = nested(depth)
      const d = plain(combine(world()))
      d.verdict = "fail"
      d.verdictReasons = [deep, "a string reason"]
      expect(() => gate.checkClaims(d), `reason ${depth}`).not.toThrow()
      const lines: string[] = gate.checkClaims(d)
      expect(lines.some((l) => l.startsWith("  because: <a value nested too deeply to print>") || l.startsWith("  because: [")), `reason ${depth}`).toBe(true)
      expect(lines.every((l) => l.length < 100_000)).toBe(true)
      expect(lines).toContain("  because: a string reason")
      // path mode on a file that carries the deep reason (JSON.stringify itself overflows here: write the text)
      const withReason = plain(combine(world()))
      withReason.verdict = "fail"
      withReason.verdictReasons = ["@@DEEP@@", "a string reason"]
      err.length = 0
      out.length = 0
      expect(gate.main([put(`deep-${depth}.json`, JSON.stringify(withReason).replace('"@@DEEP@@"', "[".repeat(depth) + "]".repeat(depth)))]), `path mode ${depth}`).toBe(1)
      expect(err.join("\n")).toContain("check-report-claims:   because: a string reason")
      expect(err.join("\n")).toContain("check-report-claims: FAIL")
      const e = plain(combine(world()))
      e.verdict = deep
      expect(() => gate.checkClaims(e), `verdict ${depth}`).not.toThrow()
      expect(gate.checkClaims(e).join("\n")).toContain("verdict is <a value nested too deeply to print>, not pass")
    }
  })
  it("the gate's row and hash comparisons print a deep recorded value bounded too", () => {
    const w = world()
    const v = plain(w.verify)
    for (const depth of DEPTHS) {
      const deep = nested(depth)
      const mutate = (f: (d: any) => void): string[] => {
        const d = plain(combine(w))
        f(d)
        return gate.rowViolations(d, v)
      }
      for (const f of [
        (d: any) => (decl(d, "v:a.ts#f").modelFault = deep),
        (d: any) => (decl(d, "v:a.ts#f").extraction = deep),
        (d: any) => (decl(d, "v:a.ts#f").deps = [deep]),
        (d: any) => (decl(d, "v:a.ts#f").assumed = [{ register: deep }]),
        (d: any) => (decl(d, "v:a.ts#f").theorems[0].name = deep),
        (d: any) => (decl(d, "v:a.ts#f").theorems[0].about = [deep]),
        (d: any) => (decl(d, "v:a.ts#f").theorems[0].assumed = [deep]),
        (d: any) => (decl(d, "v:a.ts#f").theorems[0].boundaries = [deep]),
        (d: any) => (decl(d, "v:a.ts#f").theorems[0].headline = { level: deep }),
        (d: any) => (decl(d, "v:a.ts#f").theorems[0].evidence.axioms = deep),
        (d: any) => (d.declarations[0].id = deep),
      ]) {
        expect(() => mutate(f), `${depth} ${f}`).not.toThrow()
        expect(mutate(f).length, `${depth} ${f}`).toBeGreaterThan(0)
      }
      const doc = { modules: [{ path: deep, tsirHash: deep }, { path: "a.ts", tsirHash: deep }] }
      expect(() => gate.freshHashViolations(doc, [{ path: "a.ts", tsirHash: "a".repeat(64) }, { path: deep as any, tsirHash: "b" }])).not.toThrow()
      expect(gate.freshHashViolations(doc, [{ path: "a.ts", tsirHash: "a".repeat(64) }]).every((l: string) => l.length < 100_000)).toBe(true)
    }
  })
  it("ts-lean report refuses a deep input document with a located exit 2 (the document is never walked)", async () => {
    for (const depth of [6000, 40000]) {
      for (const which of ["verify", "smt", "drt", "divergences"] as const) {
        const w = world()
        const doc: any = structuredClone(plain(w[which]))
        doc.verdict = "@@DEEP@@"
        const f = files(w, { [which]: JSON.stringify(doc).replace('"@@DEEP@@"', "[".repeat(depth) + "]".repeat(depth)) })
        err.length = 0
        const code = await runReport(["--verify", f.verify, "--smt", f.smt, "--drt", f.drt, "--divergences", f.divergences, "--out", join(dir, "claims.json")])
        expect(code, `${which} ${depth}`).toBe(2)
        expect(err.join("\n")).toMatch(/is nested deeper than 256 levels/)
      }
    }
  })
})

describe("EL-COMP-013 section 7", () => {
  const spec = readFileSync("spec/components/013-tsl-report.md", "utf8").replace(/\s+/g, " ")
  const drtSpec = readFileSync("spec/components/009-drt-encoding.md", "utf8").replace(/\s+/g, " ")
  it("cites EL-COMP-009 section 8.6, restates TESTED(K, seed) and the DRT modules scope (C08.9)", () => {
    const section = spec.slice(spec.indexOf("## 7. The combined claims report"))
    expect(section).toContain("EL-COMP-009 §8.6")
    expect(section).toContain("TESTED(K, seed)")
    expect(section).toContain("`modules`")
    expect(section).toContain("regenerate the report: ts-lean drt --profile pr --out <dir>")
  })
  it("agrees with 009 section 8.6 on K and on the scope, word for word", () => {
    const section = spec.slice(spec.indexOf("## 7. The combined claims report"))
    for (const phrase of ["K is the declaration's agreeing cases (`ok + throw`), never its out-of-model ones", "`--only` narrows the declarations run, never the scope"]) {
      expect(drtSpec).toContain(phrase)
      expect(section).toContain(phrase)
    }
  })
})

/** The canonical form `toCanonicalJson` writes: sorted keys, two-space indent. */
function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys)
  if (v !== null && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]))
  return v
}
