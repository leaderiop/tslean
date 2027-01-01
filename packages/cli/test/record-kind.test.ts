import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import { readTsirGoldens } from "../src/corpus.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-843: each theorem here is PROVEN of every value of the type and false in Node for a function or a list that TypeScript gives the type without a
 * cast (`packages/front/test/record-kind.test.ts` has every question and type). It has to rest on an entry that excludes the value. */

removeScratch()

const ASKED = `
export interface HasId { readonly id: number }
export type Dict = { readonly [key: string]: number }
const isList = (v: unknown): boolean => Array.isArray(v)
export const kind = (o: HasId): string => typeof o
export const list = (o: HasId): boolean => Array.isArray(o)
export const through = (o: HasId): boolean => list(o)
export const dictionary = (d: Dict): boolean => Array.isArray(d)
export const given = (d: Dict): boolean => isList(d)
export const flat = (o: HasId): number => [o].flat().length
export const known = (n: number): boolean => isList({ a: n })
export const kindOfUnknown = (v: unknown): string => typeof v
export const isListOfUnknown = (v: unknown): boolean => Array.isArray(v)
`
const REFUSED = `
export const kindOfObject = (o: object): string => typeof o
export const truth = (o: { readonly length: number }): number => (o ? 1 : 2)
`
const record = { id: 1 }
const dictionary: { readonly [key: string]: number } = { a: 1 }
const fn = Object.assign(() => 0, record)
const list = Object.assign([1, 2], record)
const keyed = Object.assign([1, 2], dictionary)
/** The theorem; the value and what Node answers for it, and for the one that the model holds it as. */
const ROWS: Readonly<Record<string, { readonly is: string; readonly given: unknown; readonly node: unknown; readonly held: unknown; readonly model: unknown }>> = {
  kind: { is: '(o) : A.kind (ε := Empty) o = pure (JsString.ofUtf16 "object")', given: fn, node: "function", held: record, model: "object" },
  list: { is: "(o) : A.list (ε := Empty) o = pure false", given: list, node: true, held: record, model: false },
  through: { is: "(o) : A.through (ε := Empty) o = pure false", given: list, node: true, held: record, model: false },
  dictionary: { is: "(d) : A.dictionary (ε := Empty) d = pure false", given: keyed, node: true, held: dictionary, model: false },
  given: { is: "(d) : A.given (ε := Empty) d = pure false", given: keyed, node: true, held: dictionary, model: false },
  flat: { is: "(o) : A.flat (ε := Empty) o = pure (.int 1)", given: list, node: 2, held: record, model: 1 },
}

let report: Report
let printed: string
let node: Readonly<Record<string, (given: unknown) => unknown>>
let refused: Readonly<Record<string, (given: unknown) => unknown>>
beforeAll(async () => {
  const dir = tempDir("tsl-record-kind-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  const project = tsProject({ "a.ts": ASKED, "b.ts": REFUSED })
  const others = `theorem known (n) : A.known (ε := Empty) n = pure false := by rfl
theorem unknown_function : A.kindOfUnknown (ε := Empty) (.other .function) = pure (JsString.ofUtf16 "function") := by rfl
theorem unknown_list (xs) : A.isListOfUnknown (ε := Empty) (.arr xs) = pure true := by rfl
`
  writeFileSync(join(proofDir, "KindProofs.lean"), `import TsLeanProject\nopen TsLean TsLeanProject\nnamespace KindProofs\n${Object.entries(ROWS).map(([name, { is }]) => `theorem ${name} ${is} := by rfl\n`).join("")}${others}end KindProofs\n`)
  const out = join(dir, "report.json")
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "KindProofs", "--proof-dir", proofDir], processToolchain(resolveLake()))
  printed = run.stdout
  report = JSON.parse(readFileSync(out, "utf8")) as Report
  node = await import(pathToFileURL(join(project, "a.ts")).href)
  refused = await import(pathToFileURL(join(project, "b.ts")).href)
}, 900_000)

const theorem = (name: string) => report.theorems.find((t) => t.name === `KindProofs.${name}`)
const kindEntries = (name: string) => (theorem(name)?.assumptions ?? []).filter((id) => id.startsWith("a:realm.6."))

describe("the kind of a value that a caller gives (T-P6-843)", () => {
  it.each(Object.entries(ROWS))("%s: PROVEN, false in Node, and it rests on the entry that excludes the value", (name, { given, node: answer, held, model }) => {
    expect(theorem(name)?.status, printed).toBe("PROVEN")
    expect([node[name]!(given), node[name]!(held)]).toEqual([answer, model])
    expect(kindEntries(name)).toContain(`a:realm.6.${name}.1`)
    // The theorem about a caller of the question rests on the entry with the words, too.
    const words = kindEntries(name).map((id) => report.assumptions.find((a) => a.id === id)?.statement ?? "")
    expect(words.some((w) => /is decided by the static type, so a value typed `.*` is an? (?:object record|plain object), never an array/.test(w)), words.join("\n")).toBe(true)
  })

  it("no entry where the program makes the value, and none for an `unknown`, whose model is right about a function and a list", () => {
    for (const name of ["known", "unknown_function", "unknown_list"]) expect([name, theorem(name)?.status, kindEntries(name)]).toEqual([name, "PROVEN", []])
    expect([node["kindOfUnknown"]!(fn), node["isListOfUnknown"]!(list)]).toEqual(["function", true])
  })

  it("refused where an ordinary value has the type and the other answer", () => {
    expect([refused["kindOfObject"]!(() => 0), refused["truth"]!("")]).toEqual(["function", 2])
    for (const name of ["kindOfObject", "truth"]) expect(report.declarations.find((d) => d.id === `v:b.ts#${name}`)?.extraction.status, name).toBe("refused")
  })
})

it("the comparison with Node keeps a record as it is for a function with the entry, and for one of Effect, whose worker makes no other kind (T-P6-843)", () => {
  const repo = join(import.meta.dirname, "../../..")
  const modules = readTsirGoldens(join(repo, "fixtures/golden/tsir")).modules.filter(({ path }) => path.startsWith("apps/"))
  const { functions } = corpusFunctions(modules, join(repo, "fixtures"), { effects: "run" })
  const kept = functions.filter((f) => f.kindsKept === true)
  const named = kept.filter((f) => f.effect === undefined).map(({ key }) => key).sort()
// Those that ask the question, the callers of them, and one with an entry for a union.
  expect(named).toEqual(["field-path-project.ts#project", "field-path-project.ts#projectRec", "payment-service.ts#withStoredReceipt", "simplify-policy.ts#flattenAllOf", "simplify-policy.ts#flattenAnyOf", "simplify-policy.ts#simplify", "unknown-questions.ts#forgotten", "unknown-questions.ts#plain", "unknown-questions.ts#stillPlain"].map((key) => `v:apps/${key}`))
  const ofEffect = functions.filter((f) => f.effect !== undefined)
  expect(ofEffect.length).toBeGreaterThan(5)
  for (const f of ofEffect) expect(f.kindsKept, f.key).toBe(true)
})
