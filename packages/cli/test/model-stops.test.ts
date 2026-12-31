import { readFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { validateReport } from "../src/commands/verify.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { REPO, removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import { OPAQUE_OPERATION, opaqueJudgement } from "../../../tests/support/opaque-call.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-429 (EL-COMP-013 §2.2): the report says of each function where the model may stop and why, and says of no function that it may
 * stop when it cannot. One project, built by Lean once: whether a function can stop is read from its Lean definition. */

removeScratch()

type Reason = "nonIntegral" | "unsafeNumber" | "unsupported" | "outside" | "given"
interface Stop { readonly operation: string; readonly through: string | null; readonly line: number | null; readonly reasons: readonly Reason[] }
interface Row { readonly id: string; readonly modelFault: string; readonly stops: readonly Stop[] | null }

/** What each function is, and the places it must list: `[operation, reasons]` on the line of the row, in order. */
interface Case { readonly name: string; readonly source: string; readonly stops: readonly (readonly [string, readonly Reason[], string?])[] }
const FRACTION: readonly Reason[] = ["nonIntegral"]
const SUM: readonly Reason[] = ["nonIntegral", "unsafeNumber"]

const CASES: readonly Case[] = [
  { name: "half", source: "export const half = (x: number): number => x / 2", stops: [["/", ["nonIntegral", "unsafeNumber"]]] },
  { name: "sum", source: "export const sum = (a: number, b: number): number => a + b", stops: [["+", SUM]] },
  // One place for each operation of a line.
  { name: "twoSums", source: "export const twoSums = (a: number, b: number): number => a + b + 1", stops: [["+", SUM]] },
  { name: "less", source: "export const less = (a: number, b: number): boolean => a < b", stops: [["<", FRACTION]] },
  { name: "same", source: "export const same = (a: number, b: number): boolean => a === b", stops: [["===", FRACTION]] },
  { name: "rest", source: "export const rest = (a: number): number => a % 0", stops: [["%", FRACTION]] },
  // `floor` of the library is a private definition: it is found by its module, never by its name.
  { name: "floor", source: "export const floor = (a: number): number => Math.floor(a)", stops: [["Math.floor", FRACTION]] },
  { name: "text", source: "export const text = (a: number): string => `${a}`", stops: [["string concatenation", SUM]] },
  { name: "parsed", source: "export const parsed = (s: string): number => parseFloat(s)", stops: [["parseFloat", ["unsafeNumber", "unsupported"]]] },
  { name: "outside", source: `export const outside = (n: number): boolean => ${opaqueJudgement("n")}`, stops: [[OPAQUE_OPERATION, ["nonIntegral", "outside"]]] },
  { name: "given", source: "export const given = (f: (n: number) => string): string => f(1)", stops: [["f", ["given"]]] },
  { name: "mapped", source: "export const mapped = (xs: readonly number[]): number[] => xs.map((x) => x + 1)", stops: [["+", SUM]] },
  { name: "hands", source: "export const hands = (xs: readonly number[], f: (n: number) => string): string[] => xs.map(f)", stops: [["f", ["given"]]] },
  // What it gives cannot stop, so it cannot either.
  { name: "gives", source: "export const gives = (): string => given(() => \"a\")", stops: [] },
  { name: "caller", source: "export const caller = (a: number): number => half(a)", stops: [["half", ["nonIntegral", "unsafeNumber"], "half"]] },
  { name: "loop", source: "export function loop(xs: readonly string[]): string { let out = \"\"; for (const x of xs) { if (x.length > 3) out = x } return out }", stops: [[">", FRACTION]] },
  { name: "narrowed", source: "export function narrowed(o: { readonly a?: string }): string { return o.a === undefined ? \"\" : o.a }", stops: [["o.a", ["unsupported"]]] },
  // A function that comes in through the result: the caller supplies it later.
  { name: "returnsTaker", source: "export const returnsTaker = (a: string): ((g: (s: string) => string) => string) => (g) => g(a)", stops: [["g", ["given"]]] },
  { name: "recordOfTaker", source: "export const recordOfTaker = (a: string): { readonly run: (g: () => string) => string } => ({ run: (g) => g() })", stops: [["g", ["given"]]] },
  { name: "listOfTaker", source: "export const listOfTaker = (a: string): readonly ((g: () => string) => string)[] => [(g) => g()]", stops: [["g", ["given"]]] },
  { name: "twiceLater", source: "export const twiceLater = (a: string): ((b: string) => (g: () => string) => string) => (b) => (g) => g()", stops: [["g", ["given"]]] },
  { name: "named", source: "export const named = (g: () => string): string => g()", stops: [["g", ["given"]]] },
  { name: "returnsNamed", source: "export const returnsNamed = (a: string): ((g: () => string) => string) => named", stops: [["named", ["given"], "named"]] },
  { name: "aliased", source: "type Taker = (g: () => string) => string; export const aliased = (a: string): Taker => (g) => g()", stops: [["g", ["given"]]] },
  { name: "table", source: "export const table: { readonly run: (g: () => string) => string } = { run: (g) => g() }", stops: [["g", ["given"]]] },
  { name: "optional", source: "export const optional = (a: string): ((g?: () => string) => string) => (g) => (g === undefined ? a : g())", stops: [["g", ["unsupported"]], ["g", ["given"]]] },
  // What is supplied later is only data: nothing can stop in it.
  { name: "returnsReader", source: "export const returnsReader = (a: string): ((b: string) => string) => (b) => a + b", stops: [] },
  { name: "ownClosure", source: "export const ownClosure = (a: string): string => { const f = (b: string): string => a + b; return f(a) }", stops: [] },
  // Of a destructured parameter the source has only the names inside it.
  { name: "destructured", source: "export const destructured = ({ f }: { readonly f: () => string }): string => f()", stops: [["f", ["given"]]] },
  { name: "destructuredHanded", source: "export const destructuredHanded = (xs: readonly string[], { f }: { readonly f: (x: string) => string }): string[] => xs.map(f)", stops: [["parameter 2", ["given"]]] },
  // The number counts what TypeScript has: before them Lean is given the time zone.
  { name: "datedHanded", source: "export const datedHanded = (s: string, { f }: { readonly f: (n: number) => string }): string[] => [Date.parse(s)].map(f)", stops: [["Date.parse", ["unsupported"]], ["parameter 2", ["given"]]] },
  { name: "silent", source: "export const silent = (a: string): void => { a.length }", stops: [] },
  { name: "tellsVoid", source: "export const tellsVoid = (f: (a: string) => void, a: string): void => f(a)", stops: [["f", ["given"]]] },
  // The host's time zone is an instance that Lean is given: a total function, not one of the program.
  { name: "dated", source: "export const dated = (a: string): number => Date.parse(a)", stops: [["Date.parse", ["unsupported"]]] },
  // None of these can stop.
  { name: "choice", source: "export const choice = (b: boolean): string => (b ? \"a\" : \"b\")", stops: [] },
  { name: "field", source: "export const field = (o: { readonly a: number }): number => o.a", stops: [] },
  { name: "kind", source: "export const kind = (v: unknown): string => typeof v", stops: [] },
  { name: "thrower", source: "export function thrower(b: boolean): string { if (b) throw new Error(\"no\"); return \"yes\" }", stops: [] },
  { name: "callsChoice", source: "export const callsChoice = (b: boolean): string => choice(b)", stops: [] },
  { name: "joined", source: "export const joined = (a: string, b: string): boolean => a + b === \"ab\"", stops: [] },
]
/** Two functions that call each other: each lists what it does itself. */
const MUTUAL = [
  "export function even(n: number): boolean { if (n < 1) return true; return odd(n - 1) }",
  "export function odd(n: number): boolean { return n < 1 ? false : even(n - 1) }",
  "",
].join("\n")
const id = (name: string, file = "all.ts"): string => `v:${file}#${name}`

let rows: ReadonlyMap<string, Row>
let report: { readonly assumptions: readonly { readonly id: string; readonly kind: string; readonly statement: string }[] }
let printed: readonly string[]

beforeAll(async () => {
  const dir = tempDir("tsl-model-stops-")
  const project = tsProject({ "all.ts": `${CASES.map((c) => c.source).join("\n")}\n`, "mutual.ts": MUTUAL })
  const file = join(dir, "report.json")
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", file], processToolchain(resolveLake()))
  expect(run.code, run.stdout).toBe(0)
  const doc = JSON.parse(readFileSync(file, "utf8")) as typeof report & { readonly declarations: readonly Row[] }
  expect(validateReport(doc)).toEqual([])
  report = doc
  rows = new Map(doc.declarations.map((d) => [d.id, d]))
  printed = run.stdout.split("\n")
}, 600000)

const lineOf = (name: string, file?: string): string => printed.find((l) => l.startsWith(`  ${id(name, file)}: `)) ?? ""

describe("where the model may stop (T-P6-429)", () => {
  it.each(CASES.map((c, i) => [c.name, i + 1, c] as const))("%s", (name, line, c) => {
    const row = rows.get(id(name))!
    expect(row.stops).toEqual(c.stops.map(([operation, reasons, through]) => ({ operation, through: through === undefined ? null : id(through), line, reasons })))
    expect(row.modelFault).toBe(c.stops.length === 0 ? "none" : "possible")
    // The printed line has the mark exactly when the function may stop, and no theorem is needed for it.
    expect(lineOf(name)).toContain(" · 0 PROVEN / 0 theorems")
    expect(lineOf(name).includes("may stop")).toBe(c.stops.length > 0)
  })

  it("prints the place and the reasons in words", () => {
    expect(lineOf("half")).toContain(" · may stop: line 1 / (a fraction, a number beyond 2^53)")
    expect(lineOf("twoSums")).toContain(" · may stop: line 3 + (a fraction, a number beyond 2^53)")
    expect(lineOf("parsed")).toContain("parseFloat (a number beyond 2^53, a case that the model does not cover)")
    expect(lineOf("given")).toContain("f (where the function given stops)")
  })

  it("refuses a report in which the places and modelFault disagree", () => {
    const edited = (name: string, over: Record<string, unknown>) => validateReport({ ...report, declarations: [...rows.values()].map((r) => (r.id === id(name) ? { ...r, ...over } : r)) })
    expect(edited("half", { stops: [] })).toEqual([expect.stringMatching(/^report\.declarations\[\d+\]: modelFault is "possible" with 0 place\(s\) in stops$/)])
    expect(edited("choice", { modelFault: "possible" })).toHaveLength(1)
    expect(edited("half", {})).toEqual([])
  })

  it("lists for two functions that call each other what each does itself, and the call", () => {
    expect(rows.get(id("even", "mutual.ts"))!.stops).toEqual([
      { operation: "<", through: null, line: 1, reasons: FRACTION },
      { operation: "-", through: null, line: 1, reasons: SUM },
      { operation: "odd", through: id("odd", "mutual.ts"), line: 1, reasons: SUM },
    ])
    expect(rows.get(id("odd", "mutual.ts"))!.stops!.map((s) => [s.operation, s.line])).toEqual([["<", 2], ["-", 2], ["even", 2]])
  })

  it("has b:model-fault in the register although there is no theorem", () => {
    expect(report.assumptions.filter((a) => a.id === "b:model-fault").map((a) => a.kind)).toEqual(["model-boundary"])
  })

  it("says which numbers the model holds", () => {
    const note = report.assumptions.find((a) => a.id.startsWith("a:trust-1"))!.statement
    expect(note).toMatch(/^no assumption, a note: caller: numeric inputs range over all JS numbers; the model has a value of its own for each of them, /)
    expect(note).toContain("two numbers that are proven equal are one number in Node")
  })
})

describe("the corpus, against Node (T-P6-429)", () => {
  type Compared = { readonly functions: readonly { readonly key: string; readonly outside: Readonly<Record<string, number>> }[] }
  const read = (path: string): unknown => JSON.parse(readFileSync(join(REPO, path), "utf8"))
  it("no function that had a case outside the model is said to be unable to stop, and the reason it had is listed", () => {
    const verified = new Map((read(".reports/tsl/verify/report.json") as { declarations: readonly Row[] }).declarations.map((d) => [d.id, d]))
    const seen = (read(".reports/tsl/drt/pr.json") as Compared).functions.flatMap((f) => Object.keys(f.outside).filter((k) => k.startsWith("fail:")).map((k) => [f.key, k.slice(5)] as const))
    expect(seen.length).toBeGreaterThan(50)
    expect(seen.filter(([key, reason]) => !verified.get(key)?.stops?.some((s) => (s.reasons as readonly string[]).includes(reason) || s.reasons.includes("outside") || s.reasons.includes("given")))).toEqual([])
  })
  it("a service that a function is given stops where it is called, and a theorem about the function says so", () => {
    const doc = read(".reports/tsl/verify/report.json") as { declarations: readonly Row[]; theorems: readonly { readonly about: readonly string[]; readonly boundaries: readonly string[] }[] }
    const given = new Map(doc.declarations.map((d) => [d.id, (d.stops ?? []).filter((s) => s.reasons.includes("given")).map((s) => [s.line, s.operation])]))
    const SERVICES = {
      "v:apps/service-port.ts#activate": [[49, "db.findUser"], [54, "audit.record"]],
      "v:apps/class-service-port.ts#lookupName": [[31, "Directory.findUser"]],
      "v:apps/signature-history.ts#signatureCount": [[86, "SignatureHistory.signaturesFor"]],
      "v:apps/payment-port.ts#checkout": [[70, "gw.charge"]],
    }
    for (const [key, places] of Object.entries(SERVICES)) expect(given.get(key), key).toEqual(places)
    const about = doc.theorems.filter((t) => t.about.some((key) => Object.hasOwn(SERVICES, key)))
    expect(about.length).toBeGreaterThanOrEqual(8)
    expect(about.filter((t) => !t.boundaries.includes("model-fault"))).toEqual([])
  })
  it("a function that cannot stop is there too: the mark says something", () => {
    const functions = (read(".reports/tsl/verify/report.json") as { declarations: readonly (Row & { kind: string; build: string })[] }).declarations.filter((d) => d.kind === "function" && d.build === "built")
    expect(functions.filter((d) => d.modelFault === "none").length).toBeGreaterThan(50)
  })
})
