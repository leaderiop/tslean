import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { e2eCensus, measureE2e } from "../scripts/tsl-census-e2e.mjs"
import { present } from "./support/present.ts"
import { sharedLean } from "./support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P2-12: the end-to-end census (`scripts/tsl-census.mjs --translate`).
 * The attribution rules run on synthetic verify reports (every Lean status and
 * the cross-checks); the measurement runs the real CLI on a temp project. */

/** What the census says of `decl`, which it has to have; the reason is empty where it gives none. */
const declared = (census: ReturnType<typeof e2eCensus>["census"], decl: string) => {
  const found = present(census.declarations.find((d) => d.decl === decl), decl)
  return { ...found, leanReason: found.leanReason ?? [] }
}

type Row = { id: string; module: string; extraction: { status: string; codes: string[] }; translation: { status: string; codes: string[]; lean: string | null } }
const row = (id: string, translation: "translated" | "refused" | "not-reached" = "translated", codes: string[] = []): Row => {
  const module = id.slice(id.indexOf(":") + 1, id.indexOf("#"))
  return {
    id,
    module,
    extraction: { status: translation === "not-reached" ? "refused" : "extracted", codes: translation === "not-reached" ? ["TSL-E103"] : [] },
    translation: { status: translation, codes: translation === "refused" ? codes : [], lean: translation === "translated" ? `R.${module}.${id.split("#")[1]}` : null },
  }
}
const failure = (file: string, line: number, decls: string[], message = "Unknown identifier `x`") => ({
  message,
  lean: { file, line, column: 3 },
  theorem: null,
  ts: decls.map((decl) => ({ decl, file: decl.slice(2, decl.indexOf("#")), line: 1, column: 1 })),
})
const report = (rows: Row[], failures: unknown[]) => ({
  verdict: failures.length === 0 ? "pass" : "fail",
  steps: [
    { step: "extract", status: "pass", detail: "", failures: [] },
    { step: "translate", status: "pass", detail: "", failures: [] },
    { step: "build", status: failures.length === 0 ? "pass" : "fail", detail: "", failures },
    { step: "audit", status: failures.length === 0 ? "pass" : "skipped", detail: "", failures: [] },
    { step: "theorems", status: failures.length === 0 ? "pass" : "skipped", detail: "", failures: [] },
  ],
  declarations: rows,
})
const fn = (id: string, body: unknown = null) => ({ id, body })
const shared = [
  { module: null, lean: "R.External", built: true, imports: [] },
  { module: null, lean: "R.Shapes", built: true, imports: [] },
]

describe("e2eCensus: Lean status per declaration (T-P2-12)", () => {
  const outcomes = [
    { decl: "v:a.ts#bad", status: "extracted", codes: [] },
    { decl: "v:a.ts#readsBad", status: "extracted", codes: [] },
    { decl: "v:a.ts#readsReader", status: "extracted", codes: [] },
    { decl: "v:a.ts#fine", status: "extracted", codes: [] },
    { decl: "v:b.ts#importer", status: "extracted", codes: [] },
    { decl: "v:c.ts#ok", status: "extracted", codes: [] },
    { decl: "v:c.ts#notTranslated", status: "extracted", codes: [] },
    { decl: "v:c.ts#refused", status: "refused", codes: ["TSL-E103"] },
    { decl: "t:c.ts#T", status: "typeOnly", codes: [] },
    { decl: "v:c.ts#reexport", status: "reexport", codes: [] },
    { decl: "v:c.ts#reexport", status: "reexport", codes: [] },
  ]
  const rows = [
    row("v:a.ts#bad"), row("v:a.ts#readsBad"), row("v:a.ts#readsReader"), row("v:a.ts#fine"),
    row("v:b.ts#importer"), row("v:c.ts#ok"), row("v:c.ts#notTranslated", "refused", ["TSL-E502"]), row("v:c.ts#refused", "not-reached"), row("t:c.ts#T"),
  ]
  const tsirModules = [
    { path: "a.ts", functions: [fn("v:a.ts#bad"), fn("v:a.ts#readsBad", { k: "var", ref: "v:a.ts#bad" }), fn("v:a.ts#readsReader", { k: "call", callee: "v:a.ts#readsBad" }), fn("v:a.ts#fine")], constants: [], types: [] },
    { path: "b.ts", functions: [fn("v:b.ts#importer", { k: "call", callee: "v:a.ts#fine" })], constants: [], types: [] },
    { path: "c.ts", functions: [fn("v:c.ts#ok", { k: "record", record: "t:c.ts#T" })], constants: [], types: [{ id: "t:c.ts#T" }] },
  ]
  const leanModules = [
    ...shared,
    { module: "a.ts", lean: "R.A", built: false, imports: ["R.External", "R.Shapes"] },
    { module: "b.ts", lean: "R.B", built: false, imports: ["R.External", "R.Shapes", "R.A"] },
    { module: "c.ts", lean: "R.C", built: true, imports: ["R.External", "R.Shapes"] },
  ]

  it("attributes errors through the source map, blocks importers and readers, and counts only extracted values as e2e", () => {
    const { census, problems } = e2eCensus({ outcomes, report: report(rows, [failure("R/A.lean", 12, ["v:a.ts#bad"])]), tsirModules, leanModules, header: { corpus: "test" } })
    expect(problems).toEqual([])
    const lean = Object.fromEntries(census.declarations.map((d: { decl: string; lean: string }) => [d.decl, d.lean]))
    expect(lean).toEqual({
      "v:a.ts#bad": "lean-failed",
      "v:a.ts#readsBad": "lean-blocked",
      "v:a.ts#readsReader": "lean-blocked",
      "v:a.ts#fine": "lean-checked",
      "v:b.ts#importer": "lean-blocked",
      "v:c.ts#ok": "lean-checked",
      "v:c.ts#notTranslated": "not-reached",
      "v:c.ts#refused": "not-reached",
      "t:c.ts#T": "lean-checked",
      "v:c.ts#reexport": "not-reached",
    })
    const bad = declared(census, "v:a.ts#bad")
    expect(bad.leanReason).toEqual(["R/A.lean:12:3: Unknown identifier `x`"])
    expect(declared(census, "v:a.ts#readsBad").leanReason).toEqual(["refers to v:a.ts#bad, which is lean-failed"])
    expect(declared(census, "v:b.ts#importer").leanReason).toEqual(["imports R.A, which did not build"])
    expect(census.modules.map((m: { lean: string; leanStatus: string }) => [m.lean, m.leanStatus])).toEqual([["R.A", "failed"], ["R.B", "blocked"], ["R.C", "built"]])
    // One row per outcome (the two re-exports share an id).
    expect(census.summary).toMatchObject({ declarations: 11, extracted: 7, typeOnly: 1, reexport: 2, refused: 1, e2e: 2, e2eRate: Number((2 / 11).toFixed(4)) })
    expect(census.summary.values).toEqual({ total: 7, translated: 6, translationRefused: 1, translationAbsent: 0, leanChecked: 2, leanFailed: 1, leanBlocked: 3 })
    expect(census.summary.types).toMatchObject({ total: 1, translated: 1, leanChecked: 1 })
    expect(census.summary.translatorCodeRanking).toEqual([{ code: "TSL-E502", count: 1 }])
    expect(census.summary.leanModules).toEqual({ total: 3, built: 1, failed: 1, blocked: 1 })
  })

  it("how many old files a run removed does not reach the census, and every other number does (T-P6-833)", () => {
    const told = (detail: string): string => {
      const made = report(rows, [])
      return e2eCensus({ outcomes, report: { ...made, steps: made.steps.map((s: { step: string }) => (s.step === "translate" ? { ...s, detail } : s)) }, tsirModules, leanModules, header: {} }).census.verify.steps[1].detail
    }
    const counts = "73 modules, 821 declarations translated, 0 refused by the translator; 185 files written under R"
    expect(told(`${counts}, 1 no longer generated removed`)).toBe(counts)
    expect(told(counts)).toBe(counts)
    expect(told(counts.replace("185", "184"))).not.toBe(counts)
  })

  it("an error the source map gives no declaration fails the whole module; a module failing with no located error fails all of it", () => {
    const header = failure("R/A.lean", 2, [], "unknown module prefix")
    const a = e2eCensus({ outcomes, report: report(rows, [header]), tsirModules, leanModules, header: {} }).census
    for (const id of ["v:a.ts#bad", "v:a.ts#readsBad", "v:a.ts#readsReader", "v:a.ts#fine"]) {
      const d = declared(a, id)
      expect(d.lean, id).toBe("lean-failed")
      expect(d.leanReason[0]).toMatch(/not attributable to one declaration: the module failed/)
    }
    const unlocated = e2eCensus({ outcomes, report: report(rows, [{ message: "lake: build failed", lean: null, theorem: null, ts: [] }]), tsirModules, leanModules, header: {} }).census
    expect(declared(unlocated, "v:a.ts#fine").lean).toBe("lean-failed")
    expect(declared(unlocated, "v:a.ts#fine").leanReason[0]).toMatch(/R\.A did not build and no error is located in it: lake: build failed/)
    expect(declared(unlocated, "v:b.ts#importer").lean).toBe("lean-blocked")
  })

  it("after a passing build: a declaration missing from the environment or located by an audit finding is lean-failed; an unlocated finding is an inconsistency", () => {
    const built = leanModules.map((m) => ({ ...m, built: true }))
    const passing = report(rows.map((r) => ({ ...r, build: r.id === "v:c.ts#ok" ? "missing" : "built" })), [])
    const audited = { ...passing, steps: passing.steps.map((s) => (s.step === "audit" ? { ...s, status: "fail", failures: [failure("R/A.lean", 7, ["v:a.ts#fine"], 'forbidden Lean token "sorry"')] } : s)) }
    const { census, problems } = e2eCensus({ outcomes, report: audited, tsirModules, leanModules: built, header: {} })
    expect(problems).toEqual([])
    const lean = (id: string) => declared(census, id)
    expect(lean("v:c.ts#ok")).toMatchObject({ lean: "lean-failed", leanReason: ["R.c.ts.ok is not in the built environment"] })
    expect(lean("v:a.ts#fine")).toMatchObject({ lean: "lean-failed", leanReason: ['audit: R/A.lean:7: forbidden Lean token "sorry"'] })
    expect(lean("v:b.ts#importer").lean).toBe("lean-blocked")
    expect(lean("v:a.ts#bad").lean).toBe("lean-checked")
    const nowhere = { ...passing, steps: passing.steps.map((s) => (s.step === "audit" ? { ...s, status: "fail", failures: [{ message: "check-lean-axioms R exited 1", lean: null, theorem: null, ts: [] }] } : s)) }
    expect(e2eCensus({ outcomes, report: nowhere, tsirModules, leanModules: built, header: {} }).problems).toEqual(["the audit failed with a finding located at no declaration: check-lean-axioms R exited 1"])
  })

  it("reports an inconsistency instead of a number: extract and verify disagree, a built module with an error", () => {
    const disagree = e2eCensus({ outcomes: outcomes.map((o) => (o.decl === "v:c.ts#ok" ? { ...o, status: "refused", codes: ["TSL-E103"] } : o)), report: report(rows, []), tsirModules, leanModules: leanModules.map((m) => ({ ...m, built: true })), header: {} })
    expect(disagree.problems).toEqual(["v:c.ts#ok: refused by extract, not by verify"])
    const contradiction = e2eCensus({ outcomes, report: report(rows, [failure("R/C.lean", 4, ["v:c.ts#ok"])]), tsirModules, leanModules, header: {} })
    expect(contradiction.problems).toEqual(["R.C: lake reports it built, verify reports 1 error(s) in it"])
    const nowhere = report(rows, [{ message: "lake: build failed", lean: null, theorem: null, ts: [] }])
    const failedButBuilt = e2eCensus({ outcomes, report: { ...nowhere, steps: nowhere.steps.map((s) => (s.step === "build" ? { ...s, detail: "lake build R: 1 error(s)" } : s)) }, tsirModules, leanModules: leanModules.map((m) => ({ ...m, built: true })), header: {} })
    expect(failedButBuilt.problems).toEqual(["verify reports the build failed (lake build R: 1 error(s)), lake reports every module built"])
  })
})

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

describe("measureE2e on a real project (T-P2-12)", () => {
  it("runs extract and verify --project, and every translated declaration of a clean project is lean-checked; byte-deterministic", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-census-e2e-"))
    scratch.push(dir)
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] }))
    writeFileSync(join(dir, "a.ts"), "export function twice(n: number): number {\n  return n * 2\n}\nexport type Pair = { readonly x: number; readonly y: number }\n")
    writeFileSync(join(dir, "b.ts"), 'import { twice } from "./a"\nexport function quad(n: number): number {\n  return twice(twice(n))\n}\nexport const broken = (n: number): number => { throw new Error(String(n)) }\n')
    const measure = () => measureE2e({ tsconfig: join(dir, "tsconfig.json"), cacheDir: join(dir, "cache"), namespace: "TsLeanCensusTest", header: { corpus: "test" } })
    const first = await measure()
    expect(first.problems).toEqual([])
    const census = present(first.census, "the census")
    expect(census.verify.verdict).toBe("pass")
    expect(census.declarations.map((d: { decl: string; extraction: string; lean: string }) => [d.decl, d.extraction, d.lean])).toEqual(
      census.declarations.map((d: { decl: string; extraction: string; translation: string }) => [d.decl, d.extraction, d.translation === "translated" ? "lean-checked" : "not-reached"]),
    )
    expect(census.summary.e2e).toBe(census.summary.values.translated)
    expect(census.summary.e2e).toBeGreaterThanOrEqual(2)
    expect(census.modules.map((m) => [m.source, m.leanStatus])).toEqual([["a.ts", "built"], ["b.ts", "built"]])
    const text = JSON.stringify(census)
    expect(text).not.toContain(dir)
    const second = await measure()
    expect(JSON.stringify(second.census)).toBe(text)
    expect(readFileSync(join(dir, "cache", "workspace", "lakefile.toml"), "utf8")).toContain("TsLeanCensusTest")
    // A verify run that writes no report (an internal error, a crash: exit 1)
    // must not be measured from the report an earlier run left in the cache.
    const { cliRun } = await import("../scripts/tsl-census-e2e.mjs")
    const crashing = (args: readonly string[]) => (args[0] === "verify" ? { status: 1, stdout: "", stderr: "ts-lean internal error: invalid tsl-report/0" } : cliRun(args))
    const stale = await measureE2e({ tsconfig: join(dir, "tsconfig.json"), cacheDir: join(dir, "cache"), namespace: "TsLeanCensusTest", header: { corpus: "test" }, runCli: crashing })
    expect(stale.census).toBeNull()
    expect(stale.problems).toEqual(["verify wrote no report (exit 1): ts-lean internal error: invalid tsl-report/0"])
    // An error of the translator itself (exit 4, T-P6-464) is no figure, though the report is written.
    const broken = (args: readonly string[]) => (args[0] === "verify" ? { status: 4, stdout: "", stderr: "ts-lean internal error: TSL-E599 v:a.ts#f: planted" } : cliRun(args))
    const none = await measureE2e({ tsconfig: join(dir, "tsconfig.json"), cacheDir: join(dir, "cache"), namespace: "TsLeanCensusTest", header: { corpus: "test" }, runCli: broken })
    expect(none).toMatchObject({ census: null, problems: ["verify met an error of ts-lean (exit 4): ts-lean internal error: TSL-E599 v:a.ts#f: planted"] })
  }, 900000)
})
