import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { ModuleSourceMap } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"
import { assembleReport, validateReport, type ReportStep } from "../src/commands/verify.ts"
import { leanCorpusTranslation } from "../src/pipeline/translation.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-P6-101 (EL-COMP-013 §4): an assumption counted per module (`a:cast.<n>`, `a:trust-<n>`) belongs to the declaration
 * whose TSIR holds its node, and, when no node names it, to every declaration of the smallest span around it. The
 * project's TSIR is the front end's, recorded (T-P6-370), and it is really translated; only the Lean introspection is a stand-in, so no Lean process runs. */

const SOURCE = [
  // Two instances of one generic, at one span.
  "export function pair<T>(x: T, n: number): T { const m = x as T; const k = [n][0]!; return k > 0 ? m : x }",
  "export const p1 = (n: number): number => pair(1, n)",
  'export const p2 = (n: number): string => pair("a", n)',
  // Three names of one statement, at one span.
  "export const xs: readonly number[] = [1], ca: number = [1][0]!, cb: number = [2][0]!",
  // A kind no node names, in two instances.
  "export function same<T>(x: T): T {",
  "  // @ts-ignore",
  "  return x",
  "}",
  "export const s1 = (): number => same(1)",
  'export const s2 = (): string => same("a")',
  // The function's span is inside the statement's, which is `beside`'s.
  "export const within = (b: boolean): boolean => {",
  "  // @ts-ignore",
  "  return b",
  "}, beside: number = 2",
  // `gone` is refused, so no node of the program names its `!`.
  "export const r0: number = 0, r1: number = 1, gone: number = [3][0]! + Math.random()",
  "//@ requires (x as number) > 0",
  "//@ ensures __result === [x][0]!",
  "export function specified(x: number): number { return x }",
  // A reliance of the manifest, in two instances.
  "export function time<T>(x: T, d: Date): T { return d.getTime() > 0 ? x : x }",
  "export const t1 = (d: Date): number => time(1, d)",
  'export const t2 = (d: Date): string => time("a", d)',
  // A string that spells an id is no node that names it.
  'export const text = (): string => "a:cast.1"',
  "// @ts-ignore",
  "",
].join("\n")
const LINE = { pair: 1, statement: 4, same: 6, within: 12, gone: 15, requires: 16, ensures: 17, outside: 23 }

type Entry = { id: string; kind: string; scope: string; statement: string; decls: string[]; source: { line: number; column: number } | null }
type Report = {
  declarations: { id: string; assumptions: string[] }[]
  assumptions: Entry[]
  theorems: { name: string; assumptions: string[] }[]
}
const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((step) => ({ step, status: "pass", detail: "", failures: [] }))
const FILE = "src/input.ts"
const id = (name: string): string => `v:${FILE}#${name}`
const NUM = "pair__lit(1)"
const STR = 'pair__lit("a")'
let dir = ""
let ctx: Parameters<typeof assembleReport>[0]
let report: Report

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "tsl-counted-owner-"))
  mkdirSync(join(dir, "src"))
  writeFileSync(join(dir, FILE), SOURCE)
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
    compilerOptions: { strict: true, noUncheckedIndexedAccess: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", skipLibCheck: true, types: [] },
    include: ["src/**/*.ts"],
  }))
  const { program, realmReliances } = await recorded(join(dir, "tsconfig.json"), { root: dir })
  const modules = program.modules as readonly TsirModule[]
  const { files, translation } = leanCorpusTranslation({ refused: [] }, [...modules], { root: "TsLeanCorpus", prefix: "" })
  const maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
  const lean = (name: string): string => maps.flatMap((m) => m.entries).find((e) => e.tsirId === id(name))!.lean
  const names = modules.flatMap((m) => [...m.functions, ...m.constants].map((d) => d.name))
  ctx = {
    root: dir, lakeRoot: dir, proofBase: dir, proofBuild: null, proofs: "TsLeanProofs",
    manifest: { goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: modules.map((m) => m.path), refused: [], typeSpans: [], errorDiagnostics: [], realmReliances },
    modules,
    leanModules: new Map([...translation.modules].map(([path, m]) => [path, m.lean])),
    maps,
    intro: {
      kernel: { ok: true, checked: names.length, error: null },
      decls: names.map((name) => ({ lean: lean(name), present: true, deps: name === "p1" ? [lean(NUM)] : [], opaques: [], stops: { reasons: [], operations: [], given: [], later: false } })),
      hypotheses: [],
      theorems: names.map((name) => ({ name: `T.${name}`, module: "TsLeanProofs.Probe", line: 1, axioms: ["propext"], about: [lean(name)], statement: "p", reaches: [], equates: false, hides: [], full: null, hypotheses: [] })),
    },
  } as unknown as Parameters<typeof assembleReport>[0]
  report = assembleReport(ctx, steps) as Report
}, 120_000)
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const at = (line: number, kind: string): Entry[] => report.assumptions.filter((a) => a.source?.line === line && a.kind === kind)
const entryOf = (a: string): Entry => report.assumptions.find((e) => e.id === a)!
const kindOf = (a: string): string => entryOf(a).kind
const row = (name: string): readonly string[] => report.declarations.find((d) => d.id === id(name))!.assumptions
/** The casts, assertions, inputs and suppressions of declarations, not of the module, among some entries. */
const counted = (assumptions: readonly string[]): readonly string[] => assumptions.filter((a) => entryOf(a).scope === "declaration" && ["cast", "nonNull", "numberInput", "tsIgnore"].includes(kindOf(a)))
/** The declarations whose row lists the entry. */
const listedBy = (entry: Entry): readonly string[] => report.declarations.filter((d) => d.assumptions.includes(entry.id)).map((d) => d.id).sort()

describe("the declaration a counted assumption was recorded in (T-P6-101)", () => {
  it("each instance of a generic has its own cast and its own non-null assertion", () => {
    for (const kind of ["cast", "nonNull"]) {
      const entries = at(LINE.pair, kind)
      expect(entries.map((e) => e.decls.length), kind).toEqual([1, 1])
      expect(entries.flatMap((e) => e.decls).sort(), kind).toEqual([id(STR), id(NUM)])
      for (const e of entries) expect(listedBy(e), e.id).toEqual(e.decls)
    }
  })

  it("the number input of an instance, which no node names, is every instance's", () => {
    const entries = at(LINE.pair, "numberInput")
    expect(entries).toHaveLength(2)
    for (const e of entries) {
      expect(e.scope).toBe("declaration")
      expect(e.decls).toEqual([id(STR), id(NUM)])
      expect(listedBy(e)).toEqual(e.decls)
    }
    // With the cast and the assertion of the one instance: no entry of its sibling's.
    expect(counted(row(NUM)).map(kindOf).sort()).toEqual(["cast", "nonNull", "numberInput", "numberInput"])
    expect(counted(row(STR)).map(kindOf).sort()).toEqual(["cast", "nonNull", "numberInput", "numberInput"])
  })

  it("each name of a `const` statement has its own assertion, and a name without one has none", () => {
    const column = (text: string): number => SOURCE.split("\n")[LINE.statement - 1]!.indexOf(text) + 1
    const entries = at(LINE.statement, "nonNull")
    expect(entries.map((e) => [e.source!.column, e.decls])).toEqual([[column("[1][0]!"), [id("ca")]], [column("[2][0]!"), [id("cb")]]])
    expect(counted(row("ca"))).toEqual([entries[0]!.id])
    expect(counted(row("cb"))).toEqual([entries[1]!.id])
    expect(counted(row("xs"))).toEqual([])
  })

  it("a suppression comment in a generic is every instance's, and one in a function is not that of the statement around it", () => {
    expect(at(LINE.same, "tsIgnore").map((e) => e.decls)).toEqual([[id('same__lit("a")'), id("same__lit(1)")]])
    expect(at(LINE.within, "tsIgnore").map((e) => e.decls)).toEqual([[id("within")]])
    expect(counted(row("beside"))).toEqual([])
  })

  it("an assertion of a refused declaration, whose node is gone, is every surviving name's of its statement", () => {
    expect(report.declarations.map((d) => d.id)).not.toContain(id("gone"))
    const entries = at(LINE.gone, "nonNull")
    expect(entries.map((e) => e.decls)).toEqual([[id("r0"), id("r1")]])
    expect(listedBy(entries[0]!)).toEqual([id("r0"), id("r1")])
  })

  it("an assertion in a `//@` line, outside the span of its function, is the function's", () => {
    expect(at(LINE.requires, "cast").map((e) => e.decls)).toEqual([[id("specified")]])
    expect(at(LINE.ensures, "nonNull").map((e) => e.decls)).toEqual([[id("specified")]])
  })

  it("a node two declarations hold is an entry of both", () => {
    const shared = ctx.modules.map((m): TsirModule => ({ ...m, constants: m.constants.map((c) => (c.name === "xs" ? { ...c, value: m.constants.find((d) => d.name === "ca")!.value } : c)) }))
    const entries = (assembleReport({ ...ctx, modules: shared }, steps) as Report).assumptions.filter((a) => a.source?.line === LINE.statement && a.kind === "nonNull")
    expect(entries.map((e) => e.decls)).toEqual([[id("ca"), id("xs")], [id("cb")]])
  })

  it("a reliance the manifest gives to one instance is not its sibling's", () => {
    const reliances = (name: string): readonly string[] => row(name).filter((a) => kindOf(a) === "realm-reliance")
    for (const name of ["time__lit(1)", 'time__lit("a")']) {
      expect(reliances(name)).toEqual([`a:realm.7.${name}.1`])
      expect(entryOf(`a:realm.7.${name}.1`).decls).toEqual([id(name)])
    }
  })

  it("an assumption in no declaration is the module's: every row lists it", () => {
    const [entry] = at(LINE.outside, "tsIgnore")
    expect(entry).toMatchObject({ scope: "module", decls: [] })
    expect(listedBy(entry!)).toEqual(report.declarations.map((d) => d.id).sort())
  })

  it("a string that spells an assumption's id holds none", () => {
    expect(entryOf("a:cast.1").decls).toHaveLength(1)
    expect(counted(row("text"))).toEqual([])
  })

  it("a theorem lists the entries of the declaration it is about, and of the instance that one calls", () => {
    const theorem = (name: string): readonly string[] => counted(report.theorems.find((t) => t.name === `T.${name}`)!.assumptions)
    for (const name of [NUM, STR, "ca", "cb", "specified"]) expect(theorem(name), name).toEqual(counted(row(name)))
    expect(theorem("p1")).toEqual([...new Set([...counted(row("p1")), ...counted(row(NUM))])].sort())
    expect(theorem("p1").map(kindOf)).toContain("cast")
    expect(validateReport(report)).toEqual([])
  })
})

it("what an import means for Node is one entry of every module, and each declaration rests on it (T-P6-546)", () => {
  const files = { id: "a:files.1", k: "external", span: { file: FILE, start: 0, end: 0, line: 1, column: 1 }, note: "the files" }
  const [module] = ctx.modules
  const modules = [{ ...module!, assumptions: [...module!.assumptions, files] }, { ...module!, path: "src/other.ts", functions: [], constants: [], types: [], assumptions: [files] }] as unknown as typeof ctx.modules
  const withFiles = assembleReport({ ...ctx, modules }, steps) as Report
  expect(withFiles.assumptions.filter((entry) => entry.id.startsWith("a:files"))).toEqual([expect.objectContaining({ id: "a:files.1", kind: "external", scope: "module", statement: "the files", decls: [], source: null, modules: [FILE, "src/other.ts"] })])
  expect(withFiles.declarations.filter(({ assumptions }) => !assumptions.includes("a:files.1"))).toEqual([])
  expect(validateReport(withFiles)).toEqual([])
})

it("a file without import and export that is taken as a module is one entry, of the modules that carry it (T-P6-687)", () => {
  const alone = { id: "a:script-files.1", k: "external", span: { file: FILE, start: 0, end: 0, line: 1, column: 1 }, note: "alone" }
  const [module] = ctx.modules
  const other = (path: string, assumptions: readonly object[]): object => ({ ...module!, path, functions: [], constants: [], types: [], assumptions })
  const modules = [{ ...module!, assumptions: [...module!.assumptions, alone] }, other("src/other.ts", [alone]), other("src/module.ts", [])] as unknown as typeof ctx.modules
  const report = assembleReport({ ...ctx, modules }, steps) as Report
  expect(report.assumptions.filter(({ id }) => id.startsWith("a:script-files"))).toEqual([expect.objectContaining({ id: "a:script-files.1", scope: "module", statement: "alone", modules: [FILE, "src/other.ts"].sort() })])
  expect(report.declarations.filter(({ assumptions }) => !assumptions.includes("a:script-files.1"))).toEqual([])
  expect(validateReport(report)).toEqual([])
})
