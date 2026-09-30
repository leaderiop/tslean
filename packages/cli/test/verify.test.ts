import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { SourceSpan, TsirModule } from "@ts-lean/tsir"
import { assembleReport, reportDigest, validateReport } from "../src/commands/verify.ts"
import type { ReportStep } from "../src/commands/verify.ts"

/* T-P2-10: `ts-lean translate` / `ts-lean verify` and tsl-report/0.
 *
 * The corpus golden `test/golden/corpus.report.digest.json` is the DIGEST of
 * the committed corpus's report (its sha256 and size, so a match means the
 * report is byte-identical, plus the verdict, steps, summary, theorem
 * statuses and register ids in reviewable form; the ~1.1 MB report itself
 * restates the corpus and the proofs and is not committed). It is
 * regenerated EXPLICITLY (never by this test) with
 *
 *   pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json
 *
 * whenever the corpus, its goldens or the proofs change. */

const REPO = resolve(import.meta.dirname, "../../..")
const CLI = join(REPO, "packages/cli/src/main.ts")
const GOLDEN = join(REPO, "packages/cli/test/golden/corpus.report.digest.json")
const ENV = (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>> } }).process.env

function runCli(args: readonly string[], cwd = REPO): { code: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(ENV.NODE_BINARY ?? "node", ["--experimental-strip-types", CLI, ...args], { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] })
    return { code: 0, stdout, stderr: "" }
  } catch (error) {
    const e = error as { status?: number; stdout?: string; stderr?: string }
    return { code: e.status ?? 1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" }
  }
}

const scratch: string[] = []
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  scratch.push(dir)
  return dir
}
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

type Report = {
  verdict: string
  steps: ReportStep[]
  theorems: { name: string; status: string; kernelChecked: boolean; axioms: string[]; about: string[]; assumptions: string[]; boundaries: string[]; hypotheses: { kind: string; register: string | null; externals: string[] }[] }[]
  declarations: { id: string; extraction: { status: string }; translation: { status: string }; build: string; assumptions: string[]; theorems: { name: string; status: string }[] }[]
  assumptions: { id: string; kind: string; decls: string[]; modules: string[] }[]
}

describe("ts-lean verify on the corpus (T-P2-10)", () => {
  it("exits 0, writes a schema-valid report whose digest is the golden, and is byte-deterministic", () => {
    const dir = tempDir("tsl-verify-")
    const a = runCli(["verify", "--gate", "--report", join(dir, "a.json"), "--digest", join(dir, "a.digest.json")])
    expect(a.code, `${a.stdout}${a.stderr}`).toBe(0)
    expect(a.stdout).toContain("verify: verdict pass")
    const text = readFileSync(join(dir, "a.json"), "utf8")
    const report = JSON.parse(text) as Report
    expect(validateReport(report)).toEqual([])
    // Two runs, byte-identical (no timestamp, no absolute path, sorted).
    const b = runCli(["verify", "--gate", "--report", join(dir, "b.json")])
    expect(b.code).toBe(0)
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
    for (const [constant, n] of [["ExtEvery", 1], ["ExtSlice", 1], ["SortSpec", 1], ["Specs", 1]] as const) {
      const using = report.theorems.filter((t) => t.hypotheses.some((h) => h.register?.endsWith(`.${constant}`) === true))
      expect(using.length, constant).toBeGreaterThanOrEqual(n)
      for (const t of using) expect(t.assumptions.some((a) => a.endsWith(`.${constant}`))).toBe(true)
    }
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

/** A throwaway Lake package requiring this repository, with a proof
 * library about the corpus: a scratch proof never touches the repository. */
function scratchProofs(body: string, imports: readonly string[] = ["TsLeanCorpus.Apps.NumberGuardErasure"]): string {
  const dir = tempDir("tsl-verify-proofs-")
  writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  writeFileSync(join(dir, "lakefile.toml"), `name = "scratch"\n\n[[require]]\nname = "effect-lean"\npath = ${JSON.stringify(REPO)}\n\n[[lean_lib]]\nname = "ScratchProofs"\nsrcDir = "."\n`)
  writeFileSync(join(dir, "ScratchProofs.lean"), [
    "import TsLean",
    ...imports.map((m) => `import ${m}`),
    "",
    "namespace ScratchProofs",
    `open TsLean${imports.includes("TsLeanCorpus.Apps.NumberGuardErasure") ? " TsLeanCorpus.Apps.NumberGuardErasure" : ""}`,
    "",
    body,
    "",
    "end ScratchProofs",
    "",
  ].join("\n"))
  return dir
}

describe("ts-lean verify on a broken proof (T-P2-10)", () => {
  it("a proof that does not check fails the build, exit 1, with the TS source line", () => {
    const lake = scratchProofs([
      "/-- Deliberately wrong: `clampDepth NaN` is `0`, and the proof is not one. -/",
      "theorem clampDepth_nan_is_one : clampDepth JsNum.nan = pure (JsNum.int 1) := by",
      "  rfl",
    ].join("\n"))
    const report = join(lake, "report.json")
    const r = runCli(["verify", "--gate", "--lake-root", lake, "--proofs", "ScratchProofs", "--report", report])
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(1)
    expect(r.stdout).toMatch(/verify: build: fail/)
    // The failure names the proof line AND the TS declaration's source line.
    expect(r.stdout).toMatch(/ScratchProofs\.lean:[89]:\d+: .*\[in clampDepth_nan_is_one\] — at fixtures\/apps\/number-guard-erasure\.ts:34:27 \(v:apps\/number-guard-erasure\.ts#clampDepth\)/)
    expect(r.stdout).toContain("verify: verdict fail")
    const doc = JSON.parse(readFileSync(report, "utf8")) as Report
    expect(validateReport(doc)).toEqual([])
    expect(doc.verdict).toBe("fail")
    // Nothing downstream of a failed build is claimed.
    expect(doc.steps.map((s) => s.status)).toEqual(["pass", "pass", "fail", "skipped", "skipped"])
    expect(doc.theorems).toEqual([])
    expect(doc.declarations.filter((d) => d.build === "built")).toEqual([])
  }, 900000)

  it("a `sorry` builds but is never PROVEN: audit and theorems fail, exit 1, with the TS source line", () => {
    const lake = scratchProofs([
      "theorem clampDepth_nan_claimed : clampDepth JsNum.nan = pure (JsNum.int 0) := by",
      "  sorry",
      "",
      "theorem int_add_comm_ok (a b : Int) : a + b = b + a := Int.add_comm a b",
      "",
      // Every other way to a kernel-accepted "proof" that is not one.
      "axiom bogus : (1 : Nat) = 2",
      "theorem by_axiom : (1 : Nat) = 2 := bogus",
      "theorem by_native : (10 : Nat) < 11 := by native_decide",
      "theorem by_decide_native : (10 : Nat) < 11 := by decide +native",
      "def implTrue (_ : Nat) : Bool := true",
      "@[implemented_by implTrue] def specFalse (_ : Nat) : Bool := false",
      "theorem by_implemented_by : specFalse 0 = true := by native_decide",
      "instance (priority := high) fakeDec : Decidable ((1 : Nat) = 2) := .isTrue (by sorry)",
      "theorem by_decidable_hack : (1 : Nat) = 2 := by decide",
      "theorem uses_bad : (1 : Nat) = 2 ∧ True := ⟨by_axiom, trivial⟩",
    ].join("\n"))
    const report = join(lake, "report.json")
    const r = runCli(["verify", "--gate", "--lake-root", lake, "--proofs", "ScratchProofs", "--report", report])
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(1)
    expect(r.stdout).toMatch(/verify: build: pass/)
    expect(r.stdout).toMatch(/verify: audit: fail/)
    expect(r.stdout).toMatch(/verify: theorems: fail/)
    expect(r.stdout).toMatch(/ScratchProofs\.lean:8:\d+: forbidden Lean token "sorry" \[in clampDepth_nan_claimed\] — at fixtures\/apps\/number-guard-erasure\.ts:34:27/)
    const doc = JSON.parse(readFileSync(report, "utf8")) as Report
    expect(validateReport(doc)).toEqual([])
    const claimed = doc.theorems.find((t) => t.name === "ScratchProofs.clampDepth_nan_claimed")!
    expect(claimed.status).toBe("UNPROVEN")
    expect(claimed.axioms).toContain("sorryAx")
    expect(claimed.about).toEqual(["v:apps/number-guard-erasure.ts#clampDepth"])
    expect(doc.theorems.find((t) => t.name === "ScratchProofs.int_add_comm_ok")).toMatchObject({ status: "PROVEN", about: [] })
    expect(doc.declarations.find((d) => d.id === "v:apps/number-guard-erasure.ts#clampDepth")!.theorems).toEqual([{ name: "ScratchProofs.clampDepth_nan_claimed", status: "UNPROVEN" }])
    for (const name of ["by_axiom", "by_native", "by_decide_native", "by_implemented_by", "by_decidable_hack", "uses_bad"]) {
      expect(doc.theorems.find((t) => t.name === `ScratchProofs.${name}`)?.status, name).toBe("UNPROVEN")
    }
  }, 900000)

  it("a declaration the kernel never checked (debug.skipKernelTC) is caught by the kernel replay: nothing PROVEN, exit 1", () => {
    const lake = scratchProofs([
      "open Lean Elab Command in",
      "set_option debug.skipKernelTC true in",
      "run_cmd liftCoreM do",
      "  addDecl (.thmDecl { name := `ScratchProofs.false_claim, levelParams := [], type := mkConst ``False, value := mkConst ``True.intro })",
      "",
      "theorem clampDepth_nan_42 : clampDepth JsNum.nan = pure (JsNum.int 42) := false_claim.elim",
    ].join("\n"), ["TsLeanCorpus.Apps.NumberGuardErasure", "Lean"])
    const report = join(lake, "report.json")
    const r = runCli(["verify", "--gate", "--lake-root", lake, "--proofs", "ScratchProofs", "--report", report])
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(1)
    // The build accepts it. The audit (check-lean-axioms, T-P2-45) replays
    // every declaration through the kernel and names the one it rejects, and
    // the theorems' own replay still claims nothing.
    expect(r.stdout).toMatch(/verify: build: pass/)
    expect(r.stdout).toMatch(/verify: audit: fail/)
    expect(r.stdout).toMatch(/kernel replay rejected ScratchProofs\.false_claim \(module ScratchProofs\): while replaying declaration 'ScratchProofs\.false_claim'/)
    expect(r.stdout).toMatch(/ScratchProofs\.lean:\d+:\d+: forbidden Lean option "debug\.skipKernelTC"/)
    expect(r.stdout).toMatch(/verify: theorems: fail .*kernel replay FAILED/)
    expect(r.stdout).toMatch(/kernel replay failed, so no theorem is PROVEN: while replaying declaration 'ScratchProofs\.false_claim'/)
    const doc = JSON.parse(readFileSync(report, "utf8")) as Report
    expect(validateReport(doc)).toEqual([])
    expect(doc.theorems.find((t) => t.name === "ScratchProofs.clampDepth_nan_42")).toMatchObject({ status: "UNPROVEN", kernelChecked: false, axioms: [] })
  }, 900000)

  it("a hypothesis constraining an opaque is external whatever its name or form; attribution follows the proof library's own declarations", () => {
    const every = "TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_every_6b4deab0"
    const lake = scratchProofs([
      `abbrev EV := ${every} (ε := TslValue)`,
      "def Harmless : Prop := ∀ (xs : List JsString) p, EV xs p = pure true",
      "theorem via_def (h : Harmless) : True := trivial",
      "private def Hidden : Prop := ∀ (xs : List JsString) p, EV xs p = pure true",
      "theorem via_private_def (h : Hidden) : True := trivial",
      "theorem via_corpus_function (h : ∀ a b, TsLeanCorpus.Apps.FieldPathShape.samePath a b = pure true) : True := trivial",
      "opaque jsOracle : Nat → Nat",
      "theorem via_local_opaque (h : ∀ n, jsOracle n = n) : True := trivial",
      "structure Bundle : Prop where",
      "  ev : ∀ (xs : List JsString) p, EV xs p = pure true",
      "theorem via_structure (h : Bundle) : True := trivial",
      "class JsEvery : Prop where",
      "  ev : ∀ (xs : List JsString) p, EV xs p = pure true",
      "theorem via_class [JsEvery] : True := trivial",
      // An input precondition through the same function stays a premise.
      "theorem input_premise (a b) (h : TsLeanCorpus.Apps.FieldPathShape.samePath a b = pure true) : True := trivial",
      "private def pwrap (p : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) : JsResult TslValue TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy :=",
      "  TsLeanCorpus.Apps.SimplifyPolicy.simplify p",
      "theorem about_private_wrapper (p) : pwrap p = pwrap p := rfl",
      "structure SimpOk (p q : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) : Prop where",
      "  eq : TsLeanCorpus.Apps.SimplifyPolicy.simplify (ε := TslValue) p = pure q",
      "theorem about_structure (p q) : SimpOk p q → SimpOk p q := id",
      "inductive SimpInd : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → Prop",
      "  | mk (p q) : TsLeanCorpus.Apps.SimplifyPolicy.simplify (ε := TslValue) p = pure q → SimpInd p",
      "theorem about_inductive (p) : SimpInd p → SimpInd p := id",
    ].join("\n"), ["TsLeanCorpus.Apps.FieldPathShape", "TsLeanCorpus.Apps.SimplifyPolicy"])
    const report = join(lake, "report.json")
    const r = runCli(["verify", "--gate", "--lake-root", lake, "--proofs", "ScratchProofs", "--report", report])
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0)
    const doc = JSON.parse(readFileSync(report, "utf8")) as Report
    expect(validateReport(doc)).toEqual([])
    const thm = (name: string) => doc.theorems.find((t) => t.name === `ScratchProofs.${name}`)!
    for (const name of ["via_def", "via_private_def", "via_corpus_function", "via_structure", "via_class"]) {
      const t = thm(name)
      expect(t.hypotheses.map((h) => [h.kind, h.externals]), name).toEqual([["external", [every]]])
      expect(t.assumptions.filter((a) => a.startsWith("h:")), name).toHaveLength(1)
    }
    expect(thm("via_local_opaque").hypotheses.map((h) => [h.kind, h.externals])).toEqual([["external", ["ScratchProofs.jsOracle"]]])
    expect(thm("input_premise").hypotheses.map((h) => h.kind)).toEqual(["premise"])
    for (const name of ["about_private_wrapper", "about_structure", "about_inductive"]) {
      const t = thm(name)
      expect(t.about, name).toContain("v:apps/simplify-policy.ts#simplify")
      expect(t.assumptions, name).toContain("a:realm.6.simplify.1")
      expect(t.boundaries, name).toEqual(["model-fault"])
    }
  }, 900000)
})

describe("ts-lean verify on another project (T-P2-10)", () => {
  it("extracts it and reports every other step skipped: never a pass", () => {
    const dir = tempDir("tsl-verify-project-")
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] }))
    writeFileSync(join(dir, "index.ts"), "export function double(n: number): number { return n * 2 }\n")
    const r = runCli(["verify", "--project", join(dir, "tsconfig.json")])
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(1)
    expect(r.stdout).toMatch(/verify: extract: pass/)
    for (const s of ["translate", "build", "audit", "theorems"]) expect(r.stdout).toContain(`verify: ${s}: skipped`)
    expect(r.stdout).toContain("verdict fail")
  }, 300000)

  it("rejects usage errors with exit 2", () => {
    expect(runCli(["verify", "--bogus"]).code).toBe(2)
    expect(runCli(["verify", "--proofs", "not a lib"]).code).toBe(2)
  })
})

describe("ts-lean translate (T-P2-10)", () => {
  it("--check on the committed corpus exits 0; writing reproduces the same bytes", () => {
    const check = runCli(["translate", "--check"])
    expect(check.code, `${check.stdout}${check.stderr}`).toBe(0)
    expect(check.stdout).toMatch(/translate: 47 modules, \d+ declarations translated, 0 refused by the translator/)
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

describe("tsl-report/0 assembly and validation (T-P2-10)", () => {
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
      { id: "a:realm.1", k: "realm", span: span(path, 0, 0), note: "builtins unmodified" },
      { id: "a:exact.f.x", k: "cast", span: span(path, 5, 6), note: "//@ exact x" },
      { id: "a:realm.6.g.1", k: "realm", span: span(path, 70, 75), note: "spread reads own enumerable data properties" },
      { id: "a:trust-1", k: "any", span: span(path, 80, 85), note: "value is typed any" },
    ],
  } as unknown as TsirModule
  const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((s) => ({ step: s, status: "pass", detail: "", failures: [] }))
  const ctx = {
    root: REPO, lakeRoot: REPO, proofs: "TsLeanProofs",
    manifest: {
      goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: [path],
      refused: [{ decl: `v:${path}#h`, codes: ["TSL-E400"], span: span(path, 130, 140) }], typeSpans: [], errorDiagnostics: [],
      realmReliances: [{ decl: `v:${path}#g`, assumption: "a:realm.6", id: "a:realm.6.g.1", span: span(path, 70, 75) }],
    },
    modules: [mod],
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
        { lean: "TsLeanCorpus.Apps.Probe.f", present: true, deps: ["TsLeanCorpus.Apps.Probe.g"], fault: false, opaques: [] },
        { lean: "TsLeanCorpus.Apps.Probe.g", present: true, deps: [], fault: true, opaques: [] },
      ],
      hypotheses: [],
      theorems: [
        { name: "TsLeanProofs.Probe.f_ok", module: "TsLeanProofs.Probe", line: 4, axioms: ["propext"], about: ["TsLeanCorpus.Apps.Probe.f"], statement: "f = pure true", hypotheses: [{ binder: "h", kind: "premise" as const, constant: null, externals: [], type: "0 < 1" }] },
        { name: "TsLeanProofs.Probe.g_sorry", module: "TsLeanProofs.Probe", line: 9, axioms: ["sorryAx"], about: ["TsLeanCorpus.Apps.Probe.g"], statement: "g = pure true", hypotheses: [] },
      ],
    },
  }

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

  it("the validator rejects an overstated or malformed report", () => {
    const good = assembleReport(ctx, steps) as Record<string, unknown> & Report
    expect(validateReport(good)).toEqual([])
    const clone = () => JSON.parse(JSON.stringify(good)) as Record<string, unknown> & Report
    const sorryProven = clone()
    sorryProven.theorems.find((t) => t.name === "TsLeanProofs.Probe.g_sorry")!.status = "PROVEN"
    expect(validateReport(sorryProven).join("\n")).toMatch(/PROVEN with a disallowed axiom/)
    const passWithSkip = clone()
    passWithSkip.steps[3] = { ...passWithSkip.steps[3]!, status: "skipped" }
    expect(validateReport(passWithSkip).join("\n")).toMatch(/verdict: must be pass exactly when every step passed/)
    const extra = clone()
    extra.surprise = 1
    expect(validateReport(extra).join("\n")).toMatch(/undeclared key/)
    const unregistered = clone()
    unregistered.theorems[0]!.assumptions.push("a:nowhere")
    expect(validateReport(unregistered).join("\n")).toMatch(/not in the register/)
    expect(validateReport({ ...clone(), format: "tsl-report/1" }).join("\n")).toMatch(/format/)
    const unreplayed = clone()
    unreplayed.theorems.find((t) => t.name === "TsLeanProofs.Probe.f_ok")!.kernelChecked = false
    expect(validateReport(unreplayed).join("\n")).toMatch(/PROVEN without the kernel replay/)
  })

  it("a failed kernel replay leaves no theorem PROVEN", () => {
    const report = assembleReport({ ...ctx, intro: { ...ctx.intro, kernel: { ok: false, checked: 2, error: "rejected" } } }, steps) as Report
    expect(report.theorems.map((t) => [t.status, t.kernelChecked])).toEqual([["UNPROVEN", false], ["UNPROVEN", false]])
  })
})
