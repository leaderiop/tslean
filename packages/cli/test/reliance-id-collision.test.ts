import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "@ts-lean/front"
import type { ModuleSourceMap } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"
import { leanCorpusTranslation } from "../src/corpus.ts"
import { assembleReport, validateReport } from "../src/commands/verify.ts"
import type { ReportStep } from "../src/commands/verify.ts"

/* T-P6-78: a TSIR assumption id names its declaration without the module, so two modules that declare the same name
 * locate the same id. Each declaration row, each theorem and the register of the report must carry the reliance of
 * the module's own declaration (EL-COMP-013 §4). The project is really extracted and translated; only the Lean
 * introspection is a stand-in, so no Lean process runs. */

const A = [
  "export interface Rec { readonly x: number; readonly y: number }",
  "export function at(d: Date): number {",
  "  return d.getTime()",
  "}",
  "export function copy(r: Rec): Rec {",
  "  return { ...r }",
  "}",
  "//@ exact r",
  "export function keys(r: Rec): string[] {",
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
  "export function onlyA(d: Date): number {",
  "  return d.getTime()",
  "}",
  "",
].join("\n")
// The same names at other lines, and `at` calls another member: its own statement is not `a.ts`'s.
const B = `// b\n\n${A.replace("return d.getTime()", "return d.getUTCDay()").replaceAll("onlyA", "onlyB")}`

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

const located = (r: Report, decl: string): string[] => r.declarations.find((d) => d.id === decl)!.assumptions.filter((a) => !/^a:(realm\.|trust-)\d+$/.test(a))
const entry = (r: Report, id: string): Entry | undefined => r.assumptions.find((a) => a.id === id)

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "tsl-reliance-collision-"))
  mkdirSync(join(dir, "src"))
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
    compilerOptions: { strict: true, noUncheckedIndexedAccess: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", skipLibCheck: true, types: [], allowImportingTsExtensions: true },
    include: ["src/**/*.ts"],
  }))
  writeFileSync(join(dir, "src/a.ts"), A)
  writeFileSync(join(dir, "src/b.ts"), B)
  const { program, realmReliances } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const modules = program.modules as readonly TsirModule[]
  const { files, translation } = leanCorpusTranslation({ refused: [] }, [...modules], { root: "TsLeanCorpus", prefix: "" })
  const maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
  const lean = (id: string): string => maps.flatMap((m) => m.entries).find((e) => e.tsirId === id)!.lean
  const theorem = (name: string, decl: string) => ({ name, module: "TsLeanProofs.Probe", line: 1, axioms: ["propext"], about: [lean(decl)], statement: "p", hypotheses: [] })
  ctx = {
    root: dir, lakeRoot: dir, proofs: "TsLeanProofs",
    manifest: { goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: modules.map((m) => m.path), refused: [], typeSpans: [], errorDiagnostics: [], realmReliances },
    modules,
    leanModules: new Map([...translation.modules].map(([path, m]) => [path, m.lean])),
    maps,
    intro: {
      kernel: { ok: true, checked: 2, error: null },
      decls: modules.flatMap((m) => m.functions.map((f) => ({ lean: lean(f.id), present: true, deps: [], fault: false, opaques: [] }))),
      hypotheses: [],
      theorems: [theorem("TsLeanProofs.Probe.a_at", "v:src/a.ts#at"), theorem("TsLeanProofs.Probe.b_at", "v:src/b.ts#at")],
    },
  } as unknown as Context
  report = assembleReport(ctx, steps) as Report
}, 120_000)

afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true })
})

describe("located reliances of same-named declarations of two modules (T-P6-78)", () => {
  it("the front end locates the same id in both modules: the premise", () => {
    expect(ctx.manifest.realmReliances.filter((r) => r.id === "a:realm.7.at.1").map((r) => r.decl)).toEqual(["v:src/a.ts#at", "v:src/b.ts#at"])
    expect(validateReport(report)).toEqual([])
  })

  // A located realm.4 entry has no source (`assembleReport` clears it for every `realm` kind): its line is not checked.
  it.each([
    ["at", "a:realm.7.at.1", "realm-reliance", 3],
    ["copy", "a:realm.6.copy.1", "realm-reliance", 6],
    ["hour", "a:realm.8.hour.1", "realm-reliance", 16],
    ["keys", "a:exact.keys.r", "exact-boundary", 8],
    ["quote", "a:realm.4.quote", "realm", null],
  ])("`%s`: each module's row and register entry carry its own %s", (name, id, kind, line) => {
    for (const [module, offset] of [["src/a.ts", 0], ["src/b.ts", 2]] as const) {
      const decl = `v:${module}#${name}`
      const own = `${id}@${module}`
      expect(located(report, decl)).toEqual([own])
      expect(entry(report, own)).toMatchObject({ kind, level: "ASSUMED", scope: "declaration", modules: [module], decls: [decl], ...(line === null ? {} : { source: { file: `fixtures/${module}`, line: line + offset } }) })
    }
    expect(entry(report, id)).toBeUndefined()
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
    expect(entry(report, "a:realm.7")).toMatchObject({ kind: "realm", scope: "module", modules: ["src/a.ts", "src/b.ts"], decls: [], source: null })
  })

  it("a counted id (`a:cast.1`) carries no name: each row keeps it, and the entry lists both declarations", () => {
    for (const module of ["src/a.ts", "src/b.ts"]) expect(located(report, `v:${module}#cast`)).toEqual(["a:cast.1"])
    expect(entry(report, "a:cast.1")).toMatchObject({ kind: "cast", decls: ["v:src/a.ts#cast", "v:src/b.ts#cast"] })
  })

  it("the report does not depend on the module order", () => {
    const reversed = assembleReport({ ...ctx, modules: [...ctx.modules].reverse(), manifest: { ...ctx.manifest, realmReliances: [...ctx.manifest.realmReliances].reverse() } }, steps) as Report
    const named = (r: Report): unknown => ({ assumptions: r.assumptions.filter((a) => a.id !== "a:cast.1"), declarations: r.declarations, theorems: r.theorems })
    expect(named(reversed)).toEqual(named(report))
  })
})
