import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-127: a write through `?.` to an owned local whose type holds a nil (`d?.setTime(4)`, `xs?.push(3)`,
 * `s?.add(k)`). A present value is updated in the carrier of the local's declared type, a nil stays the nil it is, and the
 * arguments are evaluated only when the local is present. Every row runs the fixture function in Node and becomes a
 * `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/nilable-local-writes"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** The model fails where Node answers (an argument that is no integer). */
  readonly fails?: true
}

const LISTS = [[], [1], [1, 2, 3]]
const over = (fns: readonly string[], values: readonly unknown[], ...rest: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v, ...rest] })))

const ROWS: readonly Row[] = [
  { fn: "setTime", args: [] },
  { fn: "add", args: [] },
  ...over(["push", "ownLength"], LISTS),
  ...over(["absentPush"], [undefined, ...LISTS], 7),
  ...over(["absentFallible"], [undefined, ...LISTS], 1),
  ...over(["lazy"], [undefined], [1], 3),
  { fn: "lazy", args: [[1], [1], 3], fails: true },
  ...over(["absentTaken"], [undefined, ...LISTS]),
  ...over(["absentBoth", "narrowedToOne"], [undefined, null, ...LISTS], 7),
  ...over(["absentTakenBoth"], [undefined, null, ...LISTS]),
  ...over(["narrowedChain"], [0, 5]),
  ...over(["narrowedPlain", "narrowedOneNil"], LISTS, 7),
  ...over(["numberKey"], [0, 5]),
  ...over(["put"], ["a", "b", "c"]),
  ...over(["cleared", "clearedSet"], ["a"]),
  ...over(["aliased"], [0, 86400000], 5),
  ...over(["converted"], LISTS, "s"),
  ...over(["looped"], [undefined, ...LISTS], [4, 5]),
  ...over(["inLambda"], LISTS),
]

/** `nullBoth` and `nullOne` with the argument itself as the local: what the test's TSIR says, in Node. */
const TWINS: Readonly<Record<string, (x: number[] | null | undefined, n: number) => unknown>> = {
  nullBoth: (x, n) => {
    const xs = x
    xs?.push(n)
    xs?.splice(0, 1)
    const last = xs?.pop()
    xs?.push(last ?? 0, n)
    return xs
  },
  nullOne: (x, n) => {
    const xs = x
    xs?.push(n)
    xs?.push(n + 1)
    return xs
  },
}
const TWIN_ROWS: readonly Row[] = [...over(["nullBoth"], [undefined, null, ...LISTS], 7), ...over(["nullOne"], [null, ...LISTS], 7)]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "set":
      return [...(v as Set<string>)].reduce((s, k) => `(TsLean.JsSet.add ${s} (TsLean.JsKey.str ${term(k, { k: "str" }, e)}))`, "TsLean.JsSet.empty")
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      // The other nil at a `T | undefined` is a wrong value in Node, never a row.
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "typeofUnion") return `(${typeofCtorName(e.names, decl, typeof v as "string")} ${term(v, { k: typeof v === "string" ? "str" : "num" }, e)})`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

const emitted = (mod: TsirModule): Emitted => ({ mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) })

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return emitted(program.modules.find((m) => m.path === REL) as TsirModule)
}

/** The module of the twins: the local of each is initialised by the parameter itself. */
function twinModule(mod: TsirModule): Emitted {
  const functions = mod.functions
    .filter((f) => f.name in TWINS)
    .map((f) => {
      const [first, ...rest] = f.body
      const x = f.params[0]!
      if (first?.k !== "let") throw new Error(`${f.name} does not start with its local`)
      return { ...f, body: [{ ...first, init: { k: "var", ref: x.id, type: x.type } as unknown as TsirExpr }, ...rest] }
    })
  return emitted({ ...mod, functions, constants: [] })
}

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

const shown = (v: unknown): string => (v instanceof Set ? JSON.stringify([...v]) : JSON.stringify(v) ?? "undefined")

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const err = e.text.includes(`def ${row.fn} {ε : Type}`) ? "(ε := Empty) " : ""
  const call = `(${row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  const expected = row.fails === true ? "| some (.error _) => true" : `| some (.ok v) => v == ${term(node, fn.result, e)}`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${call}.run with ${expected} | _ => false)`
}

/** The emitted definition of `name`. */
const defOf = (text: string, name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end |--))`, "m").exec(text)![0]

describe("a write through `?.` to a local that may be nil (T-P6-127)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set([...ROWS, ...TWIN_ROWS].map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline facts are Node's: the write is kept, and a nil stays nil.
    expect([exports["setTime"]!(), exports["push"]!([1]), exports["absentPush"]!(undefined, 7)]).toEqual([4, [1, 3], undefined])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(...structuredClone(row.args)), e))), { name: "NilableLocalWritesProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a local that is `null` stays `null`, one that is `undefined` stays `undefined`, as in Node", { timeout: 900000 }, async () => {
    const e = twinModule((await fixture()).mod)
    expect([TWINS["nullBoth"]!(null, 7), TWINS["nullBoth"]!(undefined, 7), TWINS["nullBoth"]!([1], 7)]).toEqual([null, undefined, [7, 7]])
    const outcome = await lean(probe(e, TWIN_ROWS.map((row) => guardFor(row, TWINS[row.fn]!(...(structuredClone(row.args) as [number[], number])), e))), { name: "NilableLocalWritesTwins" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: guards that drop the write, or turn `null` into `undefined`, are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = twinModule((await fixture()).mod)
    const wrong = [guardFor({ fn: "nullOne", args: [[1], 7] }, [1], e), guardFor({ fn: "nullBoth", args: [null, 7] }, undefined, e)]
    const outcome = await lean(probe(e, wrong), { name: "NilableLocalWritesControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(2)
  })

  it("a pure update is the carrier's `map`, any other runs in the present branch, and `clear` binds no value", async () => {
    const { text } = await fixture()
    const body = (name: string): string => defOf(text, name)
    expect(body("push")).toMatch(/xs := \(_root_\.Option\.map \(fun (v_\d+) => \(TsLean\.Array\.concat \1 [^\n]+\)\) xs\)/)
    expect(body("add")).toMatch(/s := \(TsLean\.Nilable\.map \(fun (v_\d+) => \(TsLean\.JsSet\.add \1 [^\n]+\)\) s\)/)
    expect(body("lazy")).toMatch(/match xs with\n +\| some v_\d+ => do\n[\s\S]*indexOf[\s\S]*\n +\| (nil_\d+) => pure \1\n/)
    for (const name of ["cleared", "clearedSet"]) expect(body(name)).toMatch(/\.map \(fun _ => /)
    // A receiver narrowed to its value is the plain update, stored in the declared carrier.
    expect(body("narrowedPlain")).toMatch(/xs := \(TsLean\.Nilable\.val \(TsLean\.Array\.concat xs_some_\d+ /)
  })
})
