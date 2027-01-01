import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { ModuleSourceMap } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"
import { BLIND_SPOTS } from "@ts-lean/drt/without-runner"
import { assembleReport, textSummary, validateReport, type ReportStep } from "../src/commands/verify.ts"
import { ASSUMPTION_FAMILIES } from "../src/assumption-families.ts"
import { ASSUMPTION_WORDS } from "../src/theorem-words.ts"
import { realmReliance, reportDeclarations, tslC3 } from "../src/tsl-c3.ts"
import { leanCorpusTranslation } from "../src/pipeline/translation.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-P6-91 (EL-COMP-013 §3, §4): a theorem about a declaration that calls a function it is given, or that reaches one,
 * lists the assumption that the function answers equal calls equally. The project's TSIR is the front end's, recorded (T-P6-370), and it is really translated;
 * only the Lean introspection is a stand-in, so no Lean process runs. */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..")
const SOURCE = [
  'import { Effect } from "effect"',
  "export const viaFn = (f: () => number): number => f() - f()",
  "export const caller = (f: () => number): number => viaFn(f)",
  "export const plain = (n: number): number => n",
  // The instances of one generic share its span: only the id says whose entry it is.
  "export function use<T>(x: T, f: (x: T) => T): T { return f(x) }",
  "export const useNumber = (f: (x: number) => number): number => use(1, f)",
  "export const useString = (f: (x: string) => string): string => use(\"a\", f)",
  "export function wrap<T>(x: T) { return Effect.succeed(x) }",
  "export const wrapNumber = () => wrap(1)",
  "export const wrapString = () => wrap(\"a\")",
  "export async function later<T>(x: T): Promise<T> { return x }",
  "export async function laterNumber(): Promise<number> { return await later(1) }",
  "export async function laterString(): Promise<string> { return await later(\"a\") }",
  // T-P6-302: what code outside must not write.
  "export const cfg: { v: number } = { v: 0 }",
  "export const readCfg = (): number => cfg.v",
  "export const twice = (o: { v: number }, f: () => void): number => { f(); return o.v }",
  // T-P6-441: code outside calls a function of the program that writes what it is given, and that the report refuses.
  "export const writes = (o: { v: number }): void => { o.v = 2 }",
  "export const callsWrites = (): number => { const o = { v: 1 }; writes(o); return o.v }",
  "export const callsTwice = (f: () => void): number => twice({ v: 1 }, f)",
  "export function late<T>(xs: readonly T[], f: () => void): number { f(); return xs.length }",
  "export const lateNumber = (f: () => void): number => late([1], f)",
  "export const lateString = (f: () => void): number => late([\"a\"], f)",
  // T-P6-421: what the prototype of a value from outside decides.
  "export const asks = (v: unknown): boolean => typeof v === \"object\" && v !== null && \"toString\" in v",
  "export const asksDictionary = (d: Readonly<Record<string, number>>): boolean => asks(d)",
  "export function askOne<T>(x: T, v: unknown): boolean { return [x].length > 0 && asks(v) }",
  "export const askNumber = (v: unknown): boolean => askOne(1, v)",
  "export const askString = (v: unknown): boolean => askOne(\"a\", v)",
  // T-P6-466: a class, whose members code outside can replace.
  "export class Meter { readonly n: number; constructor(n: number) { this.n = n } static unit(): number { return 1 } static two(): number { return 2 } }",
  "export const readMeter = (): number => Meter.unit()",
  "export const buildMeter = (): number => new Meter(1).n",
  // T-P6-640: `limit` has no value yet where `tooSoon` is called.
  "export const tooSoon = (): number => limit",
  "export const callsTooSoon = (): number => tooSoon()",
  // Behind a condition: nothing of a file is accepted whose loading surely fails (T-P6-847).
  "if (true) tooSoon()",
  "export const limit: number = 2",
  // T-P6-560: `s` is a text by its type only. An object could stand there, with a `concat` of its own.
  "const BOX = { v: 3 }",
  "export const readBox = (): number => BOX.v",
  "export const asText = (s: string): unknown => s.concat(BOX as any)",
  // T-P6-592: a value that claims nothing goes to a function that the program does not show, and what it gives is narrowed by its word alone.
  "type Tagged = { readonly k: \"a\"; readonly n: number }",
  "export const behindUnknown = (o: unknown, ask: (o: unknown) => Tagged): number => ask(o).n",
  "export const behindObject = (o: object, ask: (o: object) => Tagged): number => ask(o).n",
  "",
].join("\n")

type Report = {
  declarations: { id: string; assumptions: string[] }[]
  assumptions: { id: string; kind: string; level: string; statement: string; scope: string; modules: string[]; decls: string[]; source: { line: number; column: number } | null; uses?: { decl: string; what: string }[] }[]
  theorems: { name: string; about: string[]; assumptions: string[]; callers: string[]; reads: string[] }[]
}
const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((step) => ({ step, status: "pass", detail: "", failures: [] }))
/** What a declaration of the probes reaches. */
const REACHES: Readonly<Record<string, string>> = { caller: "viaFn", readCfg: "cfg", callsTwice: "twice", asksDictionary: "asks", readMeter: "Meter.unit", readBox: "BOX", buildMeter: "Meter.constructor", callsTooSoon: "tooSoon" }
const id = (name: string): string => `v:input.ts#${name}`
let dir = ""
let report: Report
let outcomes: Awaited<ReturnType<typeof recorded>>["outcomes"]

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "tsl-function-input-"))
  mkdirSync(join(dir, "node_modules"))
  symlinkSync(join(ROOT, "node_modules/effect"), join(dir, "node_modules/effect"))
  writeFileSync(join(dir, "input.ts"), SOURCE)
  // An ES module: code that nobody read can write every export of a CommonJS file (T-P6-609), so there each declaration would hold state.
  writeFileSync(join(dir, "package.json"), '{ "type": "module" }')
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
    compilerOptions: { strict: true, noUncheckedIndexedAccess: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", skipLibCheck: true, types: [] },
    files: ["input.ts"],
  }))
  const extraction = await recorded(join(dir, "tsconfig.json"), { root: dir })
  const { program, realmReliances, declaredTypes } = extraction
  outcomes = extraction.outcomes
  const modules = program.modules as readonly TsirModule[]
  const { files, translation } = leanCorpusTranslation({ refused: [] }, [...modules], { root: "TsLeanCorpus", prefix: "" })
  const maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
  const lean = (name: string): string => maps.flatMap((m) => m.entries).find((e) => e.tsirId === id(name))!.lean
  const theorem = (name: string) => ({ name: `TsLeanProofs.Probe.${name}`, module: "TsLeanProofs.Probe", line: 1, axioms: ["propext"], about: [lean(name)], statement: "p", reaches: [], equates: false, hides: [], full: null, hypotheses: [] })
  report = assembleReport({
    root: dir, lakeRoot: dir, proofBase: dir, proofBuild: null, proofs: "TsLeanProofs",
    manifest: { goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: modules.map((m) => m.path), refused: [], typeSpans: [], errorDiagnostics: [], realmReliances, declaredTypes },
    modules,
    leanModules: new Map([...translation.modules].map(([path, m]) => [path, m.lean])),
    maps,
    intro: {
      kernel: { ok: true, checked: 3, error: null },
      decls: modules.flatMap((m) => [...m.functions, ...m.constants].map((f) => ({ lean: lean(f.name), present: true, deps: f.name in REACHES ? [lean(REACHES[f.name]!)] : [], opaques: [], stops: { reasons: [], operations: [], given: [], later: false } }))),
      hypotheses: [],
      theorems: ["viaFn", "caller", "plain", "readCfg", "twice", "callsTwice", "asks", "asksDictionary", "readMeter", "buildMeter", "readBox", "behindUnknown", "behindObject", "tooSoon", "callsTooSoon"].map(theorem).concat({ ...theorem("plain"), name: "TsLeanProofs.Probe.lemma", about: [] }, { ...theorem("plain"), name: "TsLeanProofs.Probe.both", about: [lean("caller"), lean("readCfg")] }),
    },
  } as unknown as Parameters<typeof assembleReport>[0], steps) as Report
}, 120_000)
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe("the register and a function a declaration is given (T-P6-91)", () => {
  const inputs = (assumptions: readonly string[]): readonly string[] => assumptions.filter((a) => a.startsWith("a:function-input."))
  const ofTheorem = (name: string): readonly string[] => inputs(report.theorems.find((t) => t.name === `TsLeanProofs.Probe.${name}`)!.assumptions)

  it("a theorem about viaFn, and one about its caller, list the reliance at each call; one about neither lists none", () => {
    expect(ofTheorem("viaFn")).toEqual(["a:function-input.viaFn.1", "a:function-input.viaFn.2"])
    expect(ofTheorem("caller")).toEqual(["a:function-input.viaFn.1", "a:function-input.viaFn.2"])
    expect(ofTheorem("plain")).toEqual([])
  })

  it.each(["behindUnknown", "behindObject"])("a value that claims nothing has no entry, and a theorem about what is made of it lists the call and the word of the caller: %s (T-P6-592)", (name) => {
    const theorem = report.theorems.find((t) => t.name === `TsLeanProofs.Probe.${name}`)!
    expect(ofTheorem(name)).toEqual([`a:function-input.${name}.1`])
    expect(theorem.callers).toContain(id(name))
    expect(theorem.assumptions.filter((a) => a.startsWith("a:predicate."))).toEqual([])
    const line = SOURCE.split("\n").findIndex((text) => text.includes(`const ${name} =`)) + 1
    expect(report.assumptions.find((a) => a.id === `a:function-input.${name}.1`)).toMatchObject({ kind: "external", level: "ASSUMED", decls: [id(name)], source: { line } })
  })

  it("the entry is ASSUMED, of the kind `external`, located at the call, and the report is valid", () => {
    const entry = report.assumptions.find((a) => a.id === "a:function-input.viaFn.2")
    expect(entry).toMatchObject({ kind: "external", level: "ASSUMED", scope: "declaration", decls: [id("viaFn")], source: { line: 2, column: SOURCE.split("\n")[1]!.lastIndexOf("f()") + 1 } })
    expect(entry!.statement).toContain("the function value `f`, whose body the program does not show, answers equal calls equally")
    expect(validateReport(report)).toEqual([])
  })

  it("a theorem lists what code outside must not write: of a constant it reaches, of a parameter, of a declaration it calls (T-P6-302)", () => {
    const unwritten = (name: string): readonly string[] => report.theorems.find((t) => t.name === `TsLeanProofs.Probe.${name}`)!.assumptions.filter((a) => a.startsWith("a:unwritten."))
    expect(unwritten("readCfg")).toEqual(["a:unwritten.cfg.1"])
    expect(unwritten("twice")).toEqual(["a:unwritten.twice.1"])
    expect(unwritten("callsTwice")).toEqual(["a:unwritten.twice.1"])
    expect(unwritten("plain")).toEqual([])
    expect(report.assumptions.find((a) => a.id === "a:unwritten.cfg.1")).toMatchObject({ kind: "external", level: "ASSUMED", scope: "declaration", decls: [id("cfg")] })
  })

  it("a theorem that reaches a member of a class lists that code outside does not write the class, and one that only builds an instance does not (T-P6-466)", () => {
    const unwritten = (name: string): readonly string[] => report.theorems.find((t) => t.name === `TsLeanProofs.Probe.${name}`)!.assumptions.filter((a) => a.startsWith("a:unwritten."))
    expect(unwritten("readMeter")).toEqual(["a:unwritten.Meter.1"])
    expect(unwritten("buildMeter")).toEqual([])
    expect(report.assumptions.find((a) => a.id === "a:unwritten.Meter.1")).toMatchObject({ kind: "external", level: "ASSUMED", scope: "declaration", decls: [id("Meter.two"), id("Meter.unit")] })
  })

  it("a theorem about a constant that is kept only because a type is believed lists that, with the place (T-P6-560)", () => {
    const entry = report.assumptions.find((a) => a.id.startsWith("a:unwritten.BOX.") && a.statement.includes("if a value were a function, or an object in the place of a text, although its type does not show it"))!
    expect(entry).toMatchObject({ kind: "external", level: "ASSUMED", scope: "declaration", decls: [id("BOX")] })
    const line = SOURCE.split("\n").findIndex((text) => text.includes("const asText =")) + 1
    expect(entry.statement).toContain(`Only a type says what the value is at input.ts:${line}:`)
    expect(report.theorems.find((t) => t.name === "TsLeanProofs.Probe.readBox")!.assumptions).toContain(entry.id)
  })

  it("a theorem lists what the prototype of a value from outside must be: of its own, and of a declaration it reaches (T-P6-421)", () => {
    const prototype = (name: string): readonly string[] => report.theorems.find((t) => t.name === `TsLeanProofs.Probe.${name}`)!.assumptions.filter((a) => a.startsWith("a:prototype."))
    expect(prototype("asks")).toEqual(["a:prototype.asks.1"])
    expect(prototype("asksDictionary")).toEqual(["a:prototype.asks.1", "a:prototype.asksDictionary.1"])
    expect(prototype("plain")).toEqual([])
    expect(report.assumptions.find((a) => a.id === "a:prototype.asksDictionary.1")).toMatchObject({ kind: "external", level: "ASSUMED", scope: "declaration", decls: [id("asksDictionary")] })
  })

  it("a theorem lists that nobody calls a function before a value it reads is there: of its own, and of a declaration it reaches (T-P6-640)", () => {
    const early = (name: string): readonly string[] => report.theorems.find((t) => t.name === `TsLeanProofs.Probe.${name}`)!.assumptions.filter((a) => a.startsWith("a:held-early."))
    expect(early("tooSoon")).toEqual(["a:held-early.tooSoon.1"])
    expect(early("callsTooSoon")).toEqual(["a:held-early.tooSoon.1"])
    expect(early("plain")).toEqual([])
    const line = SOURCE.split("\n").findIndex((text) => text.includes("const tooSoon =")) + 1
    expect(report.assumptions.find((a) => a.id === "a:held-early.tooSoon.1")).toMatchObject({ kind: "external", level: "ASSUMED", scope: "declaration", decls: [id("tooSoon")], source: { line } })
  })

  it("the entry of a constant names each function of the program that can write it, by file and line, apart from the code outside (T-P6-441)", () => {
    const line = SOURCE.split("\n").findIndex((text) => text.includes("const writes =")) + 1
    expect(report.assumptions.find((a) => a.id === "a:unwritten.cfg.1")!.statement).toContain(`no code outside the program is assumed to write it, or an object it holds, at any time. In the program, the code that is not verified is assumed not to write it either, or an object it holds, and a function that this code gives back does not: \`writes\` (input.ts:${line}). One write`)
    // A function of the program that calls it is refused with it, so no accepted code of the program writes `cfg`.
    expect(outcomes.filter((o) => o.status === "refused" && !o.decl.includes("#top-level@")).map((o) => [o.decl, ...o.codes])).toEqual([[id("writes"), "TSL-E314"], [id("callsWrites"), "TSL-E217"], [id("asText"), "TSL-E100"]])
  })

  it("prints a row for each theorem, with every assumption it rests on and no other (T-P6-441)", () => {
    const counted = reportDeclarations({ refused: [], typeSpans: [] }, report.declarations as unknown as Parameters<typeof reportDeclarations>[1])
    const text = (gate: boolean) => textSummary(report as unknown as Record<string, unknown>, gate, tslC3(counted), realmReliance(counted, [])).split("\n")
    const printed = text(false)
    expect(report.theorems.length).toBeGreaterThan(6)
    for (const theorem of report.theorems) {
      const rows = printed.filter((line) => line.startsWith(`    ${theorem.name}: PROVEN · rests on `))
      expect(rows, theorem.name).toHaveLength(Math.max(1, theorem.about.length))
      const callers = theorem.callers.length === 0 ? "" : ` · every caller of ${theorem.callers.map((c) => c.split("#")[1]).join(", ")} passes values of the declared types`
      // What it reads that a wrong value could change (T-P6-560).
      const reads = theorem.reads.length === 0 ? "" : ` · no wrong value changes ${theorem.reads.map((c) => c.split("#")[1]).join(", ")}`
      // Each kind has its words once, after its entries; the boundaries come last (theorem-notes-on-screen.test.ts).
      const plain = (row: string): string => [...Object.values(ASSUMPTION_WORDS), ...ASSUMPTION_FAMILIES.flatMap((family) => family.words ?? [])].reduce((text, words) => text.replace(` (${words})`, ""), row).replaceAll(", ", " ")
      // The ids stand by their kind.
      const sorted = (text: string): string[] => text.split(" · ").flatMap((part, i) => (i === 0 ? part.split(" ").sort() : [part]))
      const own = (theorem.assumptions.length === 0 ? "no assumption" : theorem.assumptions.join(" ")) + (callers + reads).replaceAll(", ", " ")
      // What a function that it is given must not do, where it rests on one (T-P6-716).
      const given = / · (?:`|a function of )[^·]*? must (?:answer equal calls|write nothing|read no argument)[^·]*?(?= · |$)/g
      expect(rows.map((row) => row.search(given) >= 0), theorem.name).toEqual(rows.map(() => theorem.assumptions.some((a) => a.startsWith("a:function-input."))))
      for (const row of rows.map((text) => text.replace(given, ""))) expect(sorted(plain(row.split(" · rests on ")[1]!).split(" · the model may stop")[0]!.split(" · about a function never")[0]!)).toEqual(sorted(own))
    }
    expect(report.theorems.filter((t) => t.reads.length > 0).map((t) => t.name.split(".").at(-1))).toEqual(["readCfg", "readBox", "both"])
    const own = printed.slice(printed.findIndex((line) => line.startsWith(`  ${id("readCfg")}: `)) + 1)
    expect(own.find((line) => line.startsWith("    TsLeanProofs.Probe.readCfg: "))).toMatch(/ a:unwritten\.cfg\.1( |,|$)/)
    expect(printed[printed.indexOf("  about no declaration above:") + 1]).toContain("TsLeanProofs.Probe.lemma: ")
    expect(text(true).join("\n")).not.toContain("PROVEN · rests on")
  })

  describe("the entry of the whole program (T-P6-574)", () => {
    const PROGRAM = "a:realm.1.unshown"
    const lines = (of: unknown): string[][] => {
      const counted = reportDeclarations({ refused: [], typeSpans: [] }, (of as Report).declarations as unknown as Parameters<typeof reportDeclarations>[1])
      return [false, true].map((gate) => textSummary(of as Record<string, unknown>, gate, tslC3(counted), realmReliance(counted, [])).split("\n").filter((line) => line.startsWith("verify: assumed of ") && line.includes(`(${PROGRAM})`)))
    }
    const entry = (): Report["assumptions"][number] => report.assumptions.find((a) => a.id === PROGRAM)!
    const withEntry = (change: object): unknown => ({ ...report, assumptions: report.assumptions.map((a) => (a.id === PROGRAM ? { ...a, ...change } : a)) })

    it("stands once, says what each declaration uses, and each of them and of their theorems names it", () => {
      const resting = report.declarations.filter((d) => d.assumptions.includes(PROGRAM)).map((d) => d.id)
      expect(resting.length).toBeGreaterThan(3)
      expect(entry().decls).toEqual(resting.toSorted())
      expect(entry().modules).toEqual(["input.ts"])
      expect(entry().uses!.map(({ decl }) => decl)).toEqual(entry().decls)
      for (const { decl, what } of entry().uses!) expect(what).toMatch(new RegExp(`^${decl.replace(".", "\\.")} (?:uses .* in line \\d+|holds or reads module state), which a place in ${PROGRAM} could change`))
      expect(report.assumptions.filter((a) => a.id.endsWith(".unshown"))).toEqual([entry()])
      const theorems = report.theorems.filter((t) => t.about.some((decl) => resting.includes(decl)))
      expect(theorems.length).toBeGreaterThan(0)
      for (const theorem of theorems) expect(theorem.assumptions, theorem.name).toContain(PROGRAM)
    })
    it("is one line on the screen, in gate mode too, with the places that most declarations rest on", () => {
      const said = `verify: assumed of ${entry().decls.length} declarations (${PROGRAM}): `
      for (const got of lines(report)) expect(got).toEqual([expect.stringMatching(new RegExp(`^${said.replaceAll(/[.()]/g, "\\$&")}the source does not show .*: input\\.ts:17:53 \\(reaches \\d+\\)$`))])
      const places = Array.from({ length: 7 }, (_, i) => `b.ts:${i + 1}:1 (reaches ${9 - i})`)
      for (const [count, more] of [[5, ""], [7, "; and 2 more, which the report lists"]] as const) {
        for (const got of lines(withEntry({ statement: `a word: ${places.slice(0, count).join("; ")}` }))) expect(got).toEqual([`${said}a word: ${places.slice(0, 5).join("; ")}${more}`])
      }
      expect(lines({ ...report, assumptions: report.assumptions.filter((a) => a.id !== PROGRAM) })).toEqual([[], []])
    })
    it.each<readonly [string, () => unknown, string]>([
      ["no uses", () => withEntry({ uses: undefined }), ".uses: missing"],
      ["a use without its text", () => withEntry({ uses: entry().uses!.map(({ decl }) => ({ decl })) }), ".uses: missing"],
      ["a use too few", () => withEntry({ uses: entry().uses!.slice(1) }), ".uses: not the declarations of the entry"],
      ["a declaration that does not name it", () => ({ ...report, declarations: report.declarations.map((d) => (d.id === entry().decls[0] ? { ...d, assumptions: d.assumptions.filter((a) => a !== PROGRAM) } : d)) }), ".decls: not the declarations that name"],
      ["uses at another entry", () => ({ ...report, assumptions: report.assumptions.map((a) => (a.id === PROGRAM ? a : { ...a, uses: [] })) }), ".uses: not for "],
    ])("the validation of a report finds %s", (_, broken, problem) => {
      expect(validateReport(report)).toEqual([])
      expect(validateReport(broken()).join("\n")).toContain(problem)
    })
  })

  // The project imports `effect`, which nobody read.
  it("the two entries of code that nobody read: state names the first, every declaration and theorem the second (T-P6-521)", () => {
    const entry = (name: string): Report["assumptions"][number] => report.assumptions.find((a) => a.id === name)!
    const [state, debug] = ["a:unread-code", "a:unread-code.debugger"]
    expect(report.assumptions.filter((a) => a.id.startsWith(state)).map((a) => a.id).toSorted()).toEqual([state, debug])
    const resting = report.declarations.filter((d) => d.assumptions.includes(state)).map((d) => d.id)
    expect(resting).toEqual(expect.arrayContaining([id("cfg"), id("readCfg")]))
    expect(resting).not.toContain(id("plain"))
    expect([entry(state).decls, entry(state).uses!.map(({ decl }) => decl)]).toEqual([resting.toSorted(), resting.toSorted()])
    expect(report.theorems.find((t) => t.name.endsWith(".readCfg"))!.assumptions).toEqual(expect.arrayContaining([state, debug]))
    expect(report.theorems.find((t) => t.name.endsWith(".plain"))!.assumptions).not.toContain(state)
    expect([entry(debug).scope, entry(debug).source, entry(debug).modules, entry(debug).uses]).toEqual(["module", null, ["input.ts"], undefined])
    for (const { id: name, assumptions } of report.declarations) expect(assumptions, name).toContain(debug)
    for (const { name, about, assumptions } of report.theorems) if (about.length > 0) expect(assumptions, name).toContain(debug)
    const counted = reportDeclarations({ refused: [], typeSpans: [] }, report.declarations as unknown as Parameters<typeof reportDeclarations>[1])
    for (const gate of [false, true]) {
      const said = textSummary(report as unknown as Record<string, unknown>, gate, tslC3(counted), realmReliance(counted, [])).split("\n").filter((line) => line.startsWith("verify: assumed of ") && line.includes("(a:unread-code"))
      const code = "The program runs such code: the package `effect` (input.ts:1:1)"
      expect(said).toEqual([expect.stringContaining(`assumed of ${resting.length} declarations (${state}): `), expect.stringContaining(`assumed of every declaration (${debug}): `)])
      for (const line of said) expect(line.endsWith(code), line).toBe(true)
    }
  })

  it("the DRT report says that no case tests the reliance", () => {
    expect(BLIND_SPOTS.filter((b) => b.startsWith("a function or a port operation that answers two equal calls differently: no case holds one") && b.includes("a:function-input."))).toHaveLength(1)
  })

  it.each([
    ["use__num", "a:function-input.use__num.1"],
    ["use__str", "a:function-input.use__str.1"],
    ["wrap__num", "a:effect.sequential.wrap__num"],
    ["wrap__str", "a:effect.sequential.wrap__str"],
    ["late__num", "a:unwritten.late__num.1"],
    ["late__str", "a:unwritten.late__str.1"],
    ["askOne__num", "a:prototype.askOne__num.1"],
    ["askOne__str", "a:prototype.askOne__str.1"],
    ["later__num", "a:realm.4.later__num"],
    ["later__str", "a:realm.4.later__str"],
  ])("the instance %s has its own entry, not its sibling's", (name, entry) => {
    const named = (assumptions: readonly string[]): readonly string[] => assumptions.filter((a) => /^a:(function-input|unwritten|prototype|effect\.sequential|realm\.4)\../.test(a) && !(entry.startsWith("a:unwritten.") && a.startsWith("a:function-input.")))
    expect(named(report.declarations.find((d) => d.id === id(name))!.assumptions)).toEqual([entry])
    expect(report.assumptions.find((a) => a.id === entry)!.decls).toEqual([id(name)])
  })
})
