import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, canonicalText, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-79: the `tsAs_<tag>` narrowing of a union is a match `| .<ctor> <binder> => some <binder>` declared inside the
 * union's own namespace, where a bare identifier that names one of the union's constructors resolves to it. Before, the
 * binder was always `v`, so a variant tagged `v` (the T-P2-51 probe) emitted `| .v v => some v` and Lean rejected the
 * whole module (`Not enough arguments to 'v'`). The binder now skips every constructor name of its union, and the
 * `Option`, `some` and `none` the helpers mention are `_root_`-qualified when a constructor spells them. Each row runs
 * the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through
 * the real compiler. */

const DIR = "packages/translate/test/fixtures/union-tag-binder"
const REL = `${DIR}/input.ts`

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
/** Code units, so the value is exact. */
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

type Obj = Readonly<Record<string, unknown>>

/** A fixture value as a Lean term of its union: the constructor (named by the tag, quoted like the emitter quotes it)
 * applied to the variant record without its tag field. */
const ctor = (union: string, tag: string, fields: Obj): string => {
  const quoted = /^[A-Za-z][A-Za-z0-9']*$/.test(tag) ? tag : `«${tag}»`
  const body = Object.entries(fields).filter(([k]) => k !== "kind").map(([k, v]) => `${k} := ${num(v as number)}`).join(", ")
  return `(Union_${union}.${quoted} { ${body} })`
}

interface Row {
  readonly fn: string
  readonly union: string
  readonly arg: Obj
  readonly result: "num" | "str"
}

const rowsOf = (fns: readonly string[], union: string, args: readonly Obj[], result: Row["result"] = "num"): Row[] =>
  args.flatMap((arg) => fns.map((fn) => ({ fn, union, arg, result })))

const SHADOWS: readonly Obj[] = [{ kind: "Option", m: 1 }, { kind: "TsLean", n: 2 }, { kind: "TsLeanCorpus", o: 3 }]

const ROWS: readonly Row[] = [
  ...rowsOf(["badValue"], "Bad", [{ kind: "v", w: 7 }, { kind: "UP", z: 3 }]),
  ...rowsOf(["badTag"], "Bad", [{ kind: "v", w: 7 }, { kind: "UP", z: 3 }], "str"),
  ...rowsOf(["holeValue"], "Hole", [{ kind: "_", a: 4 }, { kind: "x", b: 5 }]),
  ...rowsOf(["primesValue"], "Primes", [{ kind: "v", p: 1 }, { kind: "v'", q: 2 }, { kind: "v''", r: 3 }]),
  ...rowsOf(["optValue"], "Opt", [{ kind: "some", m: 8 }, { kind: "none", n: 9 }]),
  ...rowsOf(["shadowValue"], "Shadow", SHADOWS),
  ...rowsOf(["shadowTag"], "Shadow", SHADOWS, "str"),
]

const guardFor = (row: Row, node: unknown): string => {
  const call = `(${row.fn} (ε := Empty) ${ctor(row.union, row.arg["kind"] as string, row.arg)})`
  const expected = row.result === "num" ? num(node as number) : str(node as string)
  return `-- ${row.fn}(${JSON.stringify(row.arg)}) — Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${expected} | _ => false)`
}

async function extracted(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly").map((o) => `${o.decl} ${o.status} ${o.codes.join(",")}`)).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

type Fn = (...args: unknown[]) => unknown

describe("a union's narrowing binder never spells one of its constructors (T-P2-79)", () => {
  it("the narrowing of a `v`-tagged variant binds a name no constructor of the union spells", async () => {
    const mod = await extracted()
    const declared = (union: string): string => canonicalText(mod, union)
    // The T-P2-51 probe: `v` is a constructor, so the binder is the next fresh name.
    expect(declared("Union_Bad")).toMatch(/inductive Union_Bad where\n {2}\| UP \(v : [^)]*\)\n {2}\| v \(v : [^)]*\)/)
    expect(declared("Union_Bad")).toMatch(/def Union_Bad\.tsAs_v : [^\n]*\n {2}\| \.v v' => some v'\n {2}\| _ => none/)
    expect(declared("Union_Bad")).toMatch(/def Union_Bad\.tsAs_UP : [^\n]*\n {2}\| \.UP v' => some v'\n/)
    // `v`, `v'` and `v''` are all constructors: the binder is `v'''`.
    expect(declared("Union_Primes")).toMatch(/def Union_Primes\.tsAs_v : [^\n]*\n {2}\| \.v v''' => some v'''\n/)
    // A union none of whose constructors shadows a name keeps the text it had (the corpus is unchanged).
    expect(declared("Union_Hole")).toMatch(/def Union_Hole\.tsAs__ : Union_Hole → Option TsLeanCorpus\.[^\n]*\n {2}\| \.«_» v => some v\n {2}\| _ => none\n/)
    expect(declared("Union_Hole")).toMatch(/def Union_Hole\.tsTag : Union_Hole → TsLean\.JsString\n {2}\| \.«_» _ => \(TsLean\.JsString\.ofUtf16 "_"\)\n/)
    // `some` and `none` are constructors: the arms build the `Option`'s, by their root names.
    expect(declared("Union_Opt")).toMatch(/def Union_Opt\.tsAs_some : [^\n]* → Option [^\n]*\n {2}\| \.some v => _root_\.Option\.some v\n {2}\| _ => _root_\.Option\.none\n/)
    // `Option` is a constructor: the narrowing's type names the root `Option`. `TsLean` and the Lean root are
    // constructors too, but a dotted name whose head is one still resolves to the global declaration (the rows below
    // elaborate), so those names keep their text.
    expect(declared("Union_Shadow")).toMatch(/def Union_Shadow\.tsTag : Union_Shadow → TsLean\.JsString\n(?: {2}[^\n]*\n)*? {2}\| \.Option _ => \(TsLean\.JsString\.ofUtf16 "Option"\)\n/)
    expect(declared("Union_Shadow")).toMatch(/def Union_Shadow\.tsAs_TsLean : Union_Shadow → _root_\.Option TsLeanCorpus\.Shapes\.Shape_\w+\n {2}\| \.TsLean v => some v\n/)
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const mod = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as Fn)(row.arg)))
    expect(guards.length).toBe(17)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "UnionTagBinderProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard asserting the other variant's result is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await extracted()
    // `badValue({ kind: "v", w: 7 })` is 7 in Node; claiming 3 (the `UP` row's result) must fail.
    const wrong = `#guard (match (badValue (ε := Empty) ${ctor("Bad", "v", { w: 7 })}).run with | some (.ok v) => v == ${num(3)} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "UnionTagBinderControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
