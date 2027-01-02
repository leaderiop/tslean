import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { SourceSpan, TsirModule } from "@ts-lean/tsir"
import { moduleHash } from "@ts-lean/tsir"
import { CLAIM_LEVEL_DEFINITIONS } from "../src/claims.ts"
import { DRT_REPORT_FORMAT, ORACLE_RECORD, pendingWarning } from "@ts-lean/drt/without-runner"
import { assembleReport, exitCode, fixtureDeviations, reportDigest, textSummary, validateReport } from "../src/commands/verify.ts"
import type { ReportStep } from "../src/commands/verify.ts"
import { checkToolchainVersion, processToolchain, resolveLake } from "../src/lean/index.ts"
import { combineTslC3, outcomeDeclarations, realmReliance, reportDeclarations, tslC3, tslC3Line } from "../src/tsl-c3.ts"
import { DOUBLE, REPO, exists, keptElaborations, removeScratch, runCli, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanCorpus", "TsLeanProofs", "TsLeanJudge")

/* T-P2-10: `ts-lean translate` / `ts-lean verify` and tsl-report/1.
 *
 * The corpus golden `test/golden/corpus.report.digest.json` is the DIGEST of
 * the committed corpus's report (its sha256 and size, so a match means the
 * report is byte-identical, plus the verdict, steps, summary, theorem
 * statuses and register ids in reviewable form; the ~1.1 MB report itself
 * restates the corpus and the proofs and is not committed). It is
 * regenerated EXPLICITLY (never by this test) with
 *
 *   node --experimental-strip-types packages/cli/src/main.ts verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json
 *
 * whenever the corpus, its goldens or the proofs change. A change of the corpus TSIR, the text of an assumption too, needs
 * `pnpm ts-lean drt --profile pr` first: the comparison with Node counts only for the TSIR it ran on. */

const GOLDEN = join(REPO, "packages/cli/test/golden/corpus.report.digest.json")

removeScratch()

describe("ts-lean verify on the corpus (T-P2-10)", () => {
  it("exits 0, writes a schema-valid report whose digest is the golden, and is byte-deterministic (the rerun redoes extract, translate and report assembly; Lean's audit and introspection answers are replayed)", async () => {
    const dir = tempDir("tsl-verify-")
    // T-TRK-03: both runs in this process. The second reruns everything but the kernel audit and the theorem
    // introspection (their Lean answers are replayed from the first), so it costs seconds, not a second gate.
    // What this rerun does NOT prove: that two real Lean elaborations agree. That is covered elsewhere: the golden digest
    // below (the audit and introspection verdicts of a report written at another time) and the separate processes of
    // check-steps 51/75/76 (check-lean-axioms on TsLean, TsLeanCorpus, TsLeanProofs) and 90 (a verify run of its own).
    const real = processToolchain(resolveLake())
    checkToolchainVersion(real, REPO)
    const lean = keptElaborations(real)
    const a = await verifyInProcess(["--gate", "--root", REPO, "--report", join(dir, "a.json"), "--digest", join(dir, "a.digest.json")], lean.recording)
    expect(a.code, a.stdout).toBe(0)
    expect(a.stdout).toContain("verify: verdict pass")
    // The line says what to run. Without it the digest below differs only in how many theorems were never compared.
    expect(a.stdout.split("\n").filter((line) => line.includes("STALE COMPARISON"))).toEqual([])
    const text = readFileSync(join(dir, "a.json"), "utf8")
    const report = JSON.parse(text) as Report
    expect(validateReport(report)).toEqual([])
    // Two runs, byte-identical (no timestamp, no absolute path, sorted).
    const b = await verifyInProcess(["--gate", "--root", REPO, "--report", join(dir, "b.json")], lean.replay)
    expect(b.code, b.stdout).toBe(0)
    expect(lean.unreplayed(), "the second run elaborated everything the first did").toEqual([])
    expect(readFileSync(join(dir, "b.json"), "utf8")).toBe(text)
    expect(text).not.toContain(REPO)
    // The digest is the report's (sha256 over the written bytes), and it is
    // the golden (regenerate explicitly, see the header). On a mismatch the
    // readable fields are compared first, so the failure says what changed.
    const digest = readFileSync(join(dir, "a.digest.json"), "utf8")
    expect(JSON.parse(digest)).toEqual(reportDigest(text))
    const golden = readFileSync(GOLDEN, "utf8")
    const { report: _fresh, ...freshClaims } = JSON.parse(digest) as Record<string, unknown>
    const { report: _golden, ...goldenClaims } = JSON.parse(golden) as Record<string, unknown>
    expect(freshClaims, "the corpus report's claims changed: regenerate the golden (see the header)").toEqual(goldenClaims)
    expect(digest, "the corpus report changed: regenerate the golden (see the header)").toBe(golden)

    // What the report must say about the corpus (T-P3-11, H-11, externals).
    expect(report.steps.map((s) => [s.step, s.status])).toEqual([["extract", "pass"], ["translate", "pass"], ["build", "pass"], ["audit", "pass"], ["theorems", "pass"]])
    const decl = (id: string) => report.declarations.find((d) => d.id === id)!
    const simplify = decl("v:apps/simplify-policy.ts#simplify")
    expect(simplify.assumptions).toContain("a:realm.6.simplify.1")
    expect(simplify.theorems.length).toBeGreaterThan(0)
    const aboutSimplify = report.theorems.filter((t) => t.about.includes("v:apps/simplify-policy.ts#simplify"))
    expect(aboutSimplify.length).toBeGreaterThan(0)
    for (const t of aboutSimplify) expect(t.assumptions).toContain("a:realm.6.simplify.1")
    expect(decl("v:apps/payment-service.ts#withStoredReceipt").assumptions).toContain("a:realm.6.withStoredReceipt.1")
    const provenance = report.theorems.filter((t) => t.name.startsWith("TsLeanProofs.PermissionProvenance.") && t.about.length > 0)
    expect(provenance.length).toBeGreaterThan(0)
    for (const t of provenance) expect(t.assumptions).toContain("d:fixture.apps/permission-provenance.ts")
    // T-P2-26: `Number.isInteger/isFinite/isNaN` are interpreted, so no corpus theorem carries their external hypothesis
    // any more (NumberGuardErasure's `Specs` is deleted). T-P2-138: `Map#get` and `ReadonlyMap#get` are interpreted too, so
    // the groupByHead, projectRec and project theorems hold without `MapGetSpec` / `ReadonlyMapGetSpec`: the corpus has no
    // theorem under an external hypothesis, and the register holds none.
    expect(report.theorems.filter((t) => t.hypotheses.some((h) => h.kind === "external")).map((t) => t.name)).toEqual([])
    for (const name of ["TsLeanProofs.GroupByHead.groupByHead_eq", "TsLeanProofs.GroupByHead.groupByHead_mem", "TsLeanProofs.FieldPathProject.projectRec_one_segment", "TsLeanProofs.FieldPathProject.project_recurse"]) {
      // What is left are input premises (`h :: t ∈ tails`, `k ≠ "*"`), each part of the statement.
      const theorem = report.theorems.find((t) => t.name === name)!
      expect([theorem.status, theorem.hypotheses.filter((h) => h.kind !== "premise"), theorem.assumptions.filter((a) => a.startsWith("h:"))], name).toEqual(["PROVEN", [], []])
    }
    expect(report.assumptions.filter((a) => a.kind === "external-hypothesis")).toEqual([])
    expect(report.assumptions.map((a) => a.id)).not.toContain("h:TsLeanProofs.NumberGuardErasure.Specs")
    // An input precondition is a premise of the statement, not an assumption.
    expect(report.assumptions.map((a) => a.id)).not.toContain("h:TsLeanProofs.PermissionKey.colonFree")
    // Refused declarations are reported, never absent, and have no theorem.
    const refused = report.declarations.filter((d) => d.extraction.status === "refused")
    expect(refused.length).toBeGreaterThan(0)
    for (const d of refused) expect([d.translation.status, d.build, d.theorems.length]).toEqual(["not-reached", "not-reached", 0])
    // Every theorem listed is PROVEN only with allowed axioms.
    for (const t of report.theorems) if (t.status === "PROVEN") expect(t.axioms.every((x) => ["propext", "Classical.choice", "Quot.sound"].includes(x))).toBe(true)
  }, 900000)
})

/** T-P6-33 (H-15): the TSL-C3 line of `verify`, through the one counting definition the generality census uses. */
describe("TSL-C3 in verify (H-15): the census's counting definition", () => {
  const row = (id: string, extraction: string, translation: string, build: string) => ({ id, extraction: { status: extraction }, translation: { status: translation }, build })
  const manifest = { refused: [{ decl: "v:a.ts#bad" }, { decl: "t:a.ts#C" }], typeSpans: [{ decl: "t:a.ts#T" }, { decl: "t:a.ts#Alias" }] }
  const rows = [
    row("t:a.ts#C", "refused", "not-reached", "not-reached"),
    row("t:a.ts#Enum!=<<==>>=", "extracted", "translated", "built"),
    row("t:a.ts#T", "extracted", "translated", "built"),
    row("v:a.ts#bad", "refused", "not-reached", "not-reached"),
    row("v:a.ts#f", "extracted", "translated", "built"),
    row("v:a.ts#g", "extracted", "refused", "not-reached"),
    row("v:a.ts#h", "extracted", "translated", "missing"),
  ]

  it("counts the declarations of the manifest and the value rows, never a synthesized type; end to end only when translated and built", () => {
    const decls = reportDeclarations(manifest, rows)
    // The synthesized `Enum…` type has no type span: not a declaration (it made verify report 7/21 on compare-versions).
    expect(decls.map((d) => [d.id, d.extraction]).sort()).toEqual([
      ["t:a.ts#Alias", "typeOnly"],
      ["t:a.ts#C", "refused"],
      ["t:a.ts#T", "typeOnly"],
      ["v:a.ts#bad", "refused"],
      ["v:a.ts#f", "extracted"],
      ["v:a.ts#g", "extracted"],
      ["v:a.ts#h", "extracted"],
    ])
    const c = tslC3(decls)
    expect(c).toEqual({
      definition: "H-15",
      declarations: 7,
      endToEnd: 2,
      rate: 0.2857,
      reexports: 0,
      values: { declarations: 4, extracted: 3, translated: 2, endToEnd: 1, frontRefused: 1, translatorRefused: 1 },
      types: { declarations: 3, typeOnly: 2, translated: 1, endToEnd: 1, refused: 1 },
    })
    expect(tslC3Line(c)).toBe("TSL-C3 (H-15): 2/7 declarations end to end (28.57 %): extracted, translated and Lean-typechecked, re-exports out of the denominator; values 1/4 (3 extracted, 2 translated; 1 refused by the front end, 1 by the translator); type-only 1/2 end to end (1 translated), 1 type declarations refused")
  })

  it("is the census's count of the same outcomes: re-exports seen but never in the denominator", () => {
    const outcomes = [
      { decl: "v:a.ts#bad", status: "refused" },
      { decl: "t:a.ts#C", status: "refused" },
      { decl: "t:a.ts#T", status: "typeOnly" },
      { decl: "t:a.ts#Alias", status: "typeOnly" },
      { decl: "v:a.ts#f", status: "extracted" },
      { decl: "v:a.ts#g", status: "extracted" },
      { decl: "v:a.ts#h", status: "extracted" },
      { decl: "v:index.ts#reexport@1:1", status: "reexport" },
    ]
    const census = tslC3(outcomeDeclarations(outcomes, rows))
    const verify = tslC3(reportDeclarations(manifest, rows))
    expect({ ...census, reexports: 0 }).toEqual(verify)
    expect(census.reexports).toBe(1)
    expect(combineTslC3([census, verify])).toMatchObject({ declarations: 14, endToEnd: 4, rate: 0.2857, reexports: 1 })
    expect(combineTslC3([])).toMatchObject({ declarations: 0, endToEnd: 0, rate: 0 })
  })

  it("needs every stage: a built row whose translation is not `translated` (a forged report) does not count", () => {
    expect(tslC3(reportDeclarations({ refused: [], typeSpans: [] }, [row("v:a.ts#f", "extracted", "refused", "built")])).endToEnd).toBe(0)
  })

  it("refuses a declaration counted twice", () => {
    expect(() => tslC3(reportDeclarations({ refused: [{ decl: "v:a.ts#f" }], typeSpans: [] }, [row("v:a.ts#f", "extracted", "translated", "built")]))).toThrow(/v:a.ts#f is counted twice/)
  })
})

describe("ts-lean translate (T-P2-10)", () => {
  it("--check on the committed corpus exits 0; writing reproduces the same bytes", () => {
    const check = runCli(["translate", "--check"])
    expect(check.code, `${check.stdout}${check.stderr}`).toBe(0)
    expect(check.stdout).toMatch(/translate: 53 modules, \d+ declarations translated, 0 refused by the translator/)
    const out = tempDir("tsl-translate-")
    expect(runCli(["translate", "--out", out]).code).toBe(0)
    for (const rel of ["TsLeanCorpus.lean", "TsLeanCorpus/Apps/NumberGuardErasure.lean", "TsLeanCorpus/Apps/NumberGuardErasure.sourcemap.json", "TsLeanCorpus/Oracle.lean"]) {
      expect(readFileSync(join(out, rel), "utf8"), rel).toBe(readFileSync(join(REPO, "lean", rel), "utf8"))
    }
    // A changed file is stale under --check (exit 3).
    writeFileSync(join(out, "TsLeanCorpus/Shapes.lean"), "-- edited\n")
    writeFileSync(join(out, "TsLeanCorpus/Stray.lean"), "-- orphan\n")
    const stale = runCli(["translate", "--out", out, "--check"])
    expect(stale.code).toBe(3)
    expect(stale.stderr).toContain("stale: ")
    expect(stale.stderr).toContain("orphan: ")
  }, 300000)

  it("refuses TSIR outside the accepted range or with an undeclared key (exit 2)", () => {
    const src = join(REPO, "fixtures/golden/tsir")
    const make = (edit: (manifest: Record<string, unknown>, module: Record<string, unknown>) => void): string => {
      const dir = tempDir("tsl-translate-tsir-")
      const manifest = JSON.parse(readFileSync(join(src, "manifest.json"), "utf8")) as Record<string, unknown>
      const first = (manifest.modules as string[])[0]!
      const file = `${first.replaceAll("/", "__").replace(/\.ts$/, "")}.tsir.json`
      const module = JSON.parse(readFileSync(join(src, file), "utf8")) as Record<string, unknown>
      manifest.modules = [first]
      edit(manifest, module)
      writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest))
      writeFileSync(join(dir, file), JSON.stringify(module))
      return dir
    }
    expect(runCli(["translate", "--tsir", make(() => {}), "--out", tempDir("tsl-translate-ok-")]).code).toBe(0)
    const version = runCli(["translate", "--tsir", make((m) => { m.schemaVersion = "tsir/9.9" }), "--out", tempDir("tsl-x-")])
    expect(version.code).toBe(2)
    expect(version.stderr).toMatch(/tsir\/9\.9/)
    const extra = runCli(["translate", "--tsir", make((_m, mod) => { mod.surprise = true }), "--out", tempDir("tsl-x-")])
    expect(extra.code).toBe(2)
    expect(extra.stderr).toMatch(/surprise/)
    // The manifest is decoded as strictly as the modules, at any depth.
    const manifestExtra = runCli(["translate", "--tsir", make((m) => { m.surprise = true }), "--out", tempDir("tsl-x-")])
    expect(manifestExtra.code).toBe(2)
    expect(manifestExtra.stderr).toMatch(/undeclared key "surprise"/)
    const rowExtra = runCli(["translate", "--tsir", make((m) => { (m.realmReliances as Record<string, unknown>[]).push({ decl: "v:apps/x.ts#f", assumption: "a:realm.6", id: "a:realm.6.f.1", span: { file: "apps/x.ts", start: 0, end: 1, line: 1, column: 1 }, scope: "all" }) }), "--out", tempDir("tsl-x-")])
    expect(rowExtra.code).toBe(2)
    expect(rowExtra.stderr).toMatch(/realmReliances\[\d+\]: undeclared key "scope"/)
    const orphanDir = make(() => {})
    writeFileSync(join(orphanDir, "apps__nowhere.tsir.json"), "{}")
    expect(runCli(["translate", "--tsir", orphanDir, "--out", tempDir("tsl-x-")]).code).toBe(2)
  }, 300000)
})

describe("ts-lean translate beyond the corpus (T-P2-43)", () => {
  it("translates `extract --out` under a root namespace of its own, and owns the <Root>/ tree it writes", () => {
    const project = tsProject({ "index.ts": DOUBLE, "lib/util.ts": "export function inc(n: number): number {\n  return n + 1\n}\n" })
    const tsir = join(project, "tsir")
    expect(runCli(["extract", "--project", join(project, "tsconfig.json"), "--out", tsir]).code).toBe(0)
    const out = tempDir("tsl-translate-project-")
    const r = runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj"])
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0)
    expect(r.stdout).toMatch(/translate: 2 modules, 2 declarations translated, 0 refused by the translator/)
    expect(readFileSync(join(out, "MyProj.lean"), "utf8")).toBe("import MyProj.External\nimport MyProj.Shapes\nimport MyProj.Index\nimport MyProj.Lib.Util\n")
    const index = readFileSync(join(out, "MyProj/Index.lean"), "utf8")
    expect(index).toContain("namespace MyProj.Index")
    expect(index).toContain("import MyProj.External")
    expect(index).not.toContain("TsLeanCorpus")
    expect(readFileSync(join(out, "MyProj/Oracle.lean"), "utf8")).toContain("def main : IO Unit := TsLean.Oracle.serve MyProj.Oracle.lookup")
    expect(JSON.parse(readFileSync(join(out, "MyProj/Index.sourcemap.json"), "utf8")).entries[0].lean).toBe("MyProj.Index.double")
    expect(runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj", "--check"]).code).toBe(0)

    // Write mode removes what it no longer generates (a module gone from the
    // project), so a later --check finds no orphan; emptied directories go too.
    rmSync(join(project, "lib"), { recursive: true, force: true })
    expect(runCli(["extract", "--project", join(project, "tsconfig.json"), "--out", tsir]).code).toBe(0)
    expect(runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj", "--check"]).stderr).toMatch(/orphan: .*MyProj\/Lib\/Util\.lean/)
    const pruned = runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj"])
    expect(pruned.code, `${pruned.stdout}${pruned.stderr}`).toBe(0)
    expect(pruned.stdout).toMatch(/removed .*MyProj\/Lib\/Util\.lean \(no longer generated\)/)
    expect(exists(join(out, "MyProj/Lib"))).toBe(false)
    expect(runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj", "--check"]).code).toBe(0)

    // A file the translator does not generate is never deleted: the write is
    // refused, nothing written.
    writeFileSync(join(out, "MyProj/Notes.lean"), "theorem mine : True := trivial\n")
    writeFileSync(join(out, "MyProj/Index.lean"), "-- edited\n")
    const foreign = runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj"])
    expect(foreign.code).toBe(2)
    expect(foreign.stderr).toMatch(/MyProj\/Index\.lean, .*MyProj\/Notes\.lean: on a path the translator owns \(MyProj\.lean, MyProj\/\), but not a file it generates/)
    expect(readFileSync(join(out, "MyProj/Notes.lean"), "utf8")).toBe("theorem mine : True := trivial\n")
    expect(readFileSync(join(out, "MyProj/Index.lean"), "utf8")).toBe("-- edited\n")
    rmSync(join(out, "MyProj/Notes.lean"))
    expect(runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj"]).code).toBe(2)
    // A file saying "do not edit" is not therefore the translator's (review):
    // only its own marker lines make a file generated.
    writeFileSync(join(out, "MyProj/Index.lean"), "import TsLean\n-- my lemmas; do not edit\n")
    expect(runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj"]).stderr).toMatch(/MyProj\/Index\.lean: on a path the translator owns/)
    expect(readFileSync(join(out, "MyProj/Index.lean"), "utf8")).toBe("import TsLean\n-- my lemmas; do not edit\n")
    writeFileSync(join(out, "MyProj/Extra.lean"), "import TsLean\n/-! Mine. -/ -- do not edit\n")
    rmSync(join(out, "MyProj/Index.lean"))
    expect(runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj"]).stderr).toMatch(/MyProj\/Extra\.lean: on a path the translator owns/)
    expect(readFileSync(join(out, "MyProj/Extra.lean"), "utf8")).toBe("import TsLean\n/-! Mine. -/ -- do not edit\n")
    rmSync(join(out, "MyProj/Extra.lean"))
    // A hand-written root module, or a symbolic link on a path it writes, is
    // not overwritten either.
    writeFileSync(join(out, "MyProj.lean"), "import MyProj.Index\ntheorem mine : True := trivial\n")
    expect(runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj"]).stderr).toMatch(/MyProj\.lean: on a path the translator owns/)
    expect(readFileSync(join(out, "MyProj.lean"), "utf8")).toBe("import MyProj.Index\ntheorem mine : True := trivial\n")
    rmSync(join(out, "MyProj.lean"))
    const elsewhere = tempDir("tsl-translate-link-")
    writeFileSync(join(elsewhere, "keep.lean"), "import TsLean\n-- generated from index.ts — do not edit\n")
    symlinkSync(join(elsewhere, "keep.lean"), join(out, "MyProj/Index.lean"))
    expect(runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj"]).stderr).toMatch(/MyProj\/Index\.lean: on a path the translator owns/)
    expect(readFileSync(join(elsewhere, "keep.lean"), "utf8")).toBe("import TsLean\n-- generated from index.ts — do not edit\n")
    rmSync(join(out, "MyProj/Index.lean"))
    expect(runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj"]).code).toBe(0)
    expect(runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "MyProj", "--check"]).code).toBe(0)

    // The root namespace is a capitalised Lean identifier, never TsLean.
    for (const bad of ["TsLean", "my", "A.B", "Option"]) expect(runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", bad]).code, bad).toBe(2)
  }, 300000)

  it("refuses modules the generated Lean layout cannot hold, located (TSL-E510, exit 2)", () => {
    const project = tsProject({
      "a-b.ts": "export function f(n: number): number {\n  return n\n}\n",
      "aB.ts": "export function g(n: number): number {\n  return n\n}\n",
      "oracle.ts": "export function h(n: number): number {\n  return n\n}\n",
      "2fa.ts": "export function k(n: number): number {\n  return n\n}\n",
    })
    const tsir = join(project, "tsir")
    expect(runCli(["extract", "--project", join(project, "tsconfig.json"), "--out", tsir]).code).toBe(0)
    const out = tempDir("tsl-translate-layout-")
    const r = runCli(["translate", "--tsir", tsir, "--out", out, "--namespace", "P"])
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(2)
    expect(r.stdout).toMatch(/^2fa\.ts:1:1: TSL-E510 module 2fa\.ts maps to the Lean module <Root>\.2fa, and "2fa" is not a Lean module name component/m)
    expect(r.stdout).toMatch(/^aB\.ts:1:1: TSL-E510 module aB\.ts maps to the Lean module <Root>\.AB, as does module a-b\.ts/m)
    expect(r.stdout).not.toContain("oracle.ts") // its name gets a `_` (T-P6-325)
    expect(exists(join(out, "P.lean"))).toBe(false)
  }, 300000)
})

describe("tsl-report/1 assembly and validation (T-P2-10, T-CLAIM-02)", () => {
  const span = (file: string, start: number, end: number): SourceSpan => ({ file, start, end, line: 1, column: start + 1 })
  const fn = (path: string, name: string, s: SourceSpan) => ({
    id: `v:${path}#${name}`, name, exported: true, typeParams: [], params: [], result: { k: "bool" }, throws: null,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, body: [], span: s, specs: null,
  })
  const path = "apps/probe.ts"
  const mod = {
    path, types: [], constants: [], externals: [],
    functions: [fn(path, "f", span(path, 0, 50)), fn(path, "g", span(path, 60, 120))],
    assumptions: [
      { id: "a:realm.1", k: "realm", span: span(path, 0, 0), note: "builtins unmodified, and no native code that is loaded into the process, whichever way it got in, changes them or a value of the program" },
      { id: "a:exact.f.x", k: "exact", span: span(path, 5, 6), note: "//@ exact x" },
      { id: "a:realm.6.g.1", k: "realm", span: span(path, 70, 75), note: "spread reads own enumerable data properties" },
      { id: "a:trust-1", k: "any", span: span(path, 80, 85), note: "value is typed any" },
    ],
  } as unknown as TsirModule
  const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((s) => ({ step: s, status: "pass", detail: "", failures: [] }))
  const ctx = {
    root: REPO, lakeRoot: REPO, proofBase: REPO, proofBuild: null, proofs: "TsLeanProofs",
    manifest: {
      goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: [path],
      refused: [{ decl: `v:${path}#h`, codes: ["TSL-E400"], span: span(path, 130, 140) }], typeSpans: [], errorDiagnostics: [],
      realmReliances: [{ decl: `v:${path}#g`, assumption: "a:realm.6", id: "a:realm.6.g.1", span: span(path, 70, 75) }],
    },
    modules: [mod],
    leanModules: new Map([[path, "TsLeanCorpus.Apps.Probe"]]),
    maps: [{
      version: "tsl-map/1" as const, module: path, refused: [],
      entries: [
        { lean: "TsLeanCorpus.Apps.Probe.f", kind: "function" as const, tsirId: `v:${path}#f`, leanLine: 3, ts: span(path, 0, 50), spanSource: "tsir" as const },
        { lean: "TsLeanCorpus.Apps.Probe.g", kind: "function" as const, tsirId: `v:${path}#g`, leanLine: 9, ts: span(path, 60, 120), spanSource: "tsir" as const },
      ],
    }],
    intro: {
      kernel: { ok: true, checked: 2, error: null },
      decls: [
        { lean: "TsLeanCorpus.Apps.Probe.f", present: true, deps: ["TsLeanCorpus.Apps.Probe.g"], opaques: [], stops: { reasons: [], operations: [], given: [], later: false } },
        { lean: "TsLeanCorpus.Apps.Probe.g", present: true, deps: [], opaques: [], stops: { reasons: ["nonIntegral"], operations: [], given: [], later: false } },
      ],
      hypotheses: [],
      lookalikes: [],
      theorems: [
        { name: "TsLeanProofs.Probe.f_ok", module: "TsLeanProofs.Probe", line: 4, axioms: ["propext"], about: ["TsLeanCorpus.Apps.Probe.f"], reaches: [], inNode: true, equates: false, hides: [], full: null, statement: "f = pure true", inputs: [{ binder: "h", type: "0 < 1", premise: true }], hypotheses: [{ binder: "h", kind: "premise" as const, constant: null, externals: [], type: "0 < 1" }] },
        { name: "TsLeanProofs.Probe.g_sorry", module: "TsLeanProofs.Probe", line: 9, axioms: ["sorryAx"], about: ["TsLeanCorpus.Apps.Probe.g"], reaches: [], inNode: true, equates: false, hides: [], full: null, statement: "g = pure true", hypotheses: [] },
      ],
    },
  }

  it("a theorem about a function that was never compared with Node says so and keeps its status (T-P6-411)", () => {
    const f = `v:${path}#f`
    const g = `v:${path}#g`
    const row = (key: string, ok: number) => ({ key, seed: 1, cases: 4, distinctInputs: 4, ok, throw: 0, outOfModel: 4 - ok, outside: {}, outOfModelRatio: 0, divergences: 0, harness: 0 })
    const of = (rows: readonly object[] | null, tsirHash = moduleHash(mod)) => {
      const drt = rows === null ? null : { report: "pr.json", doc: { format: DRT_REPORT_FORMAT, modules: [{ path, tsirHash }], functions: rows } }
      const report = assembleReport({ ...ctx, drt } as Parameters<typeof assembleReport>[0], steps) as { declarations: Parameters<typeof reportDeclarations>[1]; theorems: { boundaries: string[]; status: string }[]; summary: Record<string, number>; assumptions: { id: string; statement: string }[]; verdict: string }
      expect(validateReport(report)).toEqual([])
      expect(report.verdict).toBe("pass")
      expect(report.theorems.map((t) => t.status)).toEqual(["PROVEN", "UNPROVEN"])
      const counted = reportDeclarations(ctx.manifest as Parameters<typeof reportDeclarations>[0], report.declarations)
      const text = textSummary(report, false, tslC3(counted), realmReliance(counted, ctx.manifest.realmReliances))
      expect(text.includes("never compared with Node")).toBe(report.theorems.some((t) => t.boundaries.includes("not-compared")))
      return { boundaries: report.theorems.map((t) => t.boundaries), proven: report.summary.provenNotCompared, why: report.assumptions.find((a) => a.id === "b:not-compared")?.statement, text }
    }
    // f calls g: a comparison of f reaches g, one of g does not reach f
    expect(of([row(f, 4)])).toMatchObject({ boundaries: [["model-fault"], ["model-fault"]], proven: 0, why: undefined })
    const onlyG = of([row(f, 0), row(g, 4)])
    expect(onlyG).toMatchObject({ boundaries: [["model-fault", "not-compared"], ["model-fault"]], proven: 1, why: expect.stringContaining("(pr.json)") })
    // the row of a function counts its theorems that are, and says nothing of one with none
    const lineOf = (text: string, id: string): string => text.split("\n").find((l) => l.startsWith(`  ${id}: `))!
    expect(lineOf(onlyG.text, f)).toMatch(/\d+ PROVEN \/ \d+ theorems \(1 about a function never compared with Node\)/)
    expect(lineOf(onlyG.text, g)).not.toContain("never compared")
    expect(onlyG.text).toContain("1 PROVEN (1 of them about a function that was never compared with Node)")
    // a report on another TSIR of the module, and none at all, compared nothing
    const both = [["model-fault", "not-compared"], ["model-fault", "not-compared"]]
    expect(of([row(f, 4)], "0".repeat(64))).toMatchObject({ boundaries: both, proven: 1 })
    expect(of(null)).toMatchObject({ boundaries: both, proven: 1, why: expect.stringContaining("this project has no DRT report") })
  })

  it("says why the translator refused a declaration, and that a pass is about the others (T-P6-672)", () => {
    const report = assembleReport(ctx as Parameters<typeof assembleReport>[0], steps) as Record<string, unknown> & { summary: Record<string, number>; declarations: Parameters<typeof reportDeclarations>[1] }
    const counted = reportDeclarations(ctx.manifest as Parameters<typeof reportDeclarations>[0], report.declarations)
    const lines = (refused: number, refusals: Parameters<typeof textSummary>[4]): string[] =>
      textSummary({ ...report, summary: { ...report.summary, declarations: 9, extractionRefused: 1, translationRefused: refused } }, true, tslC3(counted), realmReliance(counted, ctx.manifest.realmReliances), refusals).split("\n")
    const refusal = (n: number, code = "TSL-E500") => ({ id: `v:${path}#r${n}`, code, message: `has the type T${n}` })
    const got = lines(7, [refusal(0, "TSL-E507"), ...[1, 2, 3, 4, 5, 6].map((n) => refusal(n))])
    expect(got.filter((l) => l.startsWith("verify: no Lean for"))).toEqual([...[1, 2, 3, 4, 5].map((n) => `verify: no Lean for v:${path}#r${n}: TSL-E500 has the type T${n}`), "verify: no Lean for 1 more, which the report lists by their codes"])
    expect(got.at(-1)).toBe("verify: verdict pass; 8 of 9 declarations were refused, and nothing is claimed of them")
    expect(textSummary({ ...report, summary: { ...report.summary, extractionRefused: 0, translationRefused: 0 } }, true, tslC3(counted), realmReliance(counted, ctx.manifest.realmReliances)).split("\n").at(-1)).toBe("verify: verdict pass")
  })

  describe("what Node refuted, and what was not judged (T-P6-607)", () => {
    const [f, g] = [`v:${path}#f`, `v:${path}#g`] // f calls g, g calls nothing
    const row = (key: string, more: object = {}) => ({ key, ok: 200, throw: 0, outOfModel: 0, divergences: 0, harness: 0, ...more })
    const divergence = (key: string, more: object = {}) => ({ key, kind: "ok/ok", status: "confirmed", input: [{ int: "3" }], replay: "ts-lean drt --only it", ...more })
    const all = (doc: object, theorems = ctx.intro.theorems) => {
      const drt = { report: "pr.json", doc: { format: DRT_REPORT_FORMAT, profile: "pr", seed: 1, modules: [{ path, tsirHash: moduleHash(mod) }], functions: [row(f), row(g)], ...doc } }
      const report = assembleReport({ ...ctx, intro: { ...ctx.intro, theorems }, drt } as Parameters<typeof assembleReport>[0], steps) as Record<string, unknown> & { verdict: string; declarations: Parameters<typeof reportDeclarations>[1]; theorems: { boundaries: string[] }[] }
      expect(validateReport(report)).toEqual([])
      const counted = reportDeclarations(ctx.manifest as Parameters<typeof reportDeclarations>[0], report.declarations)
      const text = (gate: boolean): string => textSummary(report, gate, tslC3(counted), realmReliance(counted, ctx.manifest.realmReliances))
      const node = (id: string) => (report.declarations as unknown as { id: string; node: unknown }[]).find((d) => d.id === id)!.node
      return { report, text, node, boundaries: report.theorems.map((t) => t.boundaries.filter((b) => b !== "model-fault")), codes: [exitCode(report, false), exitCode(report, true)] }
    }

    it("a theorem about it says so in its line, and verify fails for that reason", () => {
      const got = all({ functions: [row(f, { ok: 0, divergences: 200 }), row(g)], divergences: [divergence(f)] })
      expect(got.boundaries).toEqual([["fidelity-refuted"], []])
      expect(got).toMatchObject({ report: { verdict: "fail" }, codes: [1, 1] })
      expect(got.node(f)).toEqual({ compared: "refuted", by: null, reason: 'ok/ok on [{"int":"3"}] (ts-lean drt --only it)' })
      expect(got.text(false)).toContain("TsLeanProofs.Probe.f_ok: PROVEN OF THE LEAN MODEL ONLY, REFUTED BY NODE in f · under 1 premise: `0 < 1` · rests on")
      expect(got.text(false)).not.toContain("g_sorry: UNPROVEN OF")
      for (const gate of [false, true]) {
        expect(got.text(gate)).toContain(`verify: REFUTED BY NODE: ${f}: ok/ok on [{"int":"3"}] (ts-lean drt --only it); theorems that rest on it: TsLeanProofs.Probe.f_ok\n`)
        expect(got.text(gate)).toContain("verify: verdict fail: Node refutes what 1 of 2 theorems rest on")
      }
    })

    it("so does one that only calls it; and what a refuted function calls was compared by nothing", () => {
      const callee = all({ functions: [row(f), row(g, { divergences: 1 })], divergences: [divergence(g)] })
      expect(callee.boundaries).toEqual([["fidelity-refuted"], ["fidelity-refuted"]])
      expect(callee.text(false)).toContain("f_ok: PROVEN OF THE LEAN MODEL ONLY, REFUTED BY NODE in g ·")
      // Nobody proved this one of the model either.
      expect(callee.text(false)).toContain("g_sorry: UNPROVEN, REFUTED BY NODE in g (depends on sorryAx)")
      const caller = all({ functions: [row(f, { divergences: 1 })], notRun: [{ key: g, reason: "not exported" }], divergences: [divergence(f)] })
      expect(caller.boundaries).toEqual([["fidelity-refuted"], ["not-compared"]])
      expect(caller.node(g)).toEqual({ compared: "never", by: null, reason: "not exported" })
    })

    it("one that no theorem rests on is listed, and fails under --gate", () => {
      const got = all({ functions: [row(f, { divergences: 1 }), row(g)], divergences: [divergence(f)] }, ctx.intro.theorems.slice(1))
      expect(got).toMatchObject({ report: { verdict: "pass" }, codes: [0, 1] })
      expect(got.text(false)).toContain("no theorem rests on it, but verify --gate fails for it")
      expect(got.text(true)).toContain("no theorem rests on it, and --gate fails for it")
      expect([false, true].map((gate) => got.text(gate).split("\n").at(-1))).toEqual(["verify: verdict pass", "verify: verdict pass, but --gate fails: Node refutes a function (above)"].map((line) => `${line}; 1 of 3 declarations were refused, and nothing is claimed of them`))
      expect(all({}, ctx.intro.theorems.slice(1)).codes).toEqual([0, 0])
    })

    it.each<[string, object, string | null, string]>([
      ["a fault, which only the list of the report has", { divergences: [divergence(f, { kind: "fault", input: [] })] }, "refuted", "fault on [] (ts-lean drt --only it)"],
      ["a count of divergences without a record", { functions: [row(f, { divergences: 2 }), row(g)] }, "refuted", "no record on [] (the report counts 2 and has no record of one)"],
      ["a confirmed divergence beside a flaky one", { divergences: [divergence(f, { status: "flaky" }), divergence(f)] }, "refuted", 'ok/ok on [{"int":"3"}] (ts-lean drt --only it)'],
      ["a flaky divergence", { divergences: [divergence(f, { status: "flaky" })] }, "never", "1 flaky divergence: not reproduced on replay"],
      ["harness failures beside cases that agree", { functions: [row(f, { ok: 199, harness: 1 }), row(g)] }, "never", "1 harness failure"],
      ["a function that was not judged", { functions: [row(f, { ok: 0, harness: 200 }), row(g)], harness: [{ key: f, caseIndex: -1, input: [], detail: "not judged: why" }] }, "never", "200 harness failures: not judged: why"],
      ["a harness record that the count leaves out", { harness: [{ key: f, caseIndex: 0, input: [], detail: "why" }] }, "never", "1 harness failure: why"],
      ["answers of the oracle that belong to no question", { harness: [{ key: ORACLE_RECORD, caseIndex: -1, input: [], detail: "3 lines too many" }] }, "never", "3 lines too many"],
      ["a timer that the module still held", { warnings: [pendingWarning(path, 2)] }, "never", pendingWarning(path, 2)],
      ["a timer of another module", { warnings: [pendingWarning("apps/other.ts", 2)] }, "itself", ""],
      ["another warning", { warnings: [`${f}: 60 % of the cases are outside the model`] }, "itself", ""],
      ["every case outside the model", { functions: [row(f, { ok: 0, outOfModel: 200 }), row(g)] }, "never", "every one of 200 cases was outside the model"],
      ["another text of the module", { modules: [{ path, tsirHash: "0".repeat(64) }], divergences: [divergence(f)] }, "never", "pr.json is of another text of apps/probe.ts"],
    ])("%s", (_, doc, compared, reason) => {
      const got = all(doc)
      expect(got.node(f)).toEqual({ compared, by: null, reason: reason === "" ? null : reason })
      expect(got.boundaries[0]).toEqual(compared === "refuted" ? ["fidelity-refuted"] : compared === "never" ? ["not-compared"] : [])
      expect(got.report.verdict).toBe(compared === "refuted" ? "fail" : "pass")
    })

    it("a divergence of a function that the report does not count refutes it all the same", () => {
      const got = all({ functions: [row(g)], notRun: [{ key: f, reason: "not exported" }], divergences: [divergence(f)] })
      expect(got.node(f)).toEqual({ compared: "refuted", by: null, reason: 'ok/ok on [{"int":"3"}] (ts-lean drt --only it)' })
      expect(got).toMatchObject({ boundaries: [["fidelity-refuted"], []], codes: [1, 1] })
      expect(all({ functions: [row(f, { divergences: 5 }), row(f), row(g)] }).codes, "two entries of one function").toEqual([1, 1])
    })

    it.each([["a function that the project does not have", `v:${path}#gone`], ["a declaration that is not translated", ""], ["a module that the project does not have", "v:apps/gone.ts#f"]])("a divergence of %s fails verify and is named", (_, given) => {
      const key = given !== "" ? given : (all({}).report.declarations as unknown as { id: string; node: unknown }[]).find((d) => d.node === null)!.id
      const got = all({ divergences: [divergence(key)] })
      expect(got).toMatchObject({ report: { verdict: "fail", unplacedDivergences: [key] }, boundaries: [[], []], codes: [1, 1] })
      for (const gate of [false, true]) {
        expect(got.text(gate)).toContain(`verify: REFUTED BY NODE: ${key}: the DRT report has a divergence of it, and the project has no translated function of this name`)
        expect(got.text(gate)).toContain("verify: verdict fail: 1 divergences of the DRT report have no function here (above)")
      }
      const { unplacedDivergences: _lost, ...silent } = got.report
      expect(validateReport(silent)).toEqual([expect.stringContaining("report.verdict: must be pass exactly when")])
      expect(validateReport({ ...got.report, verdict: "pass" })).toEqual([expect.stringContaining("report.verdict: must be pass exactly when")])
      expect(all({}).report).not.toHaveProperty("unplacedDivergences")
      expect(all({ modules: [{ path, tsirHash: "0".repeat(64) }], divergences: [divergence(key)] }).report.verdict, "a changed module of the project").toBe(key.includes(path) ? "pass" : "fail")
    })

    it("a report that leaves the boundary out, or passes with it, is refused", () => {
      const forged = (change: (r: { verdict: string; theorems: { boundaries: string[] }[] }) => void): string[] => {
        const report = structuredClone(all({ divergences: [divergence(f)] }).report)
        change(report)
        return validateReport(report)
      }
      expect(forged((r) => { r.verdict = "pass" })).toEqual([expect.stringContaining("report.verdict: must be pass exactly when")])
      expect(forged((r) => { r.theorems[0]!.boundaries = ["model-fault"] })).toEqual([expect.stringContaining("report.theorems[0].boundaries: fidelity-refuted stands exactly where")])
      expect(forged((r) => { r.theorems[1]!.boundaries.push("fidelity-refuted") })).toEqual([expect.stringContaining("report.theorems[1].boundaries: fidelity-refuted stands exactly where")])
    })
  })

  it("a theorem about a constant that was never compared with Node says so, and not when a compared function reads it (T-P6-411)", () => {
    const k = `v:${path}#k`
    const withK = { ...mod, constants: [{ id: k, name: "k", exported: true, type: { k: "bool" }, value: { k: "lit", value: true, type: { k: "bool" }, span: span(path, 204, 208) }, span: span(path, 200, 210) }] } as unknown as TsirModule
    const of = (deps: string[]) => {
      const drt = { report: "pr.json", doc: { format: DRT_REPORT_FORMAT, modules: [{ path, tsirHash: moduleHash(withK) }], functions: [{ key: `v:${path}#g`, ok: 4, throw: 0, divergences: 0 }] } }
      const world = {
        ...ctx, drt, modules: [withK],
        maps: [{ ...ctx.maps[0]!, entries: [...ctx.maps[0]!.entries, { lean: "TsLeanCorpus.Apps.Probe.k", kind: "constant" as const, tsirId: k, leanLine: 12, ts: span(path, 200, 210), spanSource: "tsir" as const }] }],
        intro: {
          ...ctx.intro,
          decls: [ctx.intro.decls[0]!, { ...ctx.intro.decls[1]!, deps }, { lean: "TsLeanCorpus.Apps.Probe.k", present: true, deps: [], opaques: [], stops: { reasons: [], operations: [], given: [], later: false } }],
          theorems: [{ name: "TsLeanProofs.Probe.k_ok", module: "TsLeanProofs.Probe", line: 14, axioms: [], about: ["TsLeanCorpus.Apps.Probe.k"], reaches: [], inNode: true, equates: false, hides: [], full: null, statement: "k = 1", hypotheses: [] }],
        },
      }
      const report = assembleReport(world as unknown as Parameters<typeof assembleReport>[0], steps) as { theorems: { about: string[]; boundaries: string[] }[] }
      return report.theorems.map((t) => [t.about, t.boundaries])
    }
    expect(of([])).toEqual([[[k], ["not-compared"]]])
    expect(of(["TsLeanCorpus.Apps.Probe.k"])).toEqual([[[k], []]])
  })

  it("attributes exact boundaries, realm reliances and trust points to declarations, and follows the dependency closure", () => {
    const report = assembleReport(ctx, steps) as Report
    expect(validateReport(report)).toEqual([])
    const d = (id: string) => report.declarations.find((x) => x.id === `v:${path}#${id}`)!
    expect(d("f").assumptions).toEqual(["a:exact.f.x", "a:realm.1"])
    expect(d("g").assumptions).toEqual(["a:realm.1", "a:realm.6.g.1", "a:trust-1"])
    expect(d("h")).toMatchObject({ extraction: { status: "refused" }, translation: { status: "not-reached" }, build: "not-reached", theorems: [] })
    const f = report.theorems.find((t) => t.name === "TsLeanProofs.Probe.f_ok")!
    // f calls g: a theorem about f rests on g's assumptions and fault boundary too.
    expect(f.assumptions).toEqual(["a:exact.f.x", "a:realm.1", "a:realm.6.g.1", "a:trust-1"])
    expect(report.assumptions.find((a) => a.id === "a:exact.f.x")).toMatchObject({ kind: "exact-boundary", decls: [`v:${path}#f`] })
    expect(report.assumptions.find((a) => a.id === "a:realm.6.g.1")).toMatchObject({ kind: "realm-reliance", decls: [`v:${path}#g`] })
    // sorryAx: never PROVEN.
    expect(report.theorems.find((t) => t.name === "TsLeanProofs.Probe.g_sorry")!.status).toBe("UNPROVEN")
    expect(d("g").theorems).toEqual([{ name: "TsLeanProofs.Probe.g_sorry", status: "UNPROVEN" }])
  })

  it("a located reliance on realm assumption 7 (a `Date` member call, T-P6-52) is a realm-reliance row of its declaration, next to the module-wide a:realm.7", () => {
    const dated = {
      ...mod,
      assumptions: [
        ...mod.assumptions,
        { id: "a:realm.7", k: "realm", span: span(path, 0, 0), note: "a value typed `Date`, `Map`, `ReadonlyMap`, `Set` or `ReadonlySet` was made by the `Date`, `Map` or `Set` of this realm itself, not by a class that extends it and not by hand: its prototype is the one of that constructor, and it has no own member with the name of a built-in one, or with a well-known symbol as its key (`Symbol.iterator`, `Symbol.toPrimitive`, `Symbol.isConcatSpreadable` and the others); an `Effect` from code that is not verified is as the library `effect` made it, with no member of its own in place of one that the library gives it, such as its iterator or its `value`" },
        { id: "a:realm.7.f.1", k: "realm", span: span(path, 10, 20), note: "`Date#getTime` asks a `Date` that may come from code that is not verified" },
      ],
    } as unknown as TsirModule
    const report = assembleReport({ ...ctx, modules: [dated], manifest: { ...ctx.manifest, realmReliances: [...ctx.manifest.realmReliances, { decl: `v:${path}#f`, assumption: "a:realm.7", id: "a:realm.7.f.1", span: span(path, 10, 20) }] } }, steps) as Report
    expect(validateReport(report)).toEqual([])
    const f = report.declarations.find((x) => x.id === `v:${path}#f`)!
    expect(f.assumptions).toEqual(["a:exact.f.x", "a:realm.1", "a:realm.7", "a:realm.7.f.1"])
    expect(report.assumptions.find((a) => a.id === "a:realm.7.f.1")).toMatchObject({ kind: "realm-reliance", decls: [`v:${path}#f`] })
    expect(report.assumptions.find((a) => a.id === "a:realm.7")).toMatchObject({ kind: "realm" })
  })

  it("a located reliance on realm assumption 8 (a local-time member call, T-P6-54) is a realm-reliance row of its declaration, next to the module-wide a:realm.8", () => {
    const local = {
      ...mod,
      assumptions: [
        ...mod.assumptions,
        { id: "a:realm.8", k: "realm", span: span(path, 0, 0), note: "every local-time operation of a run reads one host time-zone offset function, which does not change during the run (e.g. `process.env.TZ` is not reassigned; Node 26 breaks this by itself where a zone changes its offset twice within 19 days: its answer in between can depend on the dates read before), and LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify" },
        { id: "a:realm.8.f.1", k: "realm", span: span(path, 10, 20), note: "`Date#getHours` reads local time" },
      ],
    } as unknown as TsirModule
    const report = assembleReport({ ...ctx, modules: [local], manifest: { ...ctx.manifest, realmReliances: [...ctx.manifest.realmReliances, { decl: `v:${path}#f`, assumption: "a:realm.8", id: "a:realm.8.f.1", span: span(path, 10, 20) }] } }, steps) as Report
    expect(validateReport(report)).toEqual([])
    const f = report.declarations.find((x) => x.id === `v:${path}#f`)!
    expect(f.assumptions).toEqual(["a:exact.f.x", "a:realm.1", "a:realm.8", "a:realm.8.f.1"])
    expect(report.assumptions.find((a) => a.id === "a:realm.8.f.1")).toMatchObject({ kind: "realm-reliance", decls: [`v:${path}#f`] })
    expect(report.assumptions.find((a) => a.id === "a:realm.8")).toMatchObject({ kind: "realm" })
  })

  /** T-TRK-19: the report cites a fixture-deviation row by its module id; a README edit above the row must not move it. */
  const provenanceReport = (readme: string): { text: string; entry: Record<string, unknown> | undefined } => {
    const root = tempDir("tsl-verify-provenance-")
    mkdirSync(join(root, "fixtures"), { recursive: true })
    writeFileSync(join(root, "fixtures/DEVIATIONS.md"), readme)
    const report = assembleReport({ ...ctx, root }, steps) as Report
    expect(validateReport(report)).toEqual([])
    return { text: JSON.stringify(report), entry: (report.assumptions as unknown as Record<string, unknown>[]).find((a) => a.id === `d:fixture.${path}`) }
  }
  const row = `| \`${path}\` | app | INV (CCR-EL-089); gate H-11 option A | pure fold. **Deviates from qadi**: reworked (gate H-11). |`
  const readme = (above: number, text = row): string => `# Fixtures\n\n| Path | Kind | Origin | Notes |\n| --- | --- | --- | --- |\n${"| `other.ts` | app | x | a plain row |\n".repeat(above)}${text}\n`
  const sha = (text: string): string => createHash("sha256").update(text).digest("hex")

  it("cites a fixture-deviation row by its module id and the file, never by a line of it", () => {
    const base = provenanceReport(readme(1))
    expect(base.entry).toMatchObject({ kind: "fixture-deviation", level: "ASSUMED", modules: [path], source: { file: "fixtures/DEVIATIONS.md", line: 1, column: 1 } })
    expect(base.entry!.statement).toContain("human gate H-11")
    // Inserting lines above the row, in any number, leaves the report byte-identical.
    for (const above of [0, 2, 17, 300]) expect(sha(provenanceReport(readme(above)).text), `${above} rows above`).toBe(sha(base.text))
    // Control: the report is not blind to the file. A different row text (the human gate) changes it.
    const changed = provenanceReport(readme(1, row.replace("gate H-11 option A", "gate H-12 option A")))
    expect(sha(changed.text)).not.toBe(sha(base.text))
    expect(changed.entry!.statement).toContain("human gate H-12")
    // ... and so does a deviation row that is no longer one.
    expect(provenanceReport(readme(1, row.replace("**Deviates from qadi**", "Derived from qadi"))).entry).toBeUndefined()
  })

  it("reads the rows in fixtures/DEVIATIONS.md only: a row of fixtures/README.md changes nothing (T-P6-439)", () => {
    const root = tempDir("tsl-verify-readme-")
    mkdirSync(join(root, "fixtures"), { recursive: true })
    const registered = (): unknown[] => (assembleReport({ ...ctx, root }, steps) as Report).assumptions.filter((a) => a.id.startsWith("d:fixture."))
    writeFileSync(join(root, "fixtures/README.md"), readme(1))
    expect(registered()).toEqual([])
    writeFileSync(join(root, "fixtures/DEVIATIONS.md"), readme(0))
    expect(registered()).toHaveLength(1)
  })

  it("fixtureDeviations returns the module and gate of each Deviates-from row and nothing positional", () => {
    const root = tempDir("tsl-verify-deviations-")
    writeFileSync(join(root, "README.md"), `| \`a.ts\` | x | y | **Deviates from z**, gate H-3. |\n| \`b.ts\` | x | y | plain |\n| \`c/d.ts\` | x | y | **Deviates from w** |\n`)
    expect(fixtureDeviations(root, "README.md")).toEqual([{ module: "a.ts", gate: "H-3" }, { module: "c/d.ts", gate: null }])
    expect(fixtureDeviations(root, "missing.md")).toEqual([])
  })

  it("the validator rejects an overstated or malformed report", () => {
    const good = assembleReport(ctx, steps) as Record<string, unknown> & Report
    expect(validateReport(good)).toEqual([])
    const clone = () => JSON.parse(JSON.stringify(good)) as Record<string, unknown> & Report
    const sorryProven = clone()
    sorryProven.theorems.find((t) => t.name === "TsLeanProofs.Probe.g_sorry")!.status = "PROVEN"
    // The overstatement is re-judged through claimInvariants (T-CLAIM-02): one rule.
    expect(validateReport(sorryProven).join("\n")).toMatch(/theorems\[\d+\]: "PROVEN" but depends on sorryAx \(re-judged UNPROVEN\)/)
    const passWithSkip = clone()
    passWithSkip.steps[3] = { ...passWithSkip.steps[3]!, status: "skipped" }
    expect(validateReport(passWithSkip).join("\n")).toMatch(/verdict: must be pass exactly when every step passed/)
    const extra = clone()
    extra.surprise = 1
    expect(validateReport(extra).join("\n")).toMatch(/undeclared key/)
    const unregistered = clone()
    unregistered.theorems[0]!.assumptions.push("a:nowhere")
    expect(validateReport(unregistered).join("\n")).toMatch(/not in the register/)
    expect(validateReport({ ...clone(), format: "tsl-report/2" }).join("\n")).toMatch(/format/)
    // The names a failure is about: only of a step that failed, and of the kind that step has (T-P6-635).
    for (const only of [{ proofs: ["P.a"] }, { files: ["a"] }, {}, null]) {
      const named = clone()
      Object.assign(named.steps[3]!, { only })
      expect(validateReport(named).join("\n")).toContain("report.steps[3].only: not the names that the failures of this step can be about")
    }
    const unreplayed = clone()
    unreplayed.theorems.find((t) => t.name === "TsLeanProofs.Probe.f_ok")!.kernelChecked = false
    expect(validateReport(unreplayed).join("\n")).toMatch(/"PROVEN" but the kernel replay did not check it \(re-judged UNPROVEN\)/)
  })

  it("is a tsl-report/1 that names each module by its TSIR hash and prints every claim-level definition", () => {
    const report = assembleReport(ctx, steps) as Report & { format: string }
    expect(report.format).toBe("tsl-report/1")
    expect(report.project.modules).toEqual([{ path, tsirHash: moduleHash(mod) }])
    expect(report.project.claimLevels).toEqual(CLAIM_LEVEL_DEFINITIONS)
    // Sorted by path, whatever the order the modules arrive in.
    const other = { ...mod, path: "apps/a-probe.ts" } as unknown as TsirModule
    const two = assembleReport({ ...ctx, modules: [mod, other] }, steps) as Report
    expect(two.project.modules.map((m) => m.path)).toEqual(["apps/a-probe.ts", path])
    expect(two.project.modules[0]!.tsirHash).toBe(moduleHash(other))
  })

  it("judges every register entry ASSUMED, and nothing else", () => {
    const report = assembleReport(ctx, steps) as Report
    expect(report.assumptions.length).toBeGreaterThan(0)
    for (const a of report.assumptions) expect(a.level, a.id).toBe("ASSUMED")
    const unassumed = JSON.parse(JSON.stringify(report)) as Report
    unassumed.assumptions[0]!.level = "PROVEN"
    expect(validateReport(unassumed).join("\n")).toMatch(/assumptions\[0\]: level is not ASSUMED/)
  })

  it("refuses a theorem hand-edited to PROVEN over sorryAx or an unreplayed kernel, through claimInvariants", () => {
    const report = assembleReport(ctx, steps) as Report
    const edit = (f: (r: Report) => void): string => {
      const r = JSON.parse(JSON.stringify(report)) as Report
      f(r)
      return validateReport(r).join("\n")
    }
    expect(edit((r) => void (r.theorems.find((t) => t.name === "TsLeanProofs.Probe.g_sorry")!.status = "PROVEN"))).toMatch(/depends on sorryAx/)
    expect(edit((r) => void Object.assign(r.theorems.find((t) => t.name === "TsLeanProofs.Probe.f_ok")!, { kernelChecked: false }))).toMatch(/kernel replay did not check it/)
    // Edited the other way: a PROVEN theorem recorded UNPROVEN is a disagreement too.
    expect(edit((r) => void (r.theorems.find((t) => t.name === "TsLeanProofs.Probe.f_ok")!.status = "UNPROVEN"))).toMatch(/"UNPROVEN" but the evidence is PROVEN/)
  })

  it("refuses a hand-edited per-declaration status and summary through validateReport (T-CLAIM-06)", () => {
    const report = assembleReport(ctx, steps) as Report
    expect(validateReport(report)).toEqual([])
    const edit = (f: (r: Report) => void): string => {
      const r = JSON.parse(JSON.stringify(report)) as Report
      f(r)
      return validateReport(r).join("\n")
    }
    const fDecl = (r: Report) => r.declarations.find((x) => x.id === `v:${path}#f`)!
    const gDecl = (r: Report) => r.declarations.find((x) => x.id === `v:${path}#g`)!
    // The T-CLAIM-02 reviewer's tampering: one PROVEN row flipped, the headline count inflated.
    const tampered = edit((r) => {
      fDecl(r).theorems[0]!.status = "UNPROVEN"
      ;(r as unknown as { summary: Record<string, number> }).summary.proven = 99999
    })
    expect(tampered).toMatch(/declarations\[\d+\]\.theorems\[0\]: "UNPROVEN" but theorems\[\d+\] \(TsLeanProofs\.Probe\.f_ok\) is re-judged PROVEN/)
    expect(tampered).toMatch(/summary\.proven: recorded 99999, re-judged 1/)
    // The soundness direction: the sorryAx theorem's row claims PROVEN.
    expect(edit((r) => void (gDecl(r).theorems[0]!.status = "PROVEN"))).toMatch(/"PROVEN" but theorems\[\d+\] \(TsLeanProofs\.Probe\.g_sorry\) is re-judged UNPROVEN/)
    expect(edit((r) => void ((r as unknown as { summary: Record<string, number> }).summary.declarationsWithProvenTheorems = 2))).toMatch(/summary\.declarationsWithProvenTheorems: recorded 2, re-judged 1/)
    // A theorem moved to a declaration it is not about.
    expect(edit((r) => void gDecl(r).theorems.push({ name: "TsLeanProofs.Probe.f_ok", status: "PROVEN" }))).toMatch(/is not about declaration/)
  })

  it("tampered claimLevels and project.modules are refused", () => {
    const report = assembleReport(ctx, steps) as Report
    const edit = (f: (r: Report) => void): string => {
      const r = JSON.parse(JSON.stringify(report)) as Report
      f(r)
      return validateReport(r).join("\n")
    }
    expect(edit((r) => void (r.project.claimLevels.TESTED = "anything"))).toMatch(/claimLevels: not CLAIM_LEVEL_DEFINITIONS/)
    expect(edit((r) => void delete r.project.claimLevels.ASSUMED)).toMatch(/claimLevels/)
    expect(edit((r) => void (r.project.modules[0]!.tsirHash = "xyz"))).toMatch(/project\.modules\[0\]: tsirHash/)
    expect(edit((r) => void (r.project.modules = []))).toMatch(/project\.modules: empty/)
  })

  it("refuses a tsl-report/0 document with the regeneration message", () => {
    const old = { ...(JSON.parse(JSON.stringify(assembleReport(ctx, steps))) as Record<string, unknown>), format: "tsl-report/0" }
    expect(validateReport(old)).toContain('report.format: "tsl-report/0" is not tsl-report/1: regenerate the report with ts-lean verify')
  })

  it("a failed kernel replay leaves no theorem PROVEN", () => {
    const report = assembleReport({ ...ctx, intro: { ...ctx.intro, kernel: { ok: false, checked: 2, error: "rejected" } } }, steps) as Report
    expect(report.theorems.map((t) => [t.status, t.kernelChecked])).toEqual([["UNPROVEN", false], ["UNPROVEN", false]])
  })
})
