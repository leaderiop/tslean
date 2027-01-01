import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { ModuleSourceMap } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"
import { familyOf } from "../src/assumption-families.ts"
import { leanCorpusTranslation } from "../src/pipeline/translation.ts"
import { assembleReport, validateReport } from "../src/commands/verify.ts"
import type { ReportStep } from "../src/commands/verify.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-FLOW-16 (CCR-EL-225), Deliverable 4: `x as T` over an option lowers to the total unwrap of `x!`, and that does
 * not make the value a proven one. The report of a function that uses the cast lists the cast's ASSUMED register
 * entry (id, kind, source span), a theorem about that function rests on it, and `validateReport` rejects the entry
 * at any level above ASSUMED. The register is assembled by the real `assembleReport` (the path `ts-lean verify`
 * takes) over the module as the front end gives it (recorded, T-P6-370), really translated; the pattern is the register block of `verify.test.ts`. */

/** What the entry of a cast says since T-P6-311. That of a predicate has the kind `cast` too, and the note on `as const` the same family: neither says this. */
const CAST = "the value is assumed to be of the type that the `as` here gives it: nothing checks it, neither the compiler nor the program when it runs"

const SOURCE = [
  "export function okAt(xs: number[], i: number): number {",
  "  return xs[i] as number",
  "}",
  "export function plain(n: number): number {",
  "  return n + 1",
  "}",
  // T-FLOW-23: the angle spelling of `okAt`'s cast is the same `cast` assumption.
  "export function angle(xs: number[], i: number): number {",
  "  return <number>xs[i]",
  "}",
  // T-FLOW-24: a union-arm cast (variant narrowing by assertion) is the same `cast` assumption, the projection's.
  "export interface Circle { readonly _tag: \"Circle\"; readonly r: number }",
  "export interface Square { readonly _tag: \"Square\"; readonly s: number }",
  "export type Shape = Circle | Square",
  "export function radius(s: Shape): number {",
  "  return (s as Circle).r",
  "}",
  // T-P6-592: for a circle of radius 0 the predicate says `Square`, and Node goes on with a value that has no `s`.
  "const isSquare = (s: Shape): s is Square => !(s._tag === \"Circle\" && s.r > 0)",
  "export function side(s: Shape): number {",
  "  return isSquare(s) ? s.s : 0",
  "}",
  "",
].join("\n")

type Report = {
  verdict: string
  declarations: { id: string; assumptions: string[]; translation: { status: string } }[]
  assumptions: { id: string; kind: string; level: string; decls: string[]; source: { file: string; line: number; column: number } | null; statement: string }[]
  theorems: { name: string; status: string; assumptions: string[]; about: string[] }[]
}

let dir = ""
let mod: TsirModule
let report: Report
let ctx: Parameters<typeof assembleReport>[0]
const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((s) => ({ step: s, status: "pass", detail: "", failures: [] }))

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "tsl-cast-report-"))
  mkdirSync(join(dir, "src"))
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
    compilerOptions: { strict: true, noUncheckedIndexedAccess: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", skipLibCheck: true, types: [], allowImportingTsExtensions: true },
    include: ["src/**/*.ts"],
  }))
  writeFileSync(join(dir, "src/probe.ts"), SOURCE)
  const { program } = await recorded(join(dir, "tsconfig.json"), { root: dir })
  mod = program.modules.find((m) => m.path === "src/probe.ts") as TsirModule
  const { files, translation } = leanCorpusTranslation({ refused: [] }, [mod], { root: "TsLeanCorpus", prefix: "" })
  const maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
  const lean = (name: string): string => maps[0]!.entries.find((e) => e.tsirId === `v:src/probe.ts#${name}`)!.lean
  ctx = {
    root: dir, lakeRoot: dir, proofBase: dir, proofBuild: null, proofs: "TsLeanProofs",
    manifest: { goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: ["src/probe.ts"], refused: [], typeSpans: [], errorDiagnostics: [], realmReliances: [] },
    modules: [mod],
    leanModules: new Map([...translation.modules].map(([path, m]) => [path, m.lean])),
    maps,
    intro: {
      kernel: { ok: true, checked: 2, error: null },
      decls: ["okAt", "plain", "angle", "radius", "isSquare", "side"].map((n) => ({ lean: lean(n), present: true, deps: n === "side" ? [lean("isSquare")] : [], opaques: [], stops: { reasons: [], operations: [], given: [], later: false } })),
      hypotheses: [],
      theorems: [
        { name: "TsLeanProofs.Probe.okAt_total", module: "TsLeanProofs.Probe", line: 1, axioms: ["propext"], about: [lean("okAt")], statement: "okAt = okAt", reaches: [], equates: false, hides: [], full: null, hypotheses: [] },
        { name: "TsLeanProofs.Probe.plain_total", module: "TsLeanProofs.Probe", line: 5, axioms: ["propext"], about: [lean("plain")], statement: "plain = plain", reaches: [], equates: false, hides: [], full: null, hypotheses: [] },
        { name: "TsLeanProofs.Probe.angle_total", module: "TsLeanProofs.Probe", line: 9, axioms: ["propext"], about: [lean("angle")], statement: "angle = angle", reaches: [], equates: false, hides: [], full: null, hypotheses: [] },
        { name: "TsLeanProofs.Probe.radius_total", module: "TsLeanProofs.Probe", line: 13, axioms: ["propext"], about: [lean("radius")], statement: "radius = radius", reaches: [], equates: false, hides: [], full: null, hypotheses: [] },
        { name: "TsLeanProofs.Probe.side_total", module: "TsLeanProofs.Probe", line: 17, axioms: ["propext"], about: [lean("side")], statement: "side = side", reaches: [], equates: false, hides: [], full: null, hypotheses: [] },
      ],
    },
  } as unknown as Parameters<typeof assembleReport>[0]
  report = assembleReport(ctx, steps) as Report
}, 120_000)

afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true })
})

describe("the cast over an option is an ASSUMED register entry, never a proven one (T-FLOW-16)", () => {
  it("the function that uses the cast is translated (no longer refused TSL-E512) and the report is valid", () => {
    expect(validateReport(report)).toEqual([])
    expect(report.declarations.find((d) => d.id === "v:src/probe.ts#okAt")!.translation.status).toBe("translated")
  })

  it("lists the cast's assumption, ASSUMED, with its id, kind and the span of the `as` expression", () => {
    const okAt = report.declarations.find((d) => d.id === "v:src/probe.ts#okAt")!
    const castIds = okAt.assumptions.filter((a) => a.startsWith("a:cast."))
    expect(castIds).toHaveLength(1)
    const entry = report.assumptions.find((a) => a.id === castIds[0])!
    expect(entry).toMatchObject({ kind: "cast", level: "ASSUMED", decls: ["v:src/probe.ts#okAt"] })
    // The span is the `xs[i] as number` expression on line 2.
    expect(entry.source).toMatchObject({ line: 2 })
    expect([familyOf(entry.id, entry.kind)?.name, entry.statement]).toEqual(["cast", CAST])
    // A function without a cast has none.
    expect(report.declarations.find((d) => d.id === "v:src/probe.ts#plain")!.assumptions.some((a) => a.startsWith("a:cast."))).toBe(false)
  })

  it("a theorem about the function rests on the cast; a theorem about the other function does not", () => {
    const castId = report.declarations.find((d) => d.id === "v:src/probe.ts#okAt")!.assumptions.find((a) => a.startsWith("a:cast."))!
    expect(report.theorems.find((t) => t.name === "TsLeanProofs.Probe.okAt_total")!.assumptions).toContain(castId)
    expect(report.theorems.find((t) => t.name === "TsLeanProofs.Probe.plain_total")!.assumptions.some((a) => a.startsWith("a:cast."))).toBe(false)
  })

  it("`<number>xs[i]` is translated and lists its own cast ASSUMED, at the assertion's span, and its theorem rests on it (T-FLOW-23)", () => {
    const angle = report.declarations.find((d) => d.id === "v:src/probe.ts#angle")!
    expect(angle.translation.status).toBe("translated")
    const castIds = angle.assumptions.filter((a) => a.startsWith("a:cast."))
    expect(castIds).toHaveLength(1)
    const entry = report.assumptions.find((a) => a.id === castIds[0])!
    expect(entry).toMatchObject({ kind: "cast", level: "ASSUMED", decls: ["v:src/probe.ts#angle"] })
    // The span is the `<number>xs[i]` expression on line 8; the entry is not `okAt`'s.
    expect(entry.source).toMatchObject({ line: 8 })
    expect([familyOf(entry.id, entry.kind)?.name, entry.statement]).toEqual(["cast", CAST])
    expect(report.declarations.find((d) => d.id === "v:src/probe.ts#okAt")!.assumptions).not.toContain(castIds[0])
    expect(report.theorems.find((t) => t.name === "TsLeanProofs.Probe.angle_total")!.assumptions).toContain(castIds[0])
  })

  it("`(s as Circle).r` (a union-arm projection, T-FLOW-24) is translated and lists its own cast ASSUMED, at the assertion's span, and its theorem rests on it", () => {
    const radius = report.declarations.find((d) => d.id === "v:src/probe.ts#radius")!
    expect(radius.translation.status).toBe("translated")
    const castIds = radius.assumptions.filter((a) => a.startsWith("a:cast."))
    expect(castIds).toHaveLength(1)
    const entry = report.assumptions.find((a) => a.id === castIds[0])!
    expect(entry).toMatchObject({ kind: "cast", level: "ASSUMED", decls: ["v:src/probe.ts#radius"] })
    // The span is the `s as Circle` expression on line 14.
    expect(entry.source).toMatchObject({ line: 14 })
    expect([familyOf(entry.id, entry.kind)?.name, entry.statement]).toEqual(["cast", CAST])
    expect(report.theorems.find((t) => t.name === "TsLeanProofs.Probe.radius_total")!.assumptions).toContain(castIds[0])
    for (const level of ["PROVEN", "TESTED"]) {
      const overstated = JSON.parse(JSON.stringify(report)) as Report
      overstated.assumptions.find((a) => a.id === castIds[0])!.level = level
      expect(validateReport(overstated).join("\n"), level).toMatch(/level is not ASSUMED/)
    }
  })

  it("a theorem about a function that asks a type predicate rests on it: the entry has the text and the place, and is of the function that says it (T-P6-592)", () => {
    const entry = report.assumptions.find((a) => a.id === "a:predicate.1")!
    expect(entry).toMatchObject({ kind: "cast", level: "ASSUMED", decls: ["v:src/probe.ts#isSquare"], source: { line: 16 } })
    expect(entry.statement).toContain("`s is Square`")
    expect(report.theorems.find((t) => t.name === "TsLeanProofs.Probe.side_total")!.assumptions).toContain(entry.id)
    expect(report.theorems.find((t) => t.name === "TsLeanProofs.Probe.radius_total")!.assumptions).not.toContain(entry.id)
  })

  it("the validator rejects the cast's entry at any level above ASSUMED, and a theorem naming a cast that is not in the register", () => {
    const castId = report.declarations.find((d) => d.id === "v:src/probe.ts#okAt")!.assumptions.find((a) => a.startsWith("a:cast."))!
    for (const level of ["PROVEN", "TESTED"]) {
      const overstated = JSON.parse(JSON.stringify(report)) as Report
      overstated.assumptions.find((a) => a.id === castId)!.level = level
      expect(validateReport(overstated).join("\n"), level).toMatch(/level is not ASSUMED/)
    }
    const dropped = JSON.parse(JSON.stringify(report)) as Report
    dropped.assumptions = dropped.assumptions.filter((a) => a.id !== castId)
    expect(validateReport(dropped).join("\n")).toMatch(/not in the register/)
  })
})
