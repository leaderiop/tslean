import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import { CALLERS_ID } from "../src/caller-inputs.ts"
import { STOP_UNSEEN_BOUNDARY } from "../src/claims.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-839: each theorem here is PROVEN and false in Node for a value that TypeScript takes without a cast. It has to rest on an entry that excludes the
 * value. The four without a caller, `ofMatch` and the rest, were PROVEN too: the program makes the value, so they are refused. */

removeScratch()

const ASKED = `
export const count = (v: unknown): number => (typeof v === "object" && v !== null ? Object.keys(v).length : 0)
export const values = (v: unknown): number => (typeof v === "object" && v !== null ? Object.values(v).length : 0)
export const owns = (v: unknown, k: string): boolean => typeof v === "object" && v !== null && Object.hasOwn(v, k)
export const has = (v: unknown, k: string): boolean => typeof v === "object" && v !== null && k in v
export const typedKeys = (xs: readonly string[]): number => count(xs)
export const typedHas = (d: Readonly<Record<string, number>>): boolean => has(d, "k")
export const read = (d: Readonly<Record<string, number>>): number => d["k"] ?? 0
export const second = (xs: readonly string[]): number => xs.map((x) => x.length).length
`
const MADE = `
const keyCount = (v: unknown): number => (typeof v === "object" && v !== null ? Object.keys(v).length : 0)
const found = (s: string): readonly string[] => s.match(/a/) ?? []
export const ofMatch = (): number => keyCount("a".match(/a/))
export const ofExec = (): number => keyCount(/a/.exec("a"))
export const ofTyped = (): number => keyCount(found("a"))
export const ofMatchAll = (): number => {
  let n = 0
  for (const m of "a".matchAll(/a/g)) n += keyCount(m)
  return n
}
`
const match: string[] = "a".match(/a/) ?? []
const hidden: Readonly<Record<string, number>> = Object.defineProperty({}, "k", { value: 2 })
const own: string[] = Object.assign(["a"], { map: (): number[] => [] })
const K = '(JsString.ofUtf16 "k")'
/** The theorem; the value and what Node answers for it, and for the one that the model holds it as; the entry that excludes it. */
const ROWS: Readonly<Record<string, { readonly is: string; readonly given: readonly unknown[]; readonly node: unknown; readonly held: readonly unknown[]; readonly model: unknown; readonly entry: string }>> = {
  one_key_for_each_element: { is: "(x : Unknown) : A.count (ε := Empty) (.arr [x]) = pure (.int 1)", given: [match], node: 4, held: [["a"]], model: 1, entry: "a:own-keys.count.1" },
  values_one: { is: "(x : Unknown) : A.values (ε := Empty) (.arr [x]) = pure (.int 1)", given: [match], node: 4, held: [["a"]], model: 1, entry: "a:own-keys.values.1" },
  no_such_key: { is: `: A.owns (ε := Empty) (.obj []) ${K} = pure false`, given: [hidden, "k"], node: true, held: [{}, "k"], model: false, entry: "a:own-keys.owns.1" },
  has_none: { is: `: A.has (ε := Empty) (.obj []) ${K} = pure false`, given: [hidden, "k"], node: true, held: [{}, "k"], model: false, entry: "a:prototype.has.1" },
  typedKeys_one: { is: "(x : JsString) : A.typedKeys (ε := Empty) [x] = pure (.int 1)", given: [match], node: 4, held: [["a"]], model: 1, entry: "a:own-keys.typedKeys.1" },
  typedHas_none: { is: ": A.typedHas (ε := Empty) ⟨[]⟩ = pure false", given: [hidden], node: true, held: [{}], model: false, entry: "a:prototype.typedHas.1" },
  read_none: { is: ": A.read (ε := Empty) ⟨[]⟩ = pure (.int 0)", given: [hidden], node: 2, held: [{}], model: 0, entry: "a:prototype.read.1" },
  second_one: { is: "(x : JsString) : A.second (ε := Empty) [x] = pure (.int 1)", given: [own], node: 0, held: [["a"]], model: 1, entry: CALLERS_ID },
}
const FUNCTIONS: Readonly<Record<string, string>> = { one_key_for_each_element: "count", no_such_key: "owns" }
const functionOf = (name: string): string => FUNCTIONS[name] ?? name.split("_")[0]!

let report: Report
let printed: string
let node: Readonly<Record<string, (...given: readonly unknown[]) => unknown>>
let made: Readonly<Record<string, () => unknown>>
beforeAll(async () => {
  const dir = tempDir("tsl-own-keys-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  const project = tsProject({ "a.ts": ASKED, "b.ts": MADE })
  writeFileSync(join(proofDir, "OwnProofs.lean"), `import TsLeanProject\nopen TsLean TsLeanProject\nnamespace OwnProofs\n${Object.entries(ROWS).map(([name, { is }]) => `theorem ${name} ${is} := by rfl\n`).join("")}theorem stops_at_in (x : Unknown) : A.has (ε := Empty) (.arr [x]) ${K} = failModel .unsupported := by rfl\nend OwnProofs\n`)
  const out = join(dir, "report.json")
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "OwnProofs", "--proof-dir", proofDir], processToolchain(resolveLake()))
  printed = run.stdout
  report = JSON.parse(readFileSync(out, "utf8")) as Report
  node = await import(pathToFileURL(join(project, "a.ts")).href)
  made = await import(pathToFileURL(join(project, "b.ts")).href)
}, 900_000)

describe("own keys that the model does not hold (T-P6-839)", () => {
  it.each(Object.entries(ROWS))("%s: PROVEN, false in Node, and it rests on the entry that excludes the value", (name, { given, node: answer, held, model, entry }) => {
    const theorem = report.theorems.find((t) => t.name === `OwnProofs.${name}`)
    expect(theorem?.status, printed).toBe("PROVEN")
    expect([node[functionOf(name)]!(...given), node[functionOf(name)]!(...held)]).toEqual([answer, model])
    expect(theorem!.assumptions).toContain(entry)
    // The words that exclude the value, and not an entry of another reason.
    expect(report.assumptions.find((a) => a.id === entry)?.statement).toContain(given[0] === hidden ? "no own key of it is hidden (not enumerable)" : given[0] === match ? "no own key but its elements and `length`" : "has its own `map`")
  })

  it("the model stops at the `in` of a list, which needs no entry: the theorem that rests on the stop says so itself", () => {
    const theorem = report.theorems.find((t) => t.name === "OwnProofs.stops_at_in")
    expect(theorem?.status, printed).toBe("PROVEN")
    expect(theorem?.boundaries).toContain(STOP_UNSEEN_BOUNDARY)
  })

  it("the entry of the callers says it of a method, also for an `unknown`", () => {
    const entry = report.assumptions.find((a) => a.id === CALLERS_ID)!
    expect(entry.statement).toContain("Each list in them is an ordinary one: its prototype is the `Array.prototype` of this realm, and it has no own member with the name of a built-in one")
    expect(entry.statement).toContain("Of a value typed `unknown` only these three are assumed: no empty place, ordinary lists, and that it does not contain itself.")
  })

  it.each(["ofMatch", "ofExec", "ofTyped", "ofMatchAll"])("%s: no caller, 4 in Node: refused", (name) => {
    expect(made[name]!()).toBe(4)
    expect(report.declarations.find((d) => d.id === `v:b.ts#${name}`)?.extraction.status, printed).toBe("refused")
  })
})
