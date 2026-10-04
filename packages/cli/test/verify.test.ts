import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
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

/** Does `path` exist (a file or a directory)? */
function exists(path: string): boolean {
  try {
    readdirSync(join(path, ".."), { withFileTypes: true })
  } catch {
    return false
  }
  return readdirSync(join(path, "..")).includes(path.split("/").pop()!)
}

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
    for (const [constant, n] of [["Specs", 1]] as const) {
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
    // T-P2-30 interpreted `every`/`slice`: the probe uses an external the corpus still calls.
    const every = "TsLeanCorpus.External.ext_es_NumberConstructor_isNaN_0da01d74"
    const lake = scratchProofs([
      `abbrev EV := ${every} (ε := TslValue)`,
      "def Harmless : Prop := ∀ (n : JsNum), EV n = pure true",
      "theorem via_def (h : Harmless) : True := trivial",
      "private def Hidden : Prop := ∀ (n : JsNum), EV n = pure true",
      "theorem via_private_def (h : Hidden) : True := trivial",
      "theorem via_corpus_function (h : ∀ a, TsLeanCorpus.Apps.NumberGuardErasure.clampDepth a = pure a) : True := trivial",
      "opaque jsOracle : Nat → Nat",
      "theorem via_local_opaque (h : ∀ n, jsOracle n = n) : True := trivial",
      "structure Bundle : Prop where",
      "  ev : ∀ (n : JsNum), EV n = pure true",
      "theorem via_structure (h : Bundle) : True := trivial",
      "class JsEvery : Prop where",
      "  ev : ∀ (n : JsNum), EV n = pure true",
      "theorem via_class [JsEvery] : True := trivial",
      // An input precondition through the same function stays a premise.
      "theorem input_premise (a) (h : TsLeanCorpus.Apps.NumberGuardErasure.clampDepth a = pure a) : True := trivial",
      "private def pwrap (p : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) : JsResult TslValue TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy :=",
      "  TsLeanCorpus.Apps.SimplifyPolicy.simplify p",
      "theorem about_private_wrapper (p) : pwrap p = pwrap p := rfl",
      "structure SimpOk (p q : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) : Prop where",
      "  eq : TsLeanCorpus.Apps.SimplifyPolicy.simplify (ε := TslValue) p = pure q",
      "theorem about_structure (p q) : SimpOk p q → SimpOk p q := id",
      "inductive SimpInd : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → Prop",
      "  | mk (p q) : TsLeanCorpus.Apps.SimplifyPolicy.simplify (ε := TslValue) p = pure q → SimpInd p",
      "theorem about_inductive (p) : SimpInd p → SimpInd p := id",
    ].join("\n"), ["TsLeanCorpus.Apps.NumberGuardErasure", "TsLeanCorpus.Apps.SimplifyPolicy"])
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

const PROJECT_TSCONFIG = JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] })

/** A throwaway TypeScript project (outside the repository). */
function tsProject(files: Readonly<Record<string, string>>): string {
  const dir = tempDir("tsl-verify-project-")
  writeFileSync(join(dir, "tsconfig.json"), PROJECT_TSCONFIG)
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

const DOUBLE = "export function double(n: number): number {\n  return n * 2\n}\n"

describe("ts-lean verify --project: any project, in a generated Lake workspace (T-P2-43)", () => {
  it("a well-typed project: every step passes (exit 0), nothing claimed without a proof library; byte-deterministic", () => {
    const project = tsProject({ "index.ts": DOUBLE, "lib/is-pos.ts": "export function isPos(n: number): boolean {\n  return n > 0\n}\n" })
    const out = tempDir("tsl-verify-out-")
    const run = (report: string) => runCli(["verify", "--gate", "--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", join(out, report)])
    const r = run("a.json")
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0)
    for (const s of ["extract", "translate", "build", "audit", "theorems"]) expect(r.stdout).toMatch(new RegExp(`verify: ${s}: pass`))
    expect(r.stdout).toContain("lake build TsLeanProject: ok")
    expect(r.stdout).toContain("check-lean-axioms TsLeanProject: clean")
    const text = readFileSync(join(out, "a.json"), "utf8")
    const report = JSON.parse(text) as Report & { project: Record<string, unknown> }
    expect(validateReport(report)).toEqual([])
    expect(report.verdict).toBe("pass")
    expect(report.project).toMatchObject({ tsconfig: "tsconfig.json", sourceRoot: ".", scope: ".", proofLibrary: null })
    expect(report.theorems).toEqual([])
    expect(report.declarations.map((d) => [d.id, d.extraction.status, d.translation.status, d.build])).toEqual([
      ["v:index.ts#double", "extracted", "translated", "built"],
      ["v:lib/is-pos.ts#isPos", "extracted", "translated", "built"],
    ])
    expect((report.declarations[0] as unknown as { translation: { lean: string } }).translation.lean).toBe("TsLeanProject.Index.double")
    expect(text).not.toContain(project)
    expect(text).not.toContain(out)
    expect(text).not.toContain(REPO)
    // The workspace is `translate --out` of `extract --out`: the TSIR with its
    // manifest, the generated tree under its own root, a lakefile requiring
    // this repository for TsLean.
    expect(JSON.parse(readFileSync(join(out, "ws/tsir/manifest.json"), "utf8"))).toMatchObject({ goldenVersion: "tsir-goldens/1", modules: ["index.ts", "lib/is-pos.ts"], scope: "." })
    expect(readFileSync(join(out, "ws/TsLeanProject.lean"), "utf8")).toContain("import TsLeanProject.Lib.IsPos")
    expect(readFileSync(join(out, "ws/lakefile.toml"), "utf8")).toContain(`path = ${JSON.stringify(REPO)}`)
    // A second run in the same workspace: byte-identical report.
    expect(run("b.json").code).toBe(0)
    expect(readFileSync(join(out, "b.json"), "utf8")).toBe(text)
  }, 900000)

  it("an ill-typed project is refused: exit 2, the TSL-E001 diagnostic at its TypeScript location, nothing translated", () => {
    const project = tsProject({ "index.ts": `${DOUBLE}export const broken: number = "not a number"\n` })
    const out = tempDir("tsl-verify-out-")
    const r = runCli(["verify", "--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", join(out, "r.json")])
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(2)
    expect(r.stdout).toMatch(/verify: extract: fail — project refused: 1 error diagnostic/)
    expect(r.stdout).toMatch(/index\.ts:4:14: TSL-E001 Ill-typed file: TS2322: Type 'string' is not assignable to type 'number'\./)
    for (const s of ["translate", "build", "audit", "theorems"]) expect(r.stdout).toContain(`verify: ${s}: skipped`)
    const report = JSON.parse(readFileSync(join(out, "r.json"), "utf8")) as Report
    expect(validateReport(report)).toEqual([])
    expect(report.verdict).toBe("fail")
    expect(report.steps[0]!.failures.map((f) => f.message)).toEqual([expect.stringMatching(/^index\.ts:4:14: TSL-E001 /)])
    expect(exists(join(out, "ws/tsir"))).toBe(false)
  }, 300000)

  it("with a proof library: a kernel-checked theorem is PROVEN about the TS declaration; a proof that does not check fails at the TS source line", () => {
    const project = tsProject({ "index.ts": DOUBLE })
    const proofs = join(project, "proofs")
    mkdirSync(proofs)
    const write = (body: string) => writeFileSync(join(proofs, "ProjProofs.lean"), ["import TsLeanProject.Index", "", "namespace ProjProofs", "open TsLean TsLeanProject.Index", "", body, "", "end ProjProofs", ""].join("\n"))
    const out = tempDir("tsl-verify-out-")
    const run = () => runCli(["verify", "--gate", "--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", join(out, "r.json"), "--proofs", "ProjProofs", "--proof-dir", proofs])
    // A proof-library constant named under a generated declaration
    // (`TsLeanProject.Index.double.fake`) is not that declaration: a theorem
    // about it is about no TS declaration (review).
    write([
      "theorem double_two : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) := by rfl",
      "def _root_.TsLeanProject.Index.double.fake : Nat := 3",
      "theorem fake_is_three : TsLeanProject.Index.double.fake = 3 := rfl",
    ].join("\n"))
    const ok = run()
    expect(ok.code, `${ok.stdout}${ok.stderr}`).toBe(0)
    expect(ok.stdout).toMatch(/verify: theorems: pass — 2 theorems in ProjProofs, 2 PROVEN, 0 UNPROVEN; kernel replay of \d+ declarations ok/)
    const report = JSON.parse(readFileSync(join(out, "r.json"), "utf8")) as Report
    expect(validateReport(report)).toEqual([])
    expect(report.theorems.map((t) => [t.name, t.status, t.kernelChecked, t.about])).toEqual([["ProjProofs.double_two", "PROVEN", true, ["v:index.ts#double"]], ["ProjProofs.fake_is_three", "PROVEN", true, []]])
    expect(report.declarations.find((d) => d.id === "v:index.ts#double")!.theorems).toEqual([{ name: "ProjProofs.double_two", status: "PROVEN" }])

    write("theorem double_two_wrong : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 5) := by rfl")
    const bad = run()
    expect(bad.code, `${bad.stdout}${bad.stderr}`).toBe(1)
    expect(bad.stdout).toMatch(/ProjProofs\.lean:6:\d+: .*\[in double_two_wrong\] — at index\.ts:1:1 \(v:index\.ts#double\)/)
    const failed = JSON.parse(readFileSync(join(out, "r.json"), "utf8")) as Report
    expect(failed.steps.map((s) => s.status)).toEqual(["pass", "pass", "fail", "skipped", "skipped"])
    expect(failed.theorems).toEqual([])
  }, 900000)

  it("rejects usage errors with exit 2", () => {
    const project = join(tempDir("tsl-verify-usage-"), "tsconfig.json")
    writeFileSync(project, PROJECT_TSCONFIG)
    expect(runCli(["verify", "--bogus"]).code).toBe(2)
    expect(runCli(["verify", "--proofs", "not a lib"]).code).toBe(2)
    // The root namespace: a Lean identifier, not the corpus's (the workspace
    // requires this repository), not the TsLean library.
    expect(runCli(["verify", "--project", project, "--namespace", "TsLeanCorpus"]).stderr).toMatch(/--namespace TsLeanCorpus is a library of/)
    expect(runCli(["verify", "--project", project, "--namespace", "TsLean"]).code).toBe(2)
    expect(runCli(["verify", "--project", project, "--namespace", "lower"]).code).toBe(2)
    expect(runCli(["verify", "--project", project, "--proofs", "TsLeanProofs", "--proof-dir", "."]).stderr).toMatch(/--proofs TsLeanProofs is a library of/)
    expect(runCli(["verify", "--project", project, "--proofs", "P"]).stderr).toMatch(/needs both --proofs <LeanLib> and --proof-dir/)
    expect(runCli(["verify", "--project", project, "--lake-root", "."]).code).toBe(2)
    expect(runCli(["verify", "--workspace", "x"]).stderr).toMatch(/--workspace applies to --project only/)
    // Names compared without case (one file on a case-insensitive file system).
    expect(runCli(["verify", "--project", project, "--namespace", "TsLeanproofs"]).stderr).toMatch(/--namespace TsLeanproofs is a library of/)
    expect(runCli(["verify", "--project", project, "--proofs", "TsleanProject", "--proof-dir", "."]).stderr).toMatch(/--proofs TsleanProject is the root namespace/)
    // The workspace is new or one verify generated: another lakefile or
    // toolchain there is never overwritten, a lakefile.lean never run.
    const ws = tempDir("tsl-verify-ws-")
    const inWs = (name: string, text: string) => {
      writeFileSync(join(ws, name), text)
      const r = runCli(["verify", "--project", project, "--workspace", ws, "--report", join(ws, "..", `${ws.split("/").pop()}.json`)])
      rmSync(join(ws, name))
      return r
    }
    expect(inWs("lakefile.lean", "import Lake\n").stderr).toMatch(/has a lakefile\.lean, which Lake would run/)
    expect(inWs("lakefile.toml", "name = \"mine\"\n").stderr).toMatch(/its lakefile\.toml would be overwritten/)
    expect(inWs("lean-toolchain", "leanprover/lean4:v4.0.0\n").stderr).toMatch(/its lean-toolchain would be overwritten/)
    expect(readdirSync(ws)).toEqual([])
  }, 120000)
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
    expect(r.stdout).toMatch(/^oracle\.ts:1:1: TSL-E510 module oracle\.ts maps to the Lean module <Root>\.Oracle, which the generated layout reserves/m)
    expect(exists(join(out, "P.lean"))).toBe(false)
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
