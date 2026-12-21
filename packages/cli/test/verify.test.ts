import { createHash } from "node:crypto"
import { execFileSync, spawn as nodeSpawn } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import type { SourceSpan, TsirModule } from "@ts-lean/tsir"
import { moduleHash } from "@ts-lean/tsir"
import { CLAIM_LEVEL_DEFINITIONS } from "../src/claims.ts"
import { assembleReport, fixtureDeviations, reportDigest, runVerify, validateReport } from "../src/commands/verify.ts"
import type { ReportStep } from "../src/commands/verify.ts"
import { checkToolchainVersion, processToolchain, resolveLake, toolchainVersion } from "../src/lean/index.ts"
import { combineTslC3, outcomeDeclarations, reportDeclarations, tslC3, tslC3Line } from "../src/tsl-c3.ts"
import type { LeanProgram, LeanRun, LeanToolchain } from "../src/lean/index.ts"

/* T-P2-10: `ts-lean translate` / `ts-lean verify` and tsl-report/1.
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

/** `ts-lean verify` in this process (T-TRK-03), with the given Lean toolchain; the console lines it printed are returned. */
async function verifyInProcess(argv: readonly string[], toolchain: LeanToolchain): Promise<{ code: number; stdout: string }> {
  const lines: string[] = []
  const keep = (...parts: unknown[]): void => {
    lines.push(parts.map(String).join(" "))
  }
  const spies = [vi.spyOn(console, "log").mockImplementation(keep), vi.spyOn(console, "error").mockImplementation(keep)]
  try {
    const code = await runVerify(argv, { toolchain: () => toolchain })
    return { code, stdout: lines.join("\n") }
  } finally {
    for (const spy of spies) spy.mockRestore()
  }
}

/** The real toolchain, wrapped so its `elaborate` answers (the kernel audit and the theorem introspection: the
 * ~18 s of a corpus gate that check-steps 49/72/74-78 pay again) are kept; `replay` is the same toolchain whose
 * `elaborate` answers from what was kept, in order per program, and fails when a program was never elaborated or
 * a kept answer is left over. `build` and `version` stay real in both. */
function keptElaborations(real: LeanToolchain): { readonly recording: LeanToolchain; readonly replay: LeanToolchain; readonly unreplayed: () => string[] } {
  const kept = new Map<string, LeanRun[]>()
  const keyOf = (workspace: string, p: LeanProgram): string => JSON.stringify([workspace, p.name, p.file, p.text])
  return {
    recording: {
      ...real,
      elaborate(workspace, program) {
        const run = real.elaborate(workspace, program)
        const key = keyOf(workspace, program)
        kept.set(key, [...(kept.get(key) ?? []), run])
        return run
      },
    },
    replay: {
      ...real,
      elaborate(workspace, program) {
        const run = kept.get(keyOf(workspace, program))?.shift()
        if (run === undefined) throw new Error(`replay: ${program.name} (${program.file}) was not elaborated by the first run`)
        return run
      },
    },
    unreplayed: () => [...kept].filter(([, runs]) => runs.length > 0).map(([key]) => (JSON.parse(key) as string[])[1]!),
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
  assumptions: { id: string; kind: string; level: string; decls: string[]; modules: string[] }[]
  project: { modules: { path: string; tsirHash: string }[]; claimLevels: Record<string, string> }
}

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
    // any more (NumberGuardErasure's `Specs` is deleted). T-P2-31: `Map.prototype.get` is still an opaque external, and
    // the groupByHead theorems that run a `get` take `MapGetSpec` (it is the model's `JsMap.get`); exactly those carry an
    // external hypothesis, registered as `h:TsLeanProofs.GroupByHead.MapGetSpec`. T-P2-28: `ReadonlyMap.prototype.get`
    // (`deeper.get(key)` in field-path-project's `projectRec`) is opaque too; the `projectRec`/`project` theorems that
    // read an entry take `ReadonlyMapGetSpec`, and those that also group the tails take `MapGetSpec`.
    const mapGet = "h:TsLeanProofs.GroupByHead.MapGetSpec"
    const readonlyMapGet = "h:TsLeanProofs.FieldPathProject.ReadonlyMapGetSpec"
    const external = report.theorems.filter((t) => t.hypotheses.some((h) => h.kind === "external"))
    expect(external.map((t) => t.name).sort()).toEqual([
      "TsLeanProofs.FieldPathProject.groupByHead_mem",
      "TsLeanProofs.FieldPathProject.groupByHead_witness",
      "TsLeanProofs.FieldPathProject.projectRec_nil",
      "TsLeanProofs.FieldPathProject.projectRec_one_segment",
      "TsLeanProofs.FieldPathProject.project_drops_unrequested",
      "TsLeanProofs.FieldPathProject.project_empty_specs",
      "TsLeanProofs.FieldPathProject.project_grant_before_object",
      "TsLeanProofs.FieldPathProject.project_nil",
      "TsLeanProofs.FieldPathProject.project_non_object_dropped",
      "TsLeanProofs.FieldPathProject.project_recurse",
      "TsLeanProofs.FieldPathProject.project_star",
      "TsLeanProofs.GroupByHead.groupByHead_eq",
      "TsLeanProofs.GroupByHead.groupByHead_mem",
      "TsLeanProofs.GroupByHead.groupByHead_witness",
      "TsLeanProofs.GroupByHead.groupByHead_witness_empty_rest",
    ])
    const readonlyOnly = new Set([
      "TsLeanProofs.FieldPathProject.projectRec_nil",
      "TsLeanProofs.FieldPathProject.project_nil",
      "TsLeanProofs.FieldPathProject.project_empty_specs",
    ])
    for (const t of external) {
      const ids = t.assumptions.filter((a) => a.startsWith("h:")).sort()
      const expected = readonlyOnly.has(t.name)
        ? [readonlyMapGet]
        : t.name.startsWith("TsLeanProofs.FieldPathProject.project")
          ? [readonlyMapGet, mapGet]
          : [mapGet]
      expect(ids, t.name).toEqual(expected)
    }
    expect(report.assumptions.map((a) => a.id)).toContain(mapGet)
    expect(report.assumptions.map((a) => a.id)).toContain(readonlyMapGet)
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

describe("ts-lean verify --project: any project, in a generated Lake workspace (T-P2-43)", () => {
  it("a well-typed project: every step passes (exit 0), nothing claimed without a proof library; byte-deterministic (Lean's audit and introspection answers replayed on the rerun)", async () => {
    const project = tsProject({ "index.ts": DOUBLE, "lib/is-pos.ts": "export function isPos(n: number): boolean {\n  return n > 0\n}\n" })
    const out = tempDir("tsl-verify-out-")
    // T-TRK-03: in this process, so the second run replays the first one's kernel audit and introspection (see keptElaborations).
    const real = processToolchain(resolveLake())
    checkToolchainVersion(real, REPO)
    const lean = keptElaborations(real)
    const run = (report: string, toolchain: LeanToolchain) => verifyInProcess(["--gate", "--root", REPO, "--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", join(out, report)], toolchain)
    const r = await run("a.json", lean.recording)
    expect(r.code, r.stdout).toBe(0)
    for (const s of ["extract", "translate", "build", "audit", "theorems"]) expect(r.stdout).toMatch(new RegExp(`verify: ${s}: pass`))
    expect(r.stdout).toContain("lake build TsLeanProject: ok")
    expect(r.stdout).toContain("check-lean-axioms TsLeanProject: clean")
    // T-P6-33 (H-15): verify prints TSL-C3 counted the census's way, end to end.
    expect(r.stdout).toContain("verify: TSL-C3 (H-15): 2/2 declarations end to end (100.00 %)")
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
    expect((await run("b.json", lean.replay)).code).toBe(0)
    expect(lean.unreplayed()).toEqual([])
    expect(readFileSync(join(out, "b.json"), "utf8")).toBe(text)
  }, 900000)

  it("prints TSL-C3 (H-15) from its own manifest: a front-end refusal and a type-only alias are in the denominator, a synthesized type is not (T-P6-33)", async () => {
    // The generality census holds this printed line to its own count (its endToEndOf); here the
    // expected line depends on manifest.refused (`re`) and manifest.typeSpans (`Pair`), never on the value rows alone.
    // `re` is a lookbehind literal: refused by the front end (TSL-E247, T-P6-07), a construct the regex model does not carry.
    const project = tsProject({ "index.ts": `${DOUBLE}export type Pair = { readonly a: number; readonly b: number }\nexport function sum(p: Pair): number {\n  return p.a + p.b\n}\nexport const re = /(?<=a)b/\n` })
    const out = tempDir("tsl-verify-out-")
    const real = processToolchain(resolveLake())
    checkToolchainVersion(real, REPO)
    const r = await verifyInProcess(["--gate", "--root", REPO, "--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", join(out, "a.json")], real)
    const line = r.stdout.split("\n").find((l) => l.startsWith("verify: TSL-C3"))
    expect(line, r.stdout).toBe("verify: TSL-C3 (H-15): 2/4 declarations end to end (50.00 %): extracted, translated and Lean-typechecked, re-exports out of the denominator; values 2/3 (2 extracted, 2 translated; 1 refused by the front end, 0 by the translator); type-only 0/1 end to end (0 translated), 0 type declarations refused")
    // The translator's structure for `Pair` is a translated `t:` row of its own name, with no type span: not counted.
    const report = JSON.parse(readFileSync(join(out, "a.json"), "utf8")) as Report
    const typeRows = report.declarations.filter((d) => d.id.startsWith("t:") && d.translation.status === "translated")
    expect(typeRows.length, JSON.stringify(report.declarations.map((d) => d.id))).toBe(1)
    expect(typeRows.map((d) => d.id)).not.toContain("t:index.ts#Pair")
    const manifest = JSON.parse(readFileSync(join(out, "ws/tsir/manifest.json"), "utf8")) as { refused: { decl: string }[]; typeSpans: { decl: string }[] }
    expect(manifest.refused.map((d) => d.decl)).toEqual(["v:index.ts#re"])
    expect(manifest.typeSpans.map((d) => d.decl)).toEqual(["t:index.ts#Pair"])
  }, 900000)

  it("prints the located realm reliances next to TSL-C3: declarations once per realm and once in the total, same-named declarations of two modules apart (T-P6-59)", async () => {
    // `twice` has two realm.7 reliances; `mixed` one realm.7 and one realm.8; `hour` (a fresh `Date`) one realm.8 only; `a.ts` and `b.ts` both declare `at`, so both
    // locate the id `a:realm.7.at.1`: the count reads the manifest's records by declaration, never by id.
    const at = "export function at(d: Date): number {\n  return d.getTime()\n}\n"
    const project = tsProject({
      "a.ts": at,
      "b.ts": at,
      "index.ts": `${DOUBLE}export function twice(d: Date, e: Date): number {\n  return d.getTime() - e.getTime()\n}\nexport function mixed(d: Date): number {\n  return d.getHours()\n}\nexport function hour(ms: number): number {\n  return new Date(ms).getHours()\n}\n`,
    })
    const out = tempDir("tsl-verify-out-")
    const real = processToolchain(resolveLake())
    checkToolchainVersion(real, REPO)
    const r = await verifyInProcess(["--gate", "--root", REPO, "--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", join(out, "a.json")], real)
    const lines = r.stdout.split("\n")
    const c3 = lines.findIndex((l) => l.startsWith("verify: TSL-C3 (H-15): 6/6 declarations"))
    expect(c3, r.stdout).toBeGreaterThan(-1)
    expect(lines[c3 + 1]).toBe("verify: realm reliances: 5/6 (realm.6: 0, realm.7: 4, realm.8: 2) extracted declarations rest on a located realm.6, realm.7 or realm.8 reliance, each counted once per realm and once in the total")
    const { realmReliances } = JSON.parse(readFileSync(join(out, "ws/tsir/manifest.json"), "utf8")) as { realmReliances: { decl: string; assumption: string; id: string }[] }
    expect(realmReliances.map((x) => [x.decl, x.id])).toEqual([
      ["v:a.ts#at", "a:realm.7.at.1"],
      ["v:b.ts#at", "a:realm.7.at.1"],
      ["v:index.ts#mixed", "a:realm.7.mixed.1"],
      ["v:index.ts#twice", "a:realm.7.twice.1"],
      ["v:index.ts#twice", "a:realm.7.twice.2"],
      ["v:index.ts#hour", "a:realm.8.hour.1"],
      ["v:index.ts#mixed", "a:realm.8.mixed.1"],
    ])
  }, 900000)

  it("counts an admitted record class's type as the census does: its `t:` outcome (extracted) has a type span (T-P6-09)", async () => {
    // A class the record+methods shape admits has the outcome `t:<file>#<Class>` with status `extracted` (T-P6-05), not
    // `typeOnly`. The census counts every `t:` outcome (`outcomeDeclarations`); before T-P6-09 `verify` read only the
    // type-only spans, so the census and `verify` disagreed on a library with such a class (zod's `Class`, H-15).
    const project = tsProject({ "index.ts": `${DOUBLE}export class Pt {\n  readonly x: number\n  constructor(x: number) {\n    this.x = x\n  }\n}\nexport function px(x: number): number {\n  return new Pt(x).x\n}\n` })
    const out = tempDir("tsl-verify-out-")
    const real = processToolchain(resolveLake())
    checkToolchainVersion(real, REPO)
    const r = await verifyInProcess(["--gate", "--root", REPO, "--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", join(out, "a.json")], real)
    const manifest = JSON.parse(readFileSync(join(out, "ws/tsir/manifest.json"), "utf8")) as { typeSpans: { decl: string }[] }
    expect(manifest.typeSpans.map((d) => d.decl)).toEqual(["t:index.ts#Pt"])
    const report = JSON.parse(readFileSync(join(out, "a.json"), "utf8")) as Report
    const outcomes = report.declarations.filter((d) => ["t:index.ts#Pt", "v:index.ts#Pt.constructor", "v:index.ts#px", "v:index.ts#double"].includes(d.id))
    // The one count (`tslC3`) of the front end's outcomes, as the census reads them, is the line `verify` prints.
    const census = tslC3(outcomeDeclarations([
      { decl: "v:index.ts#double", status: "extracted" },
      { decl: "t:index.ts#Pt", status: "extracted" },
      { decl: "v:index.ts#Pt.constructor", status: "extracted" },
      { decl: "v:index.ts#px", status: "extracted" },
    ], report.declarations))
    expect(outcomes.map((d) => d.build).every((b) => b === "built"), JSON.stringify(outcomes)).toBe(true)
    expect(census.types).toMatchObject({ declarations: 1, typeOnly: 1, endToEnd: 1 })
    expect(r.stdout.split("\n").find((l) => l.startsWith("verify: TSL-C3")), r.stdout).toBe(`verify: ${tslC3Line(census)}`)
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

  it("a workspace whose lake-manifest.json pins another checkout is built against this repository (T-P2-58)", async () => {
    const project = tsProject({ "index.ts": DOUBLE })
    const out = tempDir("tsl-verify-out-")
    const ws = join(out, "ws")
    // T-TRK-03: in this process; the second run builds for real (that is what the manifest pin exercises) and replays the first one's audit.
    const real = processToolchain(resolveLake())
    checkToolchainVersion(real, REPO)
    const lean = keptElaborations(real)
    const run = (report: string, toolchain: LeanToolchain) => verifyInProcess(["--gate", "--root", REPO, "--project", join(project, "tsconfig.json"), "--workspace", ws, "--report", join(out, report)], toolchain)
    const first = await run("a.json", lean.recording)
    expect(first.code, first.stdout).toBe(0)
    // An earlier run from another checkout of this repository, since removed: Lake wrote its directory into the manifest.
    const manifest = join(ws, "lake-manifest.json")
    const written = JSON.parse(readFileSync(manifest, "utf8")) as { packages: { name: string; dir: string }[] }
    const pinned = written.packages.find((p) => p.name.includes("effect-lean"))!
    expect(pinned.dir).toBe(REPO)
    pinned.dir = "/nonexistent/effect-lean"
    writeFileSync(manifest, JSON.stringify(written))
    const second = await run("b.json", lean.replay)
    expect(second.code, second.stdout).toBe(0)
    expect(lean.unreplayed()).toEqual([])
    expect(second.stdout).toMatch(/verify: build: pass — lake build TsLeanProject: ok/)
    expect(second.stdout).not.toContain("/nonexistent")
    // Built against this repository: the manifest Lake wrote anew pins it, and the report is the first run's.
    const rewritten = JSON.parse(readFileSync(manifest, "utf8")) as { packages: { name: string; dir: string }[] }
    expect(rewritten.packages.find((p) => p.name.includes("effect-lean"))!.dir).toBe(REPO)
    expect(readFileSync(join(out, "b.json"), "utf8")).toBe(readFileSync(join(out, "a.json"), "utf8"))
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
    expect(check.stdout).toMatch(/translate: 52 modules, \d+ declarations translated, 0 refused by the translator/)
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
      { id: "a:realm.1", k: "realm", span: span(path, 0, 0), note: "builtins unmodified" },
      { id: "a:exact.f.x", k: "exact", span: span(path, 5, 6), note: "//@ exact x" },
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

  it("a located reliance on realm assumption 7 (a `Date` member call, T-P6-52) is a realm-reliance row of its declaration, next to the module-wide a:realm.7", () => {
    const dated = {
      ...mod,
      assumptions: [
        ...mod.assumptions,
        { id: "a:realm.7", k: "realm", span: span(path, 0, 0), note: "a value typed `Date` is an object with a [[DateValue]] internal slot whose prototype chain includes this realm's %Date.prototype% (`instanceof Date` holds)" },
        { id: "a:realm.7.f.1", k: "realm", span: span(path, 10, 20), note: "`Date#getTime` is called on a `Date` that is not a fresh `new Date(…)`" },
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
        { id: "a:realm.8", k: "realm", span: span(path, 0, 0), note: "every local-time operation of a run reads one host time-zone offset function, which does not change during the run (e.g. `process.env.TZ` is not reassigned), and LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify" },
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
    writeFileSync(join(root, "fixtures/README.md"), readme)
    const report = assembleReport({ ...ctx, root }, steps) as Report
    expect(validateReport(report)).toEqual([])
    return { text: JSON.stringify(report), entry: (report.assumptions as unknown as Record<string, unknown>[]).find((a) => a.id === `d:fixture.${path}`) }
  }
  const row = `| \`${path}\` | app | INV (CCR-EL-089); gate H-11 option A | pure fold. **Deviates from qadi**: reworked (gate H-11). |`
  const readme = (above: number, text = row): string => `# Fixtures\n\n| Path | Kind | Origin | Notes |\n| --- | --- | --- | --- |\n${"| `other.ts` | app | x | a plain row |\n".repeat(above)}${text}\n`
  const sha = (text: string): string => createHash("sha256").update(text).digest("hex")

  it("cites a fixture-deviation row by its module id and the file, never by a line of the README", () => {
    const base = provenanceReport(readme(1))
    expect(base.entry).toMatchObject({ kind: "fixture-deviation", level: "ASSUMED", modules: [path], source: { file: "fixtures/README.md", line: 1, column: 1 } })
    expect(base.entry!.statement).toContain("human gate H-11")
    // Inserting lines above the row, in any number, leaves the report byte-identical.
    for (const above of [0, 2, 17, 300]) expect(sha(provenanceReport(readme(above)).text), `${above} rows above`).toBe(sha(base.text))
    // Control: the report is not blind to the README. A different row text (the human gate) changes it.
    const changed = provenanceReport(readme(1, row.replace("gate H-11 option A", "gate H-12 option A")))
    expect(sha(changed.text)).not.toBe(sha(base.text))
    expect(changed.entry!.statement).toContain("human gate H-12")
    // ... and so does a deviation row that is no longer one.
    expect(provenanceReport(readme(1, row.replace("**Deviates from qadi**", "Derived from qadi"))).entry).toBeUndefined()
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

/* T-RUN-13 (C06.13): every `lake` call of `ts-lean verify` is bounded (`--lake-timeout`, `TSL_LAKE_TIMEOUT`) and the
 * command cleans up on SIGINT/SIGTERM like `analyze` (T-RUN-09). A fake `lake` on `TSL_LAKE` reports the pinned Lean
 * and hangs in `lake build` (or in `lake env`), ignoring SIGTERM, with a child of its own; both pids go to a file. */
describe("ts-lean verify: every lake call is bounded and an interrupt cleans up (T-RUN-13)", { timeout: 180000 }, () => {
  const env = ENV as Record<string, string | undefined>
  const started: number[] = []
  afterAll(() => {
    // Whatever a failing test left running (a mutant that drops the bound or the handler) is killed here.
    for (const pid of started) {
      try {
        process.kill(pid, "SIGKILL")
      } catch {
        // gone
      }
    }
  })
  const pinned = toolchainVersion(readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  /** The hanging lake (in `lake build`, or in `lake env` with `hangVersion`) and the file it writes its pids to. */
  const hangingLake = (hangVersion = false): { readonly lake: string; readonly pids: string } => {
    const dir = tempDir("tsl-verify-lake-")
    const pids = join(dir, "pids")
    const lake = join(dir, "lake")
    const hang = `trap '' TERM\necho $$ >> ${pids}\nsleep 1000 &\necho $! >> ${pids}\nwait\n`
    writeFileSync(lake, `#!/bin/sh\nif [ "$1" = "env" ]; then\n${hangVersion ? hang : ""}echo "Lean (version ${pinned}, x86_64-unknown-linux-gnu, commit 0, Release)"; exit 0; fi\n${hang}`)
    execFileSync("chmod", ["755", lake])
    return { lake, pids }
  }
  /** A lake whose version check answers, whose `lake build` passes, and whose `lake env lean <file>` (the theorem
   * introspection and the kernel audit, both synchronous `elaborate` calls) hangs like {@link hangingLake}'s. With
   * `auditOnly`, the introspection fails at once (exit 1) and only the kernel audit (`KernelAudit.lean`) hangs. */
  const elaborateHangingLake = (auditOnly = false): { readonly lake: string; readonly pids: string } => {
    const dir = tempDir("tsl-verify-lake-")
    const pids = join(dir, "pids")
    const lake = join(dir, "lake")
    const fastIntrospection = auditOnly ? `case "$3" in *Introspect.lean) echo "introspection refused by the fake lake"; exit 1;; esac\n` : ""
    writeFileSync(lake, `#!/bin/sh\nif [ "$1" = "env" ] && [ "$3" = "--version" ]; then echo "Lean (version ${pinned}, x86_64-unknown-linux-gnu, commit 0, Release)"; exit 0; fi\nif [ "$1" = "build" ]; then exit 0; fi\n${fastIntrospection}trap '' TERM\necho $$ >> ${pids}\nsleep 1000 &\necho $! >> ${pids}\nwait\n`)
    execFileSync("chmod", ["755", lake])
    return { lake, pids }
  }
  /** A lake whose version check answers, whose `lake build` passes, whose theorem introspection fails at once, and
   * whose kernel audit (`lake env lean .../KernelAudit.lean`) runs for `seconds` then exits 1 on its own: the audit
   * returns normally (`auditLibrary` does not throw), well inside the bound. Its pids go to the file too. */
  const slowAuditLake = (seconds: number): { readonly lake: string; readonly pids: string } => {
    const dir = tempDir("tsl-verify-lake-")
    const pids = join(dir, "pids")
    const lake = join(dir, "lake")
    writeFileSync(lake, `#!/bin/sh\nif [ "$1" = "env" ] && [ "$3" = "--version" ]; then echo "Lean (version ${pinned}, x86_64-unknown-linux-gnu, commit 0, Release)"; exit 0; fi\nif [ "$1" = "build" ]; then exit 0; fi\ncase "$3" in *Introspect.lean) echo "introspection refused by the fake lake"; exit 1;; esac\necho $$ >> ${pids}\nsleep ${seconds} &\necho $! >> ${pids}\nwait\nexit 1\n`)
    execFileSync("chmod", ["755", lake])
    return { lake, pids }
  }
  const pidsOf = (path: string): number[] => {
    const pids = exists(path) ? readFileSync(path, "utf8").split("\n").filter((l) => l !== "").map(Number) : []
    for (const pid of pids) if (!started.includes(pid)) started.push(pid)
    return pids
  }
  const alive = (pid: number): boolean => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }
  const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
  const gone = async (pid: number): Promise<boolean> => {
    for (let i = 0; i < 100 && alive(pid); i += 1) await sleep(100)
    return !alive(pid)
  }
  /** `runVerify` in this process with the default (bounded process) toolchain on `lake`. */
  async function verifyWith(lake: string, argv: readonly string[], extraEnv: Record<string, string> = {}): Promise<{ code: number; stdout: string }> {
    const saved = Object.fromEntries(["TSL_LAKE", "TSL_LAKE_TIMEOUT", ...Object.keys(extraEnv)].map((k) => [k, env[k]]))
    env.TSL_LAKE = lake
    delete env.TSL_LAKE_TIMEOUT
    Object.assign(env, extraEnv)
    const lines: string[] = []
    const keep = (...parts: unknown[]): void => void lines.push(parts.map(String).join(" "))
    const spies = [vi.spyOn(console, "log").mockImplementation(keep), vi.spyOn(console, "error").mockImplementation(keep)]
    try {
      return { code: await runVerify(argv), stdout: lines.join("\n") }
    } finally {
      for (const spy of spies) spy.mockRestore()
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete env[k]
        else env[k] = v
      }
    }
  }

  it("parses --lake-timeout (seconds, fractions allowed) and refuses anything else (exit 2)", () => {
    expect(runCli(["verify", "--lake-timeout", "0"]).code).toBe(2)
    expect(runCli(["verify", "--lake-timeout", "soon"]).stderr).toContain("--lake-timeout needs a positive number of seconds")
  })

  it("a lake build that outlives --lake-timeout fails the build step with `timed out after 1s` (exit 1, the report written); lake and its child are gone", async () => {
    const { lake, pids } = hangingLake()
    const project = tsProject({ "index.ts": DOUBLE })
    const out = tempDir("tsl-verify-bound-")
    const t0 = performance.now()
    const r = await verifyWith(lake, ["--gate", "--root", REPO, "--project", join(project, "tsconfig.json"), "--report", join(out, "r.json"), "--lake-timeout", "1"])
    expect(r.code, r.stdout).toBe(1)
    expect(r.stdout).toContain("verify: build: fail — lake build TsLeanProject: 1 error(s)")
    expect(r.stdout).toContain("lake build TsLeanProject timed out after 1s (the lake it started was killed)")
    expect(r.stdout).toMatch(/verify: audit: skipped/)
    const report = JSON.parse(readFileSync(join(out, "r.json"), "utf8")) as Report
    expect(validateReport(report)).toEqual([])
    expect(report.verdict).toBe("fail")
    // 1 s bound + 2 s grace before SIGKILL (the fake ignores SIGTERM): far from the 1000 s it would hang.
    expect(performance.now() - t0).toBeLessThan(60000)
    const all = pidsOf(pids)
    expect(all).toHaveLength(2)
    for (const pid of all) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("a theorem introspection (lake env lean) that outlives --lake-timeout is an introspection failure, not a crash: exit 1, a valid report, the theorems step says why; every lake it started is gone", async () => {
    const { lake, pids } = elaborateHangingLake()
    const project = tsProject({ "index.ts": DOUBLE })
    const out = tempDir("tsl-verify-bound-")
    const r = await verifyWith(lake, ["--root", REPO, "--project", join(project, "tsconfig.json"), "--report", join(out, "r.json"), "--lake-timeout", "1"])
    expect(r.code, r.stdout).toBe(1)
    const report = JSON.parse(readFileSync(join(out, "r.json"), "utf8")) as Report
    expect(validateReport(report)).toEqual([])
    expect(report.verdict).toBe("fail")
    const byName = new Map(report.steps.map((s) => [s.step, s]))
    expect(byName.get("build")?.status).toBe("pass")
    expect(byName.get("theorems")?.status).toBe("fail")
    expect(byName.get("theorems")?.detail).toBe("introspection failed: the theorem introspection (lake env lean) timed out after 1s (the lake it started was killed)")
    // The kernel audit's own `lake env lean` hangs too and is bounded the same way.
    expect(byName.get("audit")?.status).toBe("fail")
    const all = pidsOf(pids)
    expect(all.length).toBeGreaterThanOrEqual(2)
    for (const pid of all) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("TSL_LAKE_TIMEOUT bounds the version check when the flag is absent: exit 2, `lake env lean --version timed out after 0.5s`, no report; an invalid value is a usage error", async () => {
    const { lake, pids } = hangingLake(true)
    const out = tempDir("tsl-verify-bound-")
    const r = await verifyWith(lake, ["--root", REPO, "--report", join(out, "r.json")], { TSL_LAKE_TIMEOUT: "0.5" })
    expect(r.code, r.stdout).toBe(2)
    expect(r.stdout).toBe("verify: lake env lean --version timed out after 0.5s (the lake it started was killed)")
    expect(exists(join(out, "r.json"))).toBe(false)
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
    const bad = await verifyWith(lake, ["--root", REPO, "--report", join(out, "r.json")], { TSL_LAKE_TIMEOUT: "soon" })
    expect(bad.code).toBe(2)
    expect(bad.stdout).toContain('TSL_LAKE_TIMEOUT must be a positive number of seconds, got "soon"')
  })

  interface Child {
    readonly pid?: number
    kill(signal: string): boolean
    on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
  }
  const spawnChild = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly env: Record<string, string | undefined>; readonly stdio: "ignore" }) => Child

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    it(`${signal} while lake build hangs: lake and its child are killed, the generated workspace is removed (nothing left in TMPDIR), no report, the process ends by ${signal}`, async () => {
      const { lake, pids } = hangingLake()
      const project = tsProject({ "index.ts": DOUBLE })
      const home = tempDir("tsl-verify-home-")
      // The report (and so the default workspace, workspace/ next to it) inside the child's TMPDIR.
      const report = join(home, "out", "r.json")
      const child = spawnChild(process.execPath, ["--experimental-strip-types", CLI, "verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--report", report], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
      if (child.pid !== undefined) started.push(child.pid)
      const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
      for (let i = 0; i < 1200 && pidsOf(pids).length < 2; i += 1) await sleep(100)
      expect(pidsOf(pids)).toHaveLength(2)
      // The build is hanging inside the workspace this run generated.
      expect(exists(join(home, "out", "workspace", "lakefile.toml"))).toBe(true)
      child.kill(signal)
      const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
      if (end === "hung") {
        child.kill("SIGKILL")
        throw new Error(`verify did not end within 60 s of ${signal}`)
      }
      expect(end.signal).toBe(signal)
      expect(end.code).toBeNull()
      for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
      expect(readdirSync(home)).toEqual([])
    })
  }

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    it(`${signal} while the theorem introspection (a blocking lake env lean) hangs is not lost: once the bounded call returns, the process ends by ${signal}, no report, nothing left in TMPDIR`, async () => {
      const { lake, pids } = elaborateHangingLake()
      const project = tsProject({ "index.ts": DOUBLE })
      const home = tempDir("tsl-verify-home-")
      const report = join(home, "out", "r.json")
      // The introspection blocks the event loop until the bound kills its lake (the lake is detached, so the signal does
      // not reach it): the signal is dispatched when the call returns, and must still end the run.
      const child = spawnChild(process.execPath, ["--experimental-strip-types", CLI, "verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--report", report, "--lake-timeout", "6"], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
      if (child.pid !== undefined) started.push(child.pid)
      const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
      for (let i = 0; i < 1200 && pidsOf(pids).length < 2; i += 1) await sleep(100)
      expect(pidsOf(pids)).toHaveLength(2)
      expect(exists(join(home, "out", "workspace", "lakefile.toml"))).toBe(true)
      child.kill(signal)
      const end = await Promise.race([ended, sleep(90000).then(() => "hung" as const)])
      if (end === "hung") {
        child.kill("SIGKILL")
        throw new Error(`verify did not end within 90 s of ${signal}`)
      }
      expect(end.signal).toBe(signal)
      expect(end.code).toBeNull()
      // Only the introspection's lake was started: the audit never ran.
      expect(pidsOf(pids)).toHaveLength(2)
      for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
      expect(readdirSync(home)).toEqual([])
    })
  }

  it("SIGTERM while the kernel audit (a blocking lake env lean) hangs is not lost either: the process ends by SIGTERM, no report, nothing left in TMPDIR", async () => {
    const { lake, pids } = elaborateHangingLake(true)
    const project = tsProject({ "index.ts": DOUBLE })
    const home = tempDir("tsl-verify-home-")
    const report = join(home, "out", "r.json")
    const child = spawnChild(process.execPath, ["--experimental-strip-types", CLI, "verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--report", report, "--lake-timeout", "6"], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
    if (child.pid !== undefined) started.push(child.pid)
    const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
    for (let i = 0; i < 1200 && pidsOf(pids).length < 2; i += 1) await sleep(100)
    expect(pidsOf(pids)).toHaveLength(2)
    child.kill("SIGTERM")
    const end = await Promise.race([ended, sleep(90000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      throw new Error("verify did not end within 90 s of SIGTERM")
    }
    expect(end.signal).toBe("SIGTERM")
    expect(end.code).toBeNull()
    // The first audited library's lake only: no second audit started after the signal.
    expect(pidsOf(pids)).toHaveLength(2)
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
    expect(readdirSync(home)).toEqual([])
  })

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    it(`${signal} during a kernel audit that finishes on its own (lake exits, auditLibrary returns) is not lost: the process ends by ${signal}, no report, nothing left in TMPDIR`, async () => {
      // The real interrupted audit: lake is not killed by the bound (30 s, far above its 4 s run) and returns, so the
      // pipeline continues on the audit's success path, which must still yield to the pending signal.
      const { lake, pids } = slowAuditLake(4)
      const project = tsProject({ "index.ts": DOUBLE })
      const home = tempDir("tsl-verify-home-")
      const report = join(home, "out", "r.json")
      const child = spawnChild(process.execPath, ["--experimental-strip-types", CLI, "verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--report", report, "--lake-timeout", "30"], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
      if (child.pid !== undefined) started.push(child.pid)
      const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
      for (let i = 0; i < 1200 && pidsOf(pids).length < 2; i += 1) await sleep(100)
      expect(pidsOf(pids)).toHaveLength(2)
      await sleep(500)
      child.kill(signal)
      const end = await Promise.race([ended, sleep(90000).then(() => "hung" as const)])
      if (end === "hung") {
        child.kill("SIGKILL")
        throw new Error(`verify did not end within 90 s of ${signal}`)
      }
      expect(end.signal).toBe(signal)
      expect(end.code).toBeNull()
      expect(exists(report)).toBe(false)
      // The first audited library's lake only: no second audit started after the signal.
      expect(pidsOf(pids)).toHaveLength(2)
      for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
      expect(readdirSync(home)).toEqual([])
    })
  }

  it("an interrupted run keeps a workspace it did not create (a reused --workspace is the user's)", async () => {
    const { lake, pids } = hangingLake()
    const project = tsProject({ "index.ts": DOUBLE })
    const home = tempDir("tsl-verify-home-")
    const ws = tempDir("tsl-verify-ws-")
    const child = spawnChild(process.execPath, ["--experimental-strip-types", CLI, "verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--workspace", ws, "--report", join(home, "r.json")], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
    if (child.pid !== undefined) started.push(child.pid)
    const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
    for (let i = 0; i < 1200 && pidsOf(pids).length < 2; i += 1) await sleep(100)
    child.kill("SIGINT")
    const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      throw new Error("verify did not end within 60 s of SIGINT")
    }
    expect(end.signal).toBe("SIGINT")
    expect(exists(join(ws, "lakefile.toml"))).toBe(true)
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
    expect(readdirSync(home)).toEqual([])
  })
})
