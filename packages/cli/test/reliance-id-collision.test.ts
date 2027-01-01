import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "@ts-lean/front"
import type { ModuleSourceMap } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"
import { leanCorpusTranslation } from "../src/pipeline/translation.ts"
import { assembleReport, validateReport } from "../src/commands/verify.ts"
import type { ReportStep } from "../src/commands/verify.ts"

/* T-P6-78: a TSIR assumption id names its declaration without the module, so two modules that declare the same name
 * locate the same id. Each declaration row, each theorem and the register of the report must carry the reliance of
 * the module's own declaration (EL-COMP-013 §4). The project is really extracted and translated; only the Lean
 * introspection is a stand-in, so no Lean process runs. T-P6-79: the same holds of the ids the lowering counts per
 * module (`a:cast.1`), and only a module-wide entry (`a:realm.<n>`) has no source. */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..")

const A = [
  'import { Effect } from "effect"',
  "export interface Rec { readonly x: number; readonly y: number }",
  "export function at(d: Date): number {",
  "  return d.getTime()",
  "}",
  "export function copy(r: Rec): Rec {",
  "  return { ...r }",
  "}",
  "//@ exact r",
  "export function keys(r: { readonly x: number }): string[] {",
  "  return Object.keys(r)",
  "}",
  "export async function quote(n: number): Promise<number> {",
  "  return n",
  "}",
  "export function hour(ms: number): number {",
  "  return new Date(ms).getHours()",
  "}",
  "export function cast(xs: number[], i: number): number {",
  "  return xs[i] as number",
  "}",
  "export function first(xs: readonly number[]): number {",
  "  return xs[0]!",
  "}",
  "export const eff = (n: number): Effect.Effect<number> => Effect.succeed(n)",
  "//@ requires xs[0]! > 0",
  "export function sp(xs: readonly number[]): number {",
  "  return xs.length",
  "}",
  "export function onlyA(d: Date): number {",
  "  return d.getTime()",
  "}",
  "",
].join("\n")
// The same names at other lines, and `at` calls another member: its own statement is not `a.ts`'s.
const B = `// b\n\n${A.replace("return d.getTime()", "return d.getUTCDay()").replaceAll("onlyA", "onlyB")}`
// A function at offset 0, where the front end puts the span of a module-wide assumption.
const C = "export function zero(n: number): number {\n  return n\n}\nexport function other(n: number): number {\n  return n\n}\n"

type Entry = { id: string; kind: string; level: string; statement: string; scope: string; modules: string[]; decls: string[]; source: { file: string; line: number } | null }
type Report = {
  declarations: { id: string; assumptions: string[] }[]
  assumptions: Entry[]
  theorems: { name: string; assumptions: string[] }[]
}
type Context = Parameters<typeof assembleReport>[0]

const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((s) => ({ step: s, status: "pass", detail: "", failures: [] }))
let dir = ""
let ctx: Context
let report: Report

/** `cast` reads under a key that only its type says to be a number, so each user of a built-in rests on the entry of the program for that too (T-P6-574). */
const UNSHOWN = "a:realm.1.unshown"
/** One entry of every module (T-P6-521). The one of a package, `a:unread-code.<package>.1`, would stay. */
const DEBUGGER = "a:unread-code.debugger"
const located = (r: Report, decl: string): string[] => r.declarations.find((d) => d.id === decl)!.assumptions.filter((a) => !/^(a:(realm\.|trust-|declared-types\.|installed-effect\.)\d+|c:callers)$/.test(a) && a !== UNSHOWN && a !== DEBUGGER)
const entry = (r: Report, id: string): Entry | undefined => r.assumptions.find((a) => a.id === id)

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "tsl-reliance-collision-"))
  mkdirSync(join(dir, "src"))
  // Without it Node takes the files for CommonJS where no directory above says otherwise, and each declaration gets one more entry.
  writeFileSync(join(dir, "package.json"), '{ "type": "module" }')
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
    compilerOptions: { strict: true, noUncheckedIndexedAccess: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", skipLibCheck: true, types: [], allowImportingTsExtensions: true },
    include: ["src/**/*.ts"],
  }))
  mkdirSync(join(dir, "node_modules"))
  symlinkSync(join(ROOT, "node_modules/effect"), join(dir, "node_modules/effect"))
  writeFileSync(join(dir, "src/a.ts"), A)
  writeFileSync(join(dir, "src/b.ts"), B)
  writeFileSync(join(dir, "src/c.ts"), C)
  const { program, realmReliances, declaredTypes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const modules = program.modules as readonly TsirModule[]
  const { files, translation } = leanCorpusTranslation({ refused: [] }, [...modules], { root: "TsLeanCorpus", prefix: "" })
  const maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
  const lean = (id: string): string => maps.flatMap((m) => m.entries).find((e) => e.tsirId === id)!.lean
  const theorem = (name: string, decl: string) => ({ name, module: "TsLeanProofs.Probe", line: 1, axioms: ["propext"], about: [lean(decl)], statement: "p", hypotheses: [], reaches: [], equates: false, hides: [] })
  ctx = {
    root: dir, lakeRoot: dir, proofBase: dir, proofBuild: null, proofs: "TsLeanProofs",
    manifest: { goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: modules.map((m) => m.path), refused: [], typeSpans: [], errorDiagnostics: [], realmReliances, declaredTypes },
    modules,
    leanModules: new Map([...translation.modules].map(([path, m]) => [path, m.lean])),
    maps,
    intro: {
      kernel: { ok: true, checked: 2, error: null },
      decls: modules.flatMap((m) => m.functions.map((f) => ({ lean: lean(f.id), present: true, deps: [], stops: { reasons: [], operations: [], given: [], later: false }, opaques: [] }))),
      hypotheses: [],
      theorems: [theorem("TsLeanProofs.Probe.a_at", "v:src/a.ts#at"), theorem("TsLeanProofs.Probe.b_at", "v:src/b.ts#at")],
    },
  } as unknown as Context
  report = assembleReport(ctx, steps) as Report
}, 120_000)

afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true })
})

describe("located reliances of same-named declarations of two modules (T-P6-78, T-P6-79)", () => {
  it("the front end locates the same id in both modules: the premise", () => {
    expect(ctx.manifest.realmReliances.filter((r) => r.id === "a:realm.7.at.1").map((r) => r.decl)).toEqual(["v:src/a.ts#at", "v:src/b.ts#at"])
    expect(validateReport(report)).toEqual([])
  })

  // The line in `a.ts`; `b.ts` is `a.ts` two lines down.
  it.each([
    ["at", "a:realm.7.at.1", "realm-reliance", 4],
    ["copy", "a:realm.6.copy.1", "realm-reliance", 7],
    ["hour", "a:realm.8.hour.1", "realm-reliance", 17],
    ["keys", "a:exact.keys.r", "exact-boundary", 9],
    ["quote", "a:realm.4.quote", "realm", 13],
    ["cast", "a:cast.1", "cast", 20],
    ["first", "a:nonNull.2", "nonNull", 23],
    ["eff", "a:effect.sequential.eff", "realm", 25],
    ["sp", "a:spec.sp.requires0.nonNull.1", "nonNull", 26],
  ])("`%s`: each module's row and register entry carry its own %s", (name, id, kind, line) => {
    for (const [module, offset] of [["src/a.ts", 0], ["src/b.ts", 2]] as const) {
      const decl = `v:${module}#${name}`
      const own = `${id}@${module}`
      expect(located(report, decl)).toEqual([own])
      expect(entry(report, own)).toMatchObject({ kind, level: "ASSUMED", scope: "declaration", modules: [module], decls: [decl], source: { file: `fixtures/${module}`, line: line + offset } })
    }
    expect(entry(report, id)).toBeUndefined()
  })

  it("the entry for writes that are not shown is one of the program, and says of each module's declaration what that one uses (T-P6-574)", () => {
    const shared = entry(report, UNSHOWN)! as Entry & { readonly uses: readonly { readonly decl: string; readonly what: string }[] }
    expect(shared).toMatchObject({ kind: "realm", level: "ASSUMED", modules: ["src/a.ts", "src/b.ts"] })
    expect(report.assumptions.filter((a) => a.id.includes("unshown"))).toEqual([shared])
    for (const [module, line] of [["src/a.ts", 4], ["src/b.ts", 6]] as const) {
      const decl = `v:${module}#at`
      expect(report.declarations.find((d) => d.id === decl)!.assumptions).toContain(UNSHOWN)
      expect(shared.uses.filter((use) => use.decl === decl).map(({ what }) => what)).toEqual([expect.stringContaining(`${decl} uses a built-in in line ${line}, `)])
    }
  })

  it("the statement of an entry is its own declaration's", () => {
    expect(entry(report, "a:realm.7.at.1@src/a.ts")!.statement).toContain("getTime")
    expect(entry(report, "a:realm.7.at.1@src/b.ts")!.statement).toContain("getUTCDay")
  })

  it("a theorem rests on the reliance of the declaration it is about, and not on the other module's", () => {
    const rests = (name: string): string[] => report.theorems.find((t) => t.name === `TsLeanProofs.Probe.${name}`)!.assumptions.filter((a) => a.startsWith("a:realm.7."))
    expect(rests("a_at")).toEqual(["a:realm.7.at.1@src/a.ts"])
    expect(rests("b_at")).toEqual(["a:realm.7.at.1@src/b.ts"])
  })

  it("an id one module carries is the TSIR's, unqualified", () => {
    expect(located(report, "v:src/a.ts#onlyA")).toEqual(["a:realm.7.onlyA.1"])
    expect(located(report, "v:src/b.ts#onlyB")).toEqual(["a:realm.7.onlyB.1"])
    expect(entry(report, "a:realm.7.onlyB.1")).toMatchObject({ modules: ["src/b.ts"], decls: ["v:src/b.ts#onlyB"] })
  })

  it("a module-wide realm assumption stays one entry of every module", () => {
    expect(entry(report, "a:realm.7")).toMatchObject({ kind: "realm", scope: "module", modules: ["src/a.ts", "src/b.ts", "src/c.ts"], decls: [], source: null })
    for (const name of ["zero", "other"]) expect(report.declarations.find((d) => d.id === `v:src/c.ts#${name}`)!.assumptions).toContain("a:realm.7")
  })

  it("the report says once, for every module, that the program runs in Node (T-P6-514)", () => {
    expect(report.assumptions.filter((a) => a.statement.includes("the program runs in Node"))).toEqual([entry(report, "a:realm.10")])
    expect(entry(report, "a:realm.10")).toMatchObject({ kind: "realm", level: "ASSUMED", scope: "module", modules: ["src/a.ts", "src/b.ts", "src/c.ts"], decls: [], source: null })
    for (const { id, assumptions } of report.declarations) expect(assumptions, id).toContain("a:realm.10")
  })

  it("the report does not depend on the module order", () => {
    const reversed = assembleReport({ ...ctx, modules: [...ctx.modules].reverse(), manifest: { ...ctx.manifest, realmReliances: [...ctx.manifest.realmReliances].reverse() } }, steps) as Report
    expect(reversed.assumptions).toEqual(report.assumptions)
    expect(reversed.declarations).toEqual(report.declarations)
    expect(reversed.theorems).toEqual(report.theorems)
  })
})
