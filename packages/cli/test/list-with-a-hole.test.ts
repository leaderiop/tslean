import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import { reifyArgs, symbolForParam } from "@ts-lean/smt"
import type { TsirFunction } from "@ts-lean/tsir"
import { CALLERS_ID } from "../src/caller-inputs.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-764: TypeScript takes `[3, , 2]` for a `readonly (number | undefined)[]`. The model holds `undefined` in the empty place, and Node passes over it
 * in `every`, `some`, `filter`, `map` and `reduce`. So a PROVEN about a list does not speak of one with an empty place, and the report has to say so. */

removeScratch()

const HOLE = [3, , 2]
const FULL = [3, undefined, 2]
const LIST = "[some (JsNum.int 3), none, some (JsNum.int 2)]"
const UNKNOWN = "(.arr [.num (.int 3), .undef, .num (.int 2)])"
const ONLY = "an `unknown`: only that no list in it has an empty place or a member of its own, and that it does not contain itself"
const LATER = "the arguments of the functions it gives back"

/** `params` and `body` of the function; the argument in Lean, and the answer there; what Node answers for the list with the empty place. */
interface Row {
  readonly params: string
  readonly body: string
  readonly lean: string
  readonly proven: string
  readonly value: unknown
  readonly node: unknown
  readonly takes: readonly string[]
  /** The method of {@link BOX} that the row is about, in place of a function with `params` and `body`. */
  readonly method?: string
  /** How a caller hands the list in. */
  readonly give?: (list: readonly unknown[]) => unknown
}
const BOX = "export class Box {\n  readonly xs: L\n  constructor(xs: L) {\n    this.xs = xs\n  }\n  full(): boolean {\n    return this.xs.every((v) => v !== undefined)\n  }\n}\nexport const inObject = (xs: L): boolean => new Box(xs).full()\n"
const ROWS: Readonly<Record<string, Row>> = {
  every: { params: "xs: L", body: "xs.every((v) => v !== undefined)", lean: LIST, proven: "false", value: false, node: true, takes: ["xs"] },
  someOf: { params: "xs: L", body: "xs.some((v) => v === undefined)", lean: LIST, proven: "true", value: true, node: false, takes: ["xs"] },
  filter: { params: "xs: L", body: "xs.filter((v) => v === undefined).length", lean: LIST, proven: ".int 1", value: 1, node: 0, takes: ["xs"] },
  map: { params: "xs: L", body: "xs.map((v) => v ?? 7)[1] ?? 0", lean: LIST, proven: ".int 7", value: 7, node: 0, takes: ["xs"] },
  inRecord: { params: "r: Rec", body: "r.xs.every((v) => v !== undefined)", lean: `{ xs := ${LIST} }`, proven: "false", value: false, node: true, takes: ["r"], give: (xs) => ({ xs }) },
  inList: { params: "xs: readonly L[]", body: "xs.flat().every((v) => v !== undefined)", lean: `[${LIST}]`, proven: "false", value: false, node: true, takes: ["xs"], give: (xs) => [xs] },
  inMap: { params: 'm: ReadonlyMap<string, L>', body: '(m.get("a") ?? []).every((v) => v !== undefined)', lean: `(JsMap.ofEntries [(JsKey.str (JsString.ofUtf16 "a"), ${LIST})])`, proven: "false", value: false, node: true, takes: ["m"], give: (xs) => new Map([["a", xs]]) },
  inObject: { params: "xs: L", body: "", method: "Box.full", lean: `{ xs := ${LIST} }`, proven: "false", value: false, node: true, takes: ["this"] },
  answered: { params: "f: () => L", body: "f().every((v) => v !== undefined)", lean: `(fun _ => pure ${LIST})`, proven: "false", value: false, node: true, takes: ["f"], give: (xs) => () => xs },
  unknown: { params: "u: unknown", body: "Array.isArray(u) && u.every((v) => v !== undefined)", lean: UNKNOWN, proven: "false", value: false, node: true, takes: [`u (${ONLY})`] },
}

/** Forms of a program that would make a list with an empty place, or take one from code that is not shown: no function of them is accepted. */
const REFUSED: Readonly<Record<string, string>> = {
  elision: "return seen([1, , 2])",
  array: "return seen(Array<U>(3))",
  newArray: "return seen(new Array<U>(3))",
  length: "const a: U[] = [1]\n  a.length = 5\n  return seen(a)",
  index: "const a: U[] = [1]\n  a[10] = 1\n  return seen(a)",
  removed: "const a: U[] = [1, 2]\n  delete a[0]\n  return seen(a)",
  reflect: "const a: U[] = [1, 2]\n  Reflect.deleteProperty(a, \"0\")\n  return seen(a)",
  declared: "return seen(GIVEN)",
  silenced: "// @ts-ignore\n  return seen(missing())",
}
const rest = (...xs: readonly unknown[]): readonly unknown[] => xs
/** Forms that are accepted, or left to an assumption of their own: Node has every place in them. */
const FILLED: Readonly<Record<string, readonly unknown[]>> = {
  "Array.from({ length: 3 })": Array.from({ length: 3 }),
  "Array.of": Array.of(1, undefined),
  split: "a,,b".split(","),
  with: [3, 1, 2].with(1, undefined as never),
  toSorted: HOLE.toSorted(),
  spread: [...HOLE],
  "a rest parameter": rest(...HOLE),
  "a rest parameter, with apply": rest.apply(null, HOLE),
  concat: [3].concat([undefined as never]),
  "Object.values": Object.values({ a: 1, b: undefined }),
}

const id = (name: string): string => `v:a.ts#${name}`
let report: Report
let printed: string
let node: Readonly<Record<string, (given: unknown) => unknown>>
beforeAll(async () => {
  const dir = tempDir("tsl-hole-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  const head = "type U = number | undefined\ntype L = readonly U[]\ninterface Rec { readonly xs: L }\n"
  const rows = Object.entries(ROWS).filter(([, r]) => r.method === undefined).map(([name, r]) => `export const ${name} = (${r.params}) => ${r.body}\n`).join("")
  const later = "export const later = (n: number) => (u: unknown): boolean => n === 0 && u === null\nexport const alone = (): number => 1\nexport const count = (n: number): number => n\n"
  const refused = `declare const GIVEN: L\nconst seen = (xs: L): number => xs.length\n${Object.entries(REFUSED).map(([name, body]) => `export function no_${name}(): number {\n  ${body}\n}\n`).join("")}`
  const project = tsProject({ "a.ts": head + rows + BOX + later, "b.ts": head + refused })
  const theorems = Object.entries(ROWS).map(([name, r]) => `theorem ${name}_is : (A.${r.method === undefined ? name : `«${r.method}»`} (ε := Empty) ${r.lean}).run = some (.ok (${r.proven})) := by rfl\n`).join("")
  writeFileSync(join(proofDir, "HidProofs.lean"), `import TsLeanProject\nopen TsLean TsLeanProject\nnamespace HidProofs\n${theorems}end HidProofs\n`)
  const out = join(dir, "report.json")
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "HidProofs", "--proof-dir", proofDir], processToolchain(resolveLake()))
  printed = run.stdout
  report = JSON.parse(readFileSync(out, "utf8")) as Report
  node = await import(pathToFileURL(join(project, "a.ts")).href)
}, 900_000)

const entry = () => report.assumptions.find((a) => a.id === CALLERS_ID)!
const takes = (name: string) => entry().inputs!.find((x) => x.decl === id(name))?.takes

describe("a list with an empty place (T-P6-764)", () => {
  it.each(Object.entries(ROWS))("%s: PROVEN for the list with `undefined`, Node answers otherwise for the one with the empty place, and the theorem rests on the callers", (name, r) => {
    const give = r.give ?? ((xs) => xs)
    const theorem = report.theorems.find((t) => t.name === `HidProofs.${name}_is`)
    expect(theorem?.status, printed).toBe("PROVEN")
    expect([node[name]!(give(FULL)), node[name]!(give(HOLE))]).toEqual([r.value, r.node])
    expect(r.node).not.toEqual(r.value)
    expect(theorem!.assumptions).toContain(CALLERS_ID)
    expect(theorem!.callers).toEqual([id(r.method ?? name)])
    expect(takes(r.method ?? name)).toEqual(r.takes)
  })

  it("the entry, the row of a theorem and the last lines say it", () => {
    expect(entry().statement).toContain("No list in it, or in what they answer, has an empty place: `[3, , 2]` is not the same as `[3, undefined, 2]`.")
    expect(printed).toMatch(/HidProofs\.every_is: PROVEN · rests on .*c:callers \(every caller passes values of the declared types, no list with an empty place or a member of its own, and no value that contains itself\)/)
    expect(printed).toContain("No list from a caller has an empty place: `[3, , 2]` is not the same as `[3, undefined, 2]`, and none has a member of its own in place of a built-in one, such as a `map`. No value contains itself: a ring of linked objects, or a child that holds its parent, is not covered, and a statement that a call ends depends on this\n")
  })

  it("an `unknown` that comes later is named too; nothing is said where nothing is taken, or a number alone", () => {
    expect(takes("later")).toEqual(["n", `${LATER} (${ONLY})`])
    expect(takes("alone")).toBeUndefined()
    expect(takes("count")).toEqual(["n"])
  })

  it.each(Object.keys(REFUSED))("no program makes one: %s is refused", (name) => {
    expect(report.declarations.find((d) => d.id === `v:b.ts#no_${name}`)?.extraction.status, printed).toBe("refused")
  })

  it.each(Object.entries(FILLED))("%s has every place in Node", (_name, list) => {
    expect(Object.keys(list)).toHaveLength(list.length)
  })
})

// The lists that drt draws: `packages/drt/test/arbitrary.test.ts`.
it("the list of a counterexample of analyze has no empty place", () => {
  const type = { k: "array", elem: { k: "num" }, readonly: true }
  const fn = { id: "v:a.ts#f", name: "f", params: [{ id: "l:a.ts#f/xs", name: "xs", type }], result: { k: "num" } } as unknown as TsirFunction
  const [xs] = reifyArgs(`(define-fun ${symbolForParam(fn.params[0]!)} () (Seq JsNum)\n  (seq.++ (seq.unit (jsInt 3)) (seq.unit (jsInt 2))))`, fn) as [readonly unknown[]]
  expect([xs, Object.keys(xs)]).toEqual([[3, 2], ["0", "1"]])
})
