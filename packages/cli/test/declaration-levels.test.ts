import { readFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { validateReport } from "../src/commands/verify.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { LEVELS, levelCounts, levelLines, levelsOf, type DeclarationLevel, type LevelRow } from "../src/levels.ts"
import { REPO, removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-318 (EL-COMP-013 §2.4): a level says no more than what is below it holds, and each row says what stops the next one. */

removeScratch()

type Row = LevelRow & { readonly level: DeclarationLevel }

/** A row at L5; each case takes one thing away. */
const PROVED: LevelRow = {
  id: "v:a.ts#f", kind: "function", extraction: { status: "extracted", codes: [] }, translation: { status: "translated", codes: [] }, build: "built",
  modelFault: "none", stops: [], node: { compared: "itself", by: null, reason: null }, opaques: [], deps: [], theorems: [{ status: "UNPROVEN" }, { status: "PROVEN" }],
}
const TO_FIXED = { operation: "Number.toFixed", through: null, line: 6, reasons: ["nonIntegral", "outside"] } as const
const levelOf = (over: Partial<LevelRow>, ...others: readonly LevelRow[]): DeclarationLevel => levelsOf([{ ...PROVED, ...over }, ...others]).get(PROVED.id)!

describe("one rule for the levels", () => {
  it.each<[string, Partial<LevelRow>, string, string | null]>([
    ["everything holds", {}, "L5", null],
    ["no theorem", { theorems: [] }, "L4", "no theorem about it is PROVEN"],
    ["a theorem under a condition", { theorems: [{ status: "CONDITIONAL" }] }, "L4", "no theorem about it is PROVEN"],
    ["it may stop, whatever is proven", { modelFault: "possible", stops: [{ operation: "/", through: null, line: 3, reasons: ["nonIntegral", "unsafeNumber"] }] }, "L3", "the model may stop in 1 place, the first / (line 3): nonIntegral, unsafeNumber"],
    ["the stops were not judged", { modelFault: "not-determined", stops: null }, "L3", "where the model may stop was not judged"],
    ["never compared", { node: { compared: "never", by: null, reason: "the project has no DRT report" } }, "L2", "never compared with Node: the project has no DRT report"],
    ["compared through another", { node: { compared: "through", by: "v:a.ts#g", reason: "not exported" } }, "L2", "compared with Node only through g: not exported"],
    ["refuted by Node", { node: { compared: "refuted", by: null, reason: "value on [1]" } }, "L2", "Node refutes the model: value on [1]"],
    ["a type", { id: PROVED.id, kind: "type", node: null }, "L2", "a type is not run, so Node says nothing of it"],
    ["an opaque built-in", { modelFault: "possible", stops: [TO_FIXED], opaques: ["X.External.toFixed"] }, "L1", "reaches Number.toFixed (a.ts:6), of which Lean knows nothing"],
    ["an opaque constant without a place", { opaques: ["X.External.toFixed"] }, "L1", "reaches X.External.toFixed (f), of which Lean knows nothing"],
    ["an opaque constant, and nothing judged", { modelFault: "not-determined", stops: null, opaques: ["X.External.toFixed"] }, "L1", "reaches X.External.toFixed (f), of which Lean knows nothing"],
    ["an opaque constant of our own library", { opaques: ["TsLean.JsVoid.of"] }, "L5", null],
    ["the same, and nothing judged", { modelFault: "not-determined", stops: null, opaques: ["TsLean.JsVoid.of"] }, "L3", "where the model may stop was not judged"],
    ["a library whose name begins as ours does", { opaques: ["TsLeanCorpus.External.toFixed"] }, "L1", "reaches TsLeanCorpus.External.toFixed (f), of which Lean knows nothing"],
    ["one of ours that can hide a stop", { modelFault: "possible", stops: [TO_FIXED], opaques: ["TsLean.hides"] }, "L1", "reaches Number.toFixed (a.ts:6), of which Lean knows nothing"],
    ["Lean rejects its module", { build: "not-built" }, "L0", "Lean rejects its module, or one that the module imports"],
    ["built without it", { build: "missing" }, "L0", "its module was built without it"],
    ["no build", { build: "not-determined" }, "L0", "whether Lean accepts it is not known"],
    ["a build state that nobody knows", { build: "odd" }, "L0", "its build is odd"],
    ["no definition", { translation: { status: "missing", codes: [] } }, "L0", "the translation has no Lean definition of it"],
    ["the translator refuses", { translation: { status: "refused", codes: ["TSL-E500", "TSL-E507"] } }, "L0", "refused by the translator: TSL-E500, TSL-E507"],
    ["the front end refuses", { extraction: { status: "refused", codes: ["TSL-E100"] } }, "L0", "refused by the front end: TSL-E100"],
  ])("%s", (_, over, reached, next) => {
    expect(levelOf(over)).toMatchObject({ reached, next })
  })

  it("names the built-in where it is used, and the one that is reached through a call", () => {
    const user: LevelRow = { ...PROVED, id: "v:b.ts#g", modelFault: "possible", stops: [TO_FIXED], opaques: ["X.External.toFixed"] }
    const call = { operation: "g", through: "v:b.ts#g", line: 2, reasons: ["outside"] } as const
    expect(levelOf({ modelFault: "possible", stops: [call], opaques: ["X.External.toFixed"], deps: ["v:b.ts#g", "v:gone.ts#h"] }, user)).toEqual({
      reached: "L1", next: "reaches Number.toFixed (b.ts:6), of which Lean knows nothing", opaque: [{ operation: "Number.toFixed", decl: "v:b.ts#g", line: 6 }],
    })
  })

  it("names what a reached function uses that was not judged, beside a use that has a place", () => {
    const unjudged: LevelRow = { ...PROVED, id: "v:b.ts#g", modelFault: "not-determined", stops: null, opaques: ["X.External.join"] }
    expect(levelOf({ modelFault: "possible", stops: [TO_FIXED], opaques: ["X.External.join", "X.External.toFixed"], deps: ["v:b.ts#g"] }, unjudged).opaque).toEqual([
      { operation: "Number.toFixed", decl: PROVED.id, line: 6 }, { operation: "X.External.join", decl: "v:b.ts#g", line: null },
    ])
  })

  it("is not tested where Node refutes what it reaches", () => {
    const wrong: LevelRow = { ...PROVED, id: "v:a.ts#g", node: { compared: "refuted", by: null, reason: "value on [1]" } }
    expect(levelOf({ deps: ["v:a.ts#g"] }, wrong)).toMatchObject({ reached: "L2", next: "reaches g, where Node refutes the model" })
  })

  it("counts no type, and prints each built-in with what reaches it, up to a limit", () => {
    const rows = Array.from({ length: 22 }, (_, i): LevelRow => ({ ...PROVED, id: `v:a.ts#f${i}`, modelFault: "possible", stops: [{ ...TO_FIXED, line: i + 1 }], opaques: ["X"] }))
    const all = [...rows, { ...PROVED, deps: ["v:a.ts#f0"] }, { ...PROVED, id: "t:a.ts#T", kind: "type", node: null }]
    const levels = levelsOf(all)
    const judged = all.map((r) => ({ id: r.id, level: levels.get(r.id)! }))
    expect(levelCounts(judged)).toEqual({ L0: 0, L1: 23, L2: 0, L3: 0, L4: 0, L5: 0 })
    const lines = levelLines(judged)
    expect(lines[0]).toBe("levels of the 23 functions and constants, each with all below it: L0 seen 0, L1 partial 23, L2 modelled 0, L3 tested 0, L4 safe 0, L5 proved 0")
    expect(lines[1]).toBe("no model of Number.toFixed (a.ts:1): 2 functions or constants at L1 for it: f0, f")
    expect(lines[2]).toBe("no model of Number.toFixed (a.ts:2): 1 function or constant at L1 for it: f1")
    expect(lines).toHaveLength(22)
    expect(lines.at(-1)).toBe("no model of 2 more, which the report lists")
  })
})

describe("a project", () => {
  let report: { readonly declarations: readonly Row[]; readonly summary: Readonly<Record<string, number>> }
  let printed: string
  beforeAll(async () => {
    const dir = tempDir("tsl-levels-")
    const file = join(dir, "report.json")
    const project = tsProject({
      "m.ts": [
        "export interface Point { readonly x: number }",
        "export const refused = (f: any): number => f.x",
        "export const digits = (n: number): string => n.toFixed(2)",
        "export const price = (n: number): string => digits(n) + \" EUR\"",
        "export const ignores = (n: number): number => { const s = n.toFixed(2); return s === \"\" ? 1 : 1 }",
        "export const half = (n: number): number => n / 2",
        "export const greeting = (s: string): string => \"hello \" + s",
        "export const each = (f: (n: number) => void, n: number): number => { f(n); return 1 }",
        "export const drop = (n: number): number => each((x) => x, n)",
        "export const plain = (n: number): void => { each((x) => { }, n) }",
        "export const vals = (n: number): (() => void) => () => n",
        "",
      ].join("\n"),
    })
    const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", file], processToolchain(resolveLake()))
    expect(run.code, run.stdout).toBe(0)
    report = JSON.parse(readFileSync(file, "utf8")) as typeof report
    printed = run.stdout
  }, 600_000)
  const level = (id: string, rows: ReadonlyMap<string, DeclarationLevel> = new Map(report.declarations.map((d) => [d.id, d.level]))): DeclarationLevel => rows.get(id)!

  it("each row has its level and what stops the next, with the line of the built-in", () => {
    expect(level("v:m.ts#refused")).toMatchObject({ reached: "L0", next: expect.stringMatching(/^refused by the front end: TSL-E\d+/) })
    const use = [{ operation: "Number.toFixed", decl: "v:m.ts#digits", line: 3 }]
    expect(level("v:m.ts#digits")).toEqual({ reached: "L1", next: "reaches Number.toFixed (m.ts:3), of which Lean knows nothing", opaque: use })
    expect(level("v:m.ts#price")).toMatchObject({ reached: "L1", opaque: use })
    expect(level("v:m.ts#greeting")).toMatchObject({ reached: "L2", next: expect.stringMatching(/^never compared with Node: /), opaque: [] })
    expect(level("t:m.ts#Point")).toMatchObject({ reached: "L2", next: "a type is not run, so Node says nothing of it" })
  })
  it("a function that throws the answer of an opaque built-in away is not L2 either: how an answer flows is not followed", () => {
    expect(level("v:m.ts#ignores").reached).toBe("L1")
  })
  it("a value that is dropped is no built-in without a model", () => {
    const rows = ["drop", "plain", "vals"].map((name) => report.declarations.find((d) => d.id === `v:m.ts#${name}`)!)
    expect(rows.map((d) => d.opaques)).toEqual(rows.map(() => ["TsLean.JsVoid.of"]))
    expect(rows.map((d) => [d.level.reached, d.level.opaque])).toEqual(rows.map(() => ["L2", []]))
  })
  it("with a comparison that agreed, only the function that cannot stop is safe", () => {
    const compared = levelsOf(report.declarations.map((d) => (d.node === null ? d : { ...d, node: { compared: "itself", by: null, reason: null } })))
    expect(level("v:m.ts#half", compared)).toMatchObject({ reached: "L3", next: "the model may stop in 1 place, the first / (line 6): nonIntegral, unsafeNumber" })
    expect(level("v:m.ts#greeting", compared).reached).toBe("L4")
    expect(level("v:m.ts#digits", compared).reached).toBe("L1")
  })
  it("the summary counts them, and the text has the level of each row", () => {
    expect(report.summary).toMatchObject({ L0: 1, L1: 3, L2: 6, L3: 0, L4: 0, L5: 0 })
    expect(printed).toContain("verify: levels of the 10 functions and constants, each with all below it: L0 seen 1, L1 partial 3, L2 modelled 6,")
    expect(printed).toContain("verify: no model of Number.toFixed (m.ts:3): 2 functions or constants at L1 for it: digits, price")
    expect(printed).toContain("  v:m.ts#digits: L1 · extracted")
  })
  it("an edited level, reason, use or count is refused", () => {
    expect(validateReport(report)).toEqual([])
    const edited = (over: Partial<DeclarationLevel>) => validateReport({ ...report, declarations: report.declarations.map((d) => (d.id === "v:m.ts#digits" ? { ...d, level: { ...d.level, ...over } } : d)) })
    const said = [expect.stringMatching(/^report\.declarations\[\d+\]\.level: the row gives L1, with what stops the next level$/)]
    expect(edited({ next: "nothing" })).toEqual(said)
    expect(edited({ opaque: [] })).toEqual(said)
    expect(edited({ reached: "L2" })).toEqual([...said, "report.summary.L1: the rows give 2", "report.summary.L2: the rows give 7"])
    expect(validateReport({ ...report, summary: { ...report.summary, L5: 1 } })).toEqual(["report.summary.L5: the rows give 0"])
  })
})

describe("the corpus", () => {
  const rows = (JSON.parse(readFileSync(join(REPO, ".reports/tsl/verify/report.json"), "utf8")) as { declarations: readonly Row[] }).declarations
  it("has a function or constant at every level but L1: none reaches a built-in without a model", () => {
    expect(Object.entries(levelCounts(rows)).filter(([, n]) => n === 0)).toEqual([["L1", 0]])
    expect(Object.keys(levelCounts(rows))).toEqual(Object.keys(LEVELS))
  })
  it("no level is given without the ones below it", () => {
    const at = (least: string) => rows.filter((r) => r.level.reached >= least)
    expect(at("L1").filter((r) => r.build !== "built")).toEqual([])
    expect(at("L2").filter((r) => r.opaques.length > 0 || r.stops?.some((s) => s.reasons.includes("outside")))).toEqual([])
    expect(at("L3").filter((r) => r.node?.compared !== "itself")).toEqual([])
    expect(at("L4").filter((r) => r.modelFault !== "none")).toEqual([])
  })
})
