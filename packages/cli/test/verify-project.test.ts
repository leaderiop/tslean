import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { validateReport } from "../src/commands/verify.ts"
import { checkToolchainVersion, processToolchain, resolveLake } from "../src/lean/index.ts"
import { outcomeDeclarations, tslC3, tslC3Line } from "../src/tsl-c3.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { DOUBLE, PROJECT_TSCONFIG, REPO, exists, keptElaborations, removeScratch, runCli, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("tsl-oracle", "TsLeanProofs", "TsLeanJudge")

/* `ts-lean verify --project` in a generated Lake workspace (T-P2-43), apart from `verify.test.ts` since T-P6-119. */

removeScratch()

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
    // `pass` is of the Lean model alone, and the terminal says so (T-P6-459).
    expect(r.stdout).toMatch(/^verify: NOT COMPARED WITH NODE: this command never runs the program/m)
    // T-P6-33 (H-15): verify prints TSL-C3 counted the census's way, end to end.
    expect(r.stdout).toContain("verify: TSL-C3 (H-15): 2/2 declarations end to end (100.00 %)")
    // T-P6-320 (D-32): the score stands before it, with what it is worth.
    expect(r.stdout).toMatch(/verify: TSL-C3 \(D-32\), NOT (?:KNOWN TO BE )?VALID \(.*\): 0\/2 functions.*; nothing was compared with Node in this run, so none can be at L3\nverify: TSL-C3 \(H-15\)/)
    const text = readFileSync(join(out, "a.json"), "utf8")
    const report = JSON.parse(text) as Report & { project: Record<string, unknown> }
    expect(validateReport(report)).toEqual([])
    expect(report.verdict).toBe("pass")
    expect(report.project).toMatchObject({ tsconfig: "tsconfig.json", sourceRoot: ".", scope: ".", proofLibrary: null, auditProgram: "compiled" })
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
    const line = r.stdout.split("\n").find((l) => l.startsWith("verify: TSL-C3 (H-15)"))
    expect(line, r.stdout).toBe("verify: TSL-C3 (H-15): 2/4 declarations end to end (50.00 %): extracted, translated and Lean-typechecked, re-exports out of the denominator; values 2/3 (2 extracted, 2 translated; 1 refused by the front end, 0 by the translator); type-only 0/1 end to end (0 translated), 0 type declarations refused")
    // The translator's structure for `Pair` is a translated `t:` row of its own name, with no type span: not counted.
    const report = jsonFrom<Report>(r, join(out, "a.json"))
    const typeRows = report.declarations.filter((d) => d.id.startsWith("t:") && d.translation.status === "translated")
    expect(typeRows.length, JSON.stringify(report.declarations.map((d) => d.id))).toBe(1)
    expect(typeRows.map((d) => d.id)).not.toContain("t:index.ts#Pair")
    const manifest = jsonFrom<{ refused: { decl: string }[]; typeSpans: { decl: string }[] }>(r, join(out, "ws/tsir/manifest.json"))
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
    expect(lines[c3 + 1]).toBe("verify: realm reliances: 5/6 (realm.5: 0, realm.6: 0, realm.7: 4, realm.8: 2) extracted declarations rest on a located realm.5, realm.6, realm.7 or realm.8 reliance, each counted once per realm and once in the total")
    const { realmReliances } = jsonFrom<{ realmReliances: { decl: string; assumption: string; id: string }[] }>(r, join(out, "ws/tsir/manifest.json"))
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
    const manifest = jsonFrom<{ typeSpans: { decl: string }[] }>(r, join(out, "ws/tsir/manifest.json"))
    expect(manifest.typeSpans.map((d) => d.decl)).toEqual(["t:index.ts#Pt"])
    const report = jsonFrom<Report>(r, join(out, "a.json"))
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
    expect(r.stdout.split("\n").find((l) => l.startsWith("verify: TSL-C3 (H-15)")), r.stdout).toBe(`verify: ${tslC3Line(census)}`)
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

    // The same proofs beside an annotation of `double` that cannot be read: the run does not pass (T-P6-578), the theorem that reaches `double` is not
    // PROVEN, and the other one is (T-P6-635).
    writeFileSync(join(project, "index.ts"), `//@ ensures __result >\n${DOUBLE}`)
    const unread = run()
    expect(unread.code, `${unread.stdout}${unread.stderr}`).toBe(1)
    expect(unread.stdout).toMatch(/verify: theorems: pass — 2 theorems in ProjProofs, 1 PROVEN, 1 UNPROVEN/)
    expect(unread.stdout).toMatch(/index\.ts:1:13: TSL-E260 Malformed spec annotation on `double`/)
    const beside = JSON.parse(readFileSync(join(out, "r.json"), "utf8")) as Report
    expect([beside.verdict, ...beside.steps.map((s) => s.status)]).toEqual(["fail", "fail", "pass", "pass", "pass", "pass"])
    expect(beside.theorems.map((t) => [t.name, t.status])).toEqual([["ProjProofs.double_two", "UNPROVEN"], ["ProjProofs.fake_is_three", "PROVEN"]])
    expect(beside.steps[0]!.failures.map((f) => f.message)).toEqual([expect.stringMatching(/^index\.ts:1:13: TSL-E260 /)])
    writeFileSync(join(project, "index.ts"), DOUBLE)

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
