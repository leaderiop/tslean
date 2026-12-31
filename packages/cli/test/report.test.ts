import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { LIMIT_IDS, familyOf } from "../src/assumption-families.ts"
import { BENCH_CATALOGUE, BENCH_MODULE, claimInvariants, combineClaims, recorded } from "../src/claims.ts"
import { runReport } from "../src/commands/report.ts"
import { combine, plain, resum, world } from "./support/claims-world.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import type { World } from "./support/claims-world.ts"
import { checkFile, dir, eachReportTest, err, files, gate, out, put, report, written } from "./support/report-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("tsl-oracle", "TsLeanJudge")

/** T-CLAIM-05: `ts-lean report` and its gate, on hand-built evidence documents (no process, no Lean): the command
 * and the gate's `main` run in this process. The corpus run is check step 90. */
eachReportTest()

/** A well-formed Lean side: every REFUTED and unconfirmed smt-analyze/4 row carries one (T-PS-26). */
const LEAN = { k: "skipped", reason: "disabled" }
const refuted = (over: Record<string, unknown> = {}) => ({ module: "a.ts", fn: "f", verdict: "REFUTED", query: "spec", input: { x: { int: "1" } }, result: { k: "ok" }, lean: LEAN, replayStatus: "ok", ...over })
const decl = (doc: any, id: string): any => doc.declarations.find((d: any) => d.id === id)

describe("ts-lean report", () => {
  it("writes the canonical tsl-claims/1 of clean evidence (exit 0) and prints a summary per level", async () => {
    expect(await report(world())).toBe(0)
    const doc = written()
    expect(doc.format).toBe("tsl-claims/1")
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
      { module: "a.ts", fn: "g", verdict: "unconfirmed", query: "spec", reason: "did not reproduce", input: { x: { int: "2" } }, result: { k: "ok" }, lean: LEAN, replayStatus: "ok" },
      { module: "b.ts", fn: "h", verdict: "REFUTED", query: "spec", input: { x: { int: "3" } }, result: { k: "thrown" }, lean: LEAN, replayStatus: "thrown" },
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
    // The verdict does not depend on it, so it is said beside it (T-P6-459).
    const head = out.findIndex((l) => l.startsWith("report: LEAN WAS NOT COMPARED on 2 of 2 counterexamples."))
    expect(out[head + 1]).toContain("2 (a.ts g, b.ts h): it was switched off")
    expect(out[head + 2]).toMatch(/^report: verdict /)
    // A translator that threw in `analyze` is said here too; anything else in its place is not.
    for (const [translatorFailure, said] of [[{ message: "boom", functions: ["a.ts g"] }, true], ["x", false], [{ message: "boom" }, false]] as const) {
      out.length = 0
      w.smt.summary.translatorFailure = translatorFailure
      expect(await report(w)).toBe(1)
      expect(out.some((l) => l.startsWith("report: INTERNAL ERROR OF TS-LEAN: the translator stopped on this program: boom."))).toBe(said)
    }
    delete w.smt.summary.translatorFailure
    // A damaged row is an answer that cannot be read, and never the end of the command.
    const row = w.smt.functions.find((r: { fn?: string } | null) => r?.fn === "h")
    for (const lean of [null, "x", {}, { k: "skipped" }, { k: "outside", reason: 5 }, { k: "zzz" }]) {
      out.length = 0
      row.lean = lean
      expect(await report(w), JSON.stringify(lean)).toBe(1)
      expect(out.some((l) => l.startsWith("report:   1 (b.ts h): what the document says of Lean cannot be read (")), JSON.stringify(lean)).toBe(true)
    }
    w.smt.functions.push(null)
    expect(await report(w)).toBe(1)
    w.smt.functions.pop()
    row.lean = { k: "skipped", reason: "disabled" }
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
    // T-CLAIM-09: the one further bump: an smt-analyze/3 report (anonymous bench entries) is refused, not read
    err.length = 0
    expect(await report(w, { smt: { ...w.smt, reportVersion: "smt-analyze/3" } })).toBe(2)
    expect(err.join("\n")).toContain("unsupported document: smt-analyze/3 (regenerate the report: ts-lean analyze --out <file>)")
    expect(err.join("\n")).toContain("(expected smt-analyze/4)")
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
    expect(err.join("\n")).toContain("theorems of a built environment but the recorded verify step build is fail")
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
    expect(err.join("\n")).toContain("not a tsl-claims/1 document")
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

describe("scripts/check-report-claims.mjs without an argument: `analyze` compared with Lean (T-P6-459)", () => {
  const fixture = join(import.meta.dirname, "fixtures/analyze-lean-replay")
  /** Answers with what `answer` says; the requests of the runner itself, which are no case, get the error that names them. */
  const answering = (answer: string): string => `let cases = 0;
(await import("node:readline")).createInterface({ input: process.stdin }).on("line", (line) => {
  const { fn } = JSON.parse(line)
  console.log(JSON.stringify(fn.startsWith("v:tsl-drt-sync#") ? { error: "unknown declaration " + fn } : ${answer}))
})`
  /** Answers the first case with a number, and each later one with an error of its own. */
  const HALF = answering("cases++ === 0 ? { ok: { int: '0' } } : { error: 'no answer' }")
  /** Answers whatever it is asked with a number, the request of the runner too. */
  const ANY = "(await import('node:readline')).createInterface({ input: process.stdin }).on('line', () => console.log(JSON.stringify({ ok: { int: '0' } })))"
  it.each([
    ["an oracle that answers", () => join(fixture, "fake-oracle.mjs"), []],
    ["one that dies in `analyze`, which ends with 0", () => put("dies.mjs", "process.exit(1)"), [/^analyze compared nothing with Lean on 2 counterexample\(s\), the oracle died: \S+ wrong$/, /^analyze compared no counterexample with Lean$/]],
    ["one that is not there", () => join(dir, "no-such-oracle"), [/^analyze compared nothing with Lean on 2 counterexample\(s\), the oracle was unavailable \(oracle unavailable: .+\): \S+ wrong$/, /^analyze compared no counterexample with Lean$/]],
    ["one whose second answer cannot be judged", () => put("half.mjs", HALF), [/^the answer of Lean could not be judged on 1 counterexample\(s\) of analyze, a fault of ts-lean: \S+ wrong$/]],
    ["one that answers the request of the runner, which is no case, like a case", () => put("any.mjs", ANY), [/^the answer of Lean could not be judged on 2 counterexample\(s\) of analyze, a fault of ts-lean: \S+ wrong$/, /^analyze compared no counterexample with Lean$/]],
    // `analyze` took 46 s once on a full machine, in analyze.test.ts.
  ])("%s", { timeout: 120_000 }, (_, oracle, said) => {
    const to = join(dir, "smt-of-the-fixture.json")
    const run = runCommand(process.execPath, ["--experimental-strip-types", join(import.meta.dirname, "../src/main.ts"), "analyze", "--project", join(fixture, "tsconfig.json"), "--oracle", oracle(), "--out", to])
    expect(run.code, run.stderr).toBe(0)
    const found = gate.uncomparedViolations(JSON.parse(readFileSync(to, "utf8")))
    expect(found).toEqual(said.map((line) => expect.stringMatching(line)))
  })
  it("a translator that threw is named, and a report of another form is no run that compared", () => {
    const compared = { leanOutcomes: { agree: 0, diverge: 1 } }
    expect(gate.uncomparedViolations({ summary: { ...compared, translatorFailure: { message: "boom", functions: ["a.ts f"] } } })).toEqual(["the translator stopped in analyze: boom"])
    expect(gate.uncomparedViolations({ summary: { ...compared, leanSkipped: { "no oracle entry": 2 }, leanOutside: { "none:external": 1 } }, functions: [] })).toEqual([])
    for (const bad of [null, undefined, 3, [], { summary: null }, { summary: { leanOutcomes: 1 }, functions: [null, { lean: 3 }] }]) expect(gate.uncomparedViolations(bad)).toEqual(["analyze compared no counterexample with Lean"])
  })
})

describe("scripts/check-report-claims.mjs --twice: two reports of `analyze` over the whole corpus are the same bytes (T-P6-531)", () => {
  it("names the first line that differs, also a line that only one of them has", () => {
    expect(gate.repeatViolations("a\nb\n", "a\nb\n")).toEqual([])
    expect(gate.repeatViolations("a\nb\nc", "a\nB\nC")).toEqual(["two runs of analyze over the same corpus differ in line 2: b and B"])
    expect(gate.repeatViolations("a", "a\nb")).toEqual(["two runs of analyze over the same corpus differ in line 2: (no line) and b"])
    expect(gate.repeatViolations("a\nb", "a")).toEqual(["two runs of analyze over the same corpus differ in line 2: b and (no line)"])
  })
  it("the check-step asks for it in a check that reuses nothing, and only there", async () => {
    const step = await import(pathToFileURL(join(import.meta.dirname, "../../../scripts/check-steps/90-report-claims.mjs")).href)
    const asked = (env: Record<string, string>): readonly string[] => {
      let argv: readonly string[] = []
      expect(step.run({ env, spawn: (_: string, given: readonly string[]) => ((argv = given), { status: 0 }) })).toBe(0)
      return argv
    }
    expect(asked({ TSL_CHECK_FRESH: "1" })).toEqual(["scripts/check-report-claims.mjs", "--twice"])
    for (const env of [{}, { TSL_CHECK_FRESH: "" }]) expect(asked(env as Record<string, string>)).toEqual(["scripts/check-report-claims.mjs"])
  })
  it("another option is an error of use", () => {
    expect(gate.main(["--thrice"])).toBe(2)
    expect(gate.main(["--twice", "x"])).toBe(2)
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
    expect(edit((d) => (thm(d).boundaries = []))).toEqual(["declarations[1].theorems[0]: thm_f boundaries differ from the verify report's (apart from the derived fidelity-refuted and not-compared)"])
    expect(edit((d) => (thm(d).boundaries = ["fidelity-refuted", "model-fault"]))).toEqual([])
    expect(edit((d) => (thm(d).evidence.axioms = ["Classical.choice"]))).toEqual(["declarations[1].theorems[0]: thm_f kernelChecked or axioms differ from the verify report's"])
    expect(edit((d) => (thm(d).evidence.kernelChecked = false))).toEqual(["declarations[1].theorems[0]: thm_f kernelChecked or axioms differ from the verify report's"])
    expect(edit((d) => (thm(d).headline = { level: "UNPROVEN" }))).toEqual([
      "declarations[1]: v:a.ts#f theorems differ from the verify report's row",
      'declarations[1].theorems[0]: thm_f status "UNPROVEN" is not the verify report\'s "PROVEN"',
    ])
    expect(edit((d) => (thm(d).name = "ghost")).some((x) => x.includes("ghost is not a theorem of the verify report"))).toBe(true)
    expect(edit((d) => (decl(d, "v:a.ts#f").modelFault = "none"))).toEqual(['declarations[1]: v:a.ts#f modelFault "none" is not the verify report\'s "possible"'])
    for (const stops of [[], [{ operation: "/", through: null, line: 5, reasons: ["nonIntegral"] }], [{ operation: "/", through: null, line: 4, reasons: ["nonIntegral", "unsafeNumber"] }]]) {
      expect(edit((d) => (decl(d, "v:a.ts#f").stops = stops))).toEqual(["declarations[1]: v:a.ts#f stops differ from the verify report's row"])
    }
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
        (d: any) => (decl(d, "v:a.ts#f").stops = deep),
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

describe("EL-COMP-013 section 4", () => {
  it("has a row for each limit of the tool that a report can hold, and each has a family", () => {
    const rows = [...readFileSync("spec/components/013-tsl-report.md", "utf8").matchAll(/^\| `model-boundary` \| `([^`]+)` \|/gm)].map(([, id]) => id)
    expect(rows.sort()).toEqual([...LIMIT_IDS].sort())
    expect(LIMIT_IDS.filter((id) => familyOf(id, "model-boundary")?.name !== "limits of the tool")).toEqual([])
    for (const id of ["b:other", "b:model-fault2", "ab:model-fault"]) expect(familyOf(id, "model-boundary"), id).toBeUndefined()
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

/** T-PS-25 (INV-EL-011's stated limit, CCR-EL-286): an smt-analyze/4 `spec` row whose replay returned records its
 * confirmation only as its verdict word (the thrown and no-fail cases are re-derived from the row's facts).
 * `ts-lean report` therefore headlines such a row relabelled unconfirmed -> REFUTED (summary re-summed) REFUTED and
 * fails; the spec says so, in EL-COMP-013 section 7 (3) and in INV-EL-011, naming the one helper. */
describe("T-PS-25: a relabelled smt row in ts-lean report", () => {
  const unconfirmedRow = { module: "a.ts", fn: "f", verdict: "unconfirmed", depth: 1, query: "spec", reason: "not confirmed (havoc over-approximation): the real result satisfies every ensures", input: { x: { frac: "-0.5" } }, result: { actual: true }, lean: LEAN, replayStatus: "ok" }
  const withRow = (verdict: string): World => {
    const w = world()
    w.smt.functions = [{ ...unconfirmedRow, verdict }, w.smt.functions[1]]
    resum(w)
    return w
  }
  it("is headlined REFUTED from the row's own replay record, and the report fails (exit 1, the document written)", async () => {
    expect(await report(withRow("unconfirmed"))).toBe(0)
    expect(decl(written(), "v:a.ts#f").spec.headline).toEqual({ level: "unconfirmed", reason: unconfirmedRow.reason })
    expect(await report(withRow("REFUTED"), {}, "forged.json")).toBe(1)
    const doc = written("forged.json")
    expect(decl(doc, "v:a.ts#f").spec.headline).toMatchObject({ level: "REFUTED", witness: { source: "smt-replay", input: [{ x: { frac: "-0.5" } }], outcome: { actual: true } } })
    expect(doc.verdictReasons).toContain("v:a.ts#f: spec is REFUTED")
    expect(doc.verdictReasons.some((r: string) => r.startsWith("smt input:"))).toBe(false)
  })
  it("is the limit the spec states, naming the helper that reads the word", () => {
    const flat = (path: string): string => readFileSync(path, "utf8").replace(/\s+/g, " ")
    const section = flat("spec/components/013-tsl-report.md").slice(flat("spec/components/013-tsl-report.md").indexOf("## 7. The combined claims report"))
    const inv = flat("spec/invariants.md")
    const inv011 = inv.slice(inv.indexOf("## INV-EL-011"), inv.indexOf("## INV-EL-012"))
    for (const text of [section, inv011]) {
      expect(text).toContain("`recordedConfirmation`")
      expect(text).toContain("relabelled `unconfirmed` → `REFUTED`")
      // the limit is the returned spec replay only; the thrown and no-fail re-derivations are among what is bound
      expect(text).toContain("a `spec` query whose replay returned")
      expect(text).toContain("a replay that threw (`replayStatus` `thrown`) confirms")
      expect(text).toContain("a returned `no-fail` replay confirms iff its recorded result is not a safe integer")
      // -0 counts as a safe integer, as Number.isSafeInteger in the replay judges it (review finding F4/F5 of wf43-rev-T-PS-25)
      expect(text).toContain("neither an `{int}` within ±(2^53 − 1) nor `{negZero: true}`")
    }
    expect(readFileSync("packages/cli/src/claims.ts", "utf8")).toMatch(/const recordedConfirmation = \(row: [^)]*\): boolean =>\s+factsConfirmation\(row\) \?\? row\.verdict === "REFUTED"/)
  })
})

/** The canonical form `toCanonicalJson` writes: sorted keys, two-space indent. */
function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys)
  if (v !== null && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]))
  return v
}

/** T-CLAIM-09 (C08.11): the seeded-bug bench of an analyze report names its entries (`module`, `fn`), `claimInvariants`
 * locates a violation by that name, and the combined report leaves the bench out on purpose (EL-COMP-013 section 7). */
describe("T-CLAIM-09: the analyze bench in the combined report", () => {
  const benchEntry = (c: { bug: string; fn: string }, over: Record<string, unknown> = {}) => ({
    module: BENCH_MODULE,
    fn: c.fn,
    bug: c.bug,
    verdict: "REFUTED",
    query: "spec",
    input: { x: { int: "2" } },
    result: { actual: { int: "4" } },
    lean: LEAN,
    replayStatus: "ok",
    ...over,
  })
  const withBench = (w: World, entries = BENCH_CATALOGUE.map((c) => benchEntry(c))): World => {
    w.smt.bench = { set: "T-P4-07 scalar-representable classes", entries, confirmedCount: entries.filter((e) => e.verdict === "REFUTED" && e.query === "spec").length }
    return w
  }

  it("a complete bench is valid evidence that changes nothing in the combined report: the seeded functions are no declarations, and a REFUTED seeded bug is no REFUTED spec", () => {
    const base = plain(combine(world()))
    const benched = withBench(world())
    expect(claimInvariants(benched.smt)).toEqual([])
    const doc = plain(combine(benched))
    expect(doc).toEqual(base)
    expect(doc.verdict).toBe("pass")
    expect(doc.declarations.map((d: any) => d.id).filter((id: string) => id.startsWith(`v:${BENCH_MODULE}#`))).toEqual([])
    expect(doc.summary).toEqual(base.summary)
    expect(JSON.stringify(doc)).not.toContain(BENCH_CATALOGUE[0]!.fn)
  })

  it("a forged bench entry (a ghost function) fails the verdict, is located by the declaration it names, and the gate exits 1", async () => {
    for (const [what, forge, expected] of [
      ["ghost function", (e: any[]) => (e[0] = benchEntry({ bug: BENCH_CATALOGUE[0]!.bug, fn: "ghost" })), `bench.entries[0] ("v:${BENCH_MODULE}#ghost"): "ghost" is not a bench function`],
      ["swapped module", (e: any[]) => (e[1] = benchEntry(BENCH_CATALOGUE[1]!, { module: "a.ts" })), `bench.entries[1] ("v:a.ts#${BENCH_CATALOGUE[1]!.fn}"): module "a.ts" is not the bench module ${BENCH_MODULE}`],
      ["duplicate entry", (e: any[]) => (e[3] = benchEntry(BENCH_CATALOGUE[2]!)), `bench.entries[3] ("v:${BENCH_MODULE}#${BENCH_CATALOGUE[2]!.fn}"): repeats bench.entries[2]`],
      ["dropped entry", (e: any[]) => e.pop(), `bench.entries: no entry for ${BENCH_MODULE}#${BENCH_CATALOGUE[3]!.fn} (the bench runs every seeded function)`],
    ] as const) {
      const entries: any[] = BENCH_CATALOGUE.map((c) => benchEntry(c))
      forge(entries)
      const w = withBench(world(), entries)
      w.smt.bench.confirmedCount = entries.filter((e) => e.verdict === "REFUTED" && e.query === "spec").length
      const doc = plain(combine(w))
      expect(doc.verdict, what).toBe("fail")
      expect(doc.verdictReasons, what).toContain(`smt input: ${expected}`)
      expect(await report(w), `${what}: ts-lean report`).toBe(1)
      expect(checkFile(written()), `${what}: the gate on the written claims`).toBe(1)
      expect(err.join("\n"), what).toContain(`because: smt input: ${expected}`)
    }
    // the clean bench: report and gate pass
    expect(await report(withBench(world()))).toBe(0)
    expect(checkFile(written())).toBe(0)
  })

  it("a bench entry cannot hide behind a function row: a ghost bench function is not made valid by a project function of that name", () => {
    const w = withBench(world())
    w.smt.functions = [...w.smt.functions, { module: BENCH_MODULE, fn: "ghost", verdict: "BOUNDED", query: "spec", depth: 3 }]
    resum(w)
    ;(w.smt.bench.entries as any[])[0] = benchEntry({ bug: BENCH_CATALOGUE[0]!.bug, fn: "ghost" })
    expect(claimInvariants(w.smt).some((v: string) => v.includes('"ghost" is not a bench function'))).toBe(true)
  })
})

describe("T-CLAIM-10 (C08.13): the corpus module fixtures/apps/spec-claims.ts end to end: real verify, analyze (solver, TS replay, Lean oracle), drt, report and the corpus gate", { timeout: 600000 }, () => {
  const BOUNDED_FN = "v:apps/spec-claims.ts#grantWhenAllowed"
  const REFUTED_FN = "v:apps/spec-claims.ts#grantIgnoringRevocation"
  let project = ""
  let smt: any
  let claims: any
  let reportCode = -1
  /** One ts-lean sub-command of the corpus pipeline, from the repository root (the corpus oracle is built there). */
  const cli = (args: string[]): number => {
    return runCommand(process.execPath, ["--experimental-strip-types", "packages/cli/src/main.ts", ...args], { cwd: process.cwd(), limitMs: 500_000 }).code
  }
  beforeAll(() => {
    // The module byte for byte, at its corpus path: the oracle key `v:apps/spec-claims.ts#…` is the corpus's own.
    project = mkdtempSync(join(tmpdir(), "tsl-spec-claims-"))
    mkdirSync(join(project, "apps"))
    writeFileSync(join(project, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./apps/**/*.ts"] }))
    writeFileSync(join(project, "apps/spec-claims.ts"), readFileSync(join(process.cwd(), "fixtures/apps/spec-claims.ts"), "utf8"))
    const tsconfig = join(project, "tsconfig.json")
    expect(cli(["verify", "--project", tsconfig, "--report", join(project, "verify.json")])).toBe(0)
    expect(cli(["analyze", "--project", tsconfig, "--out", join(project, "smt.json")])).toBe(0)
    expect(cli(["extract", "--project", tsconfig, "--out", join(project, "tsir")])).toBe(0)
    expect(cli(["drt", "--profile", "pr", "--tsir", join(project, "tsir"), "--out", join(project, "drt")])).toBe(0)
    reportCode = cli(["report", "--verify", join(project, "verify.json"), "--smt", join(project, "smt.json"), "--drt", join(project, "drt/pr.json"), "--divergences", join(project, "drt/divergences.json"), "--out", join(project, "claims.json")])
    smt = JSON.parse(readFileSync(join(project, "smt.json"), "utf8"))
    claims = JSON.parse(readFileSync(join(project, "claims.json"), "utf8"))
  }, 600000)
  afterAll(() => rmSync(project, { recursive: true, force: true }))
  const declOf = (doc: any, id: string): any => doc.declarations.find((d: any) => d.id === id)
  const copy = (): any => JSON.parse(JSON.stringify(claims))

  it("analyze: grantWhenAllowed is BOUNDED(N); grantIgnoringRevocation is REFUTED by {allowed: true, revoked: true}, replayed on real TS and agreed by the Lean oracle", () => {
    const row = (fn: string) => smt.functions.find((f: any) => f.module === "apps/spec-claims.ts" && f.fn === fn)
    expect(row("grantWhenAllowed")).toMatchObject({ verdict: "BOUNDED", query: "spec" })
    expect(row("grantWhenAllowed").depth).toBeGreaterThanOrEqual(1)
    expect(row("grantIgnoringRevocation")).toMatchObject({ verdict: "REFUTED", query: "spec", replayStatus: "ok", input: { allowed: true, revoked: true }, result: { actual: false, expected: true }, lean: { k: "agree" }, findings: [] })
    expect(smt.summary).toMatchObject({ functions: 2, refuted: 1, bounded: 1, unconfirmed: 0, unknown: 0, translationDivergences: 0 })
  })

  it("report: BOUNDED(N) and a REFUTED whose replay is confirmed (TS and Lean agree) in tsl-claims/1; summary BOUNDED >= 1, REFUTED >= 1; the verdict records the refuted spec as its only reason", () => {
    const bounded = declOf(claims, BOUNDED_FN)
    expect(bounded.spec.headline.level).toBe("BOUNDED")
    expect(bounded.spec.headline.depth).toBeGreaterThanOrEqual(1)
    const refutedDecl = declOf(claims, REFUTED_FN)
    expect(refutedDecl.spec.headline).toMatchObject({ level: "REFUTED", witness: { input: [{ allowed: true, revoked: true }], outcome: { actual: false, expected: true } } })
    expect(refutedDecl.spec.evidence.flat()).toContainEqual(expect.objectContaining({ tier: "counterexample", replay: expect.objectContaining({ confirmed: true, lean: { k: "agree" } }) }))
    for (const id of [BOUNDED_FN, REFUTED_FN]) expect(declOf(claims, id).fidelity.headline.level).toBe("TESTED")
    expect(claims.summary.BOUNDED).toBeGreaterThanOrEqual(1)
    expect(claims.summary.REFUTED).toBeGreaterThanOrEqual(1)
    expect(claims.verdict).toBe("fail")
    expect(claims.verdictReasons).toEqual([`${REFUTED_FN}: spec is REFUTED`])
    expect(reportCode).toBe(1)
    expect(claimInvariants(claims)).toEqual([])
  })

  it("the corpus gate accepts the intended refutation (no violation: exit 0), and the path mode, which never applies the corpus list, exits 1", () => {
    expect(gate.CORPUS_INTENDED_REFUTATIONS.has(REFUTED_FN)).toBe(true)
    expect(gate.checkCorpusClaims(claims)).toEqual([])
    expect(checkFile(claims)).toBe(1)
    expect(err).toContain(`check-report-claims:   because: ${REFUTED_FN}: spec is REFUTED`)
  })

  it("a forged copy with the REFUTED replay record removed fails the corpus gate and exits 1 in the path mode", () => {
    const forged = copy()
    for (const source of declOf(forged, REFUTED_FN).spec.evidence) for (const ev of source) delete ev.replay
    expect(gate.checkCorpusClaims(forged).length).toBeGreaterThan(0)
    expect(checkFile(forged)).toBe(1)
  })

  it("an intended refutation the Lean oracle did not agree with is not excused, though the TS replay alone keeps it REFUTED", () => {
    const skipped = copy()
    for (const source of declOf(skipped, REFUTED_FN).spec.evidence) for (const ev of source) ev.replay.lean = { k: "skipped", reason: "the replay did not run" }
    expect(gate.checkCorpusClaims(skipped)).toEqual([`intended refutation ${REFUTED_FN}: no counterexample confirmed by the TypeScript replay with the Lean oracle agreeing`, `verdict is "fail", not pass`, `  because: ${REFUTED_FN}: spec is REFUTED`])
  })

  it("an intended refutation that is gone fails the gate; a REFUTED that is not on the list is never excused", () => {
    const gone = gate.checkCorpusClaims(claims, new Map([...gate.CORPUS_INTENDED_REFUTATIONS, ["v:apps/spec-claims.ts#ghost", "absent"], [BOUNDED_FN, "not refuted"]]))
    expect(gone).toEqual([`intended refutation v:apps/spec-claims.ts#ghost: no such declaration`, `intended refutation ${BOUNDED_FN}: spec is BOUNDED, not REFUTED`])
    expect(gate.checkCorpusClaims(claims, new Map())).toEqual([`verdict is "fail", not pass`, `  because: ${REFUTED_FN}: spec is REFUTED`])
  })
})
