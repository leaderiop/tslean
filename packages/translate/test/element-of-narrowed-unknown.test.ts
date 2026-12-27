import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { fieldValueType, isUnknownType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-215: an element of an `unknown` value that `Array.isArray` narrowed (the checker types it `any`) is the carrier wherever it
 * is read: tested, returned, bound to a name, read again as a list; so are the elements `filter` keeps of such a list and the
 * values of an object read in place. Every function is run in Node (this process imports the fixture) on lists of every kind and
 * on values that are no list, and each run becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/element-of-narrowed-unknown"
const REL = `${DIR}/input.ts`

const LISTS = [
  [], [undefined], [null], ["s"], ["", "b"], [7, null], [null, "x", undefined], [false, 1, "z", null], [[]], [["in", null]], [[null], "b"], [[undefined, 2, [3]]],
  [{ k: "v", w: null }], [{}, null],
]
const VALUES: readonly unknown[] = [undefined, null, "s", 7, true, { k: "v", w: [1], n: null }, ...LISTS]

/** The first arguments of each function, and the other ones where it takes them. */
interface Rows {
  readonly fns: readonly string[]
  readonly values: readonly unknown[]
  readonly rest?: readonly unknown[]
  /** Does the run on the first argument leave the model: an own-key read of an element that is no object, or of a key it does not
   * own (`TsLean.Unknown.ownFields`, `getProp`)? It is a model failure then, whatever Node gives, never a value. */
  readonly outside?: (value: unknown) => boolean
}

const first = (v: unknown): unknown => (Array.isArray(v) ? v[0] : undefined)
const isObject = (v: unknown): boolean => typeof v === "object" && v !== null

const ROWS: readonly Rows[] = [
  {
    fns: [
      "ofParameter", "ofEarlyReturn", "isNull", "isUndefined", "text", "presentOnly", "switched", "included", "inner", "innerMapped", "innerEach", "innerSome", "innerCounts",
      "returned", "held", "arm", "bound", "boundList", "boundTwice", "boundShorthand", "boundArm", "assigned", "pattern", "listName", "listNameMapped", "listAssigned", "listAtUnknown", "listAtUnknownLet", "inCallback",
      "listStated", "listStatedLet", "listStatedPattern", "innerStated", "innerStatedPattern", "innerStatedOfName",
      "reboundParameter", "reboundKey", "reboundObject", "kept", "keptTwice", "keptFirst", "keptReturned", "keptName", "keptEach", "valuesOfInner",
    ],
    values: VALUES,
  },
  { fns: ["own"], values: VALUES, outside: (v) => first(v) !== undefined && first(v) !== null && !isObject(first(v)) },
  { fns: ["keysUntested", "valuesUntested", "ownUntested"], values: VALUES, outside: (v) => Array.isArray(v) && !isObject(first(v)) },
  { fns: ["ofField", "ofKey", "ofChain", "kind", "innerOfField", "boundAtUnknown", "reboundField", "keptOfField", "keptOfValues"], values: VALUES.map((v) => ({ v, n: 1 })) },
  {
    fns: ["ofLocal", "ofElement", "double", "innerOfElement", "boundOfElement", "patternOfElement", "rebound", "keptOfElement", "valuesOfElement", "keysOfElement", "reboundRecord"],
    values: [[], ...VALUES.map((v) => [v])],
  },
  { fns: ["literalAtUnknown"], values: [0, 1] },
  { fns: ["reboundRecordKey"], values: VALUES.map((v) => [v]), rest: ["k"], outside: (xs) => isObject(first(xs)) && !Array.isArray(first(xs)) && !Object.hasOwn(first(xs) as object, "k") },
  { fns: ["ofMember", "valuesOfMember"], values: VALUES.map((v) => [v, 1]) },
  { fns: ["readUntested"], values: VALUES, rest: ["k"], outside: (v) => Array.isArray(v) && !(isObject(first(v)) && Object.hasOwn(first(v) as object, "k")) },
]
/** Functions that only show or test a value. */
const HELPERS = ["show", "isKey", "isRecord"]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
}

const text = (s: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`

/** The carrier's term of any value. */
function carrier(v: unknown): string {
  if (v === undefined) return "TsLean.Unknown.undef"
  if (v === null) return "TsLean.Unknown.null"
  if (typeof v === "boolean") return `(TsLean.Unknown.bool ${v})`
  if (typeof v === "number") return `(TsLean.Unknown.num (TsLean.JsNum.int (${v})))`
  if (typeof v === "string") return `(TsLean.Unknown.str ${text(v)})`
  if (Array.isArray(v)) return `(TsLean.Unknown.arr [${v.map(carrier).join(", ")}])`
  return `(TsLean.Unknown.obj [${Object.entries(v as object).map(([k, x]) => `(${text(k)}, ${carrier(x)})`).join(", ")}])`
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  if (isUnknownType(type)) return carrier(v)
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return text(v as string)
    case "undef":
      return "()"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "tuple":
      return `(${(v as unknown[]).map((x, i) => term(x, type.elems[i]!, mod)).join(", ")})`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      // The other nil at a type that holds one is a wrong value in Node, never a row.
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, mod)
      if (decl?.k === "record") {
        const held = v as Record<string, unknown>
        return `{ ${decl.fields.map((f) => `${f.name} := ${term(held[f.name], fieldValueType(f), mod)}`).join(", ")} }`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

/** The nils a parameter's type admits. */
const nilsOf = (type: TsirType): readonly unknown[] => (type.k !== "option" ? [] : type.none === "both" ? [undefined, null] : [type.none === "undef" ? undefined : null])

async function modules(config = "tsconfig.json"): Promise<readonly TsirModule[]> {
  const { program, outcomes } = await recorded(`${DIR}/${config}`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  return program.modules
}

async function fixture(config?: string): Promise<Emitted> {
  const mod = (await modules(config)).find((m) => m.path === REL) as TsirModule
  expect([...translate([mod]).declarations.values()].filter((d) => d.status === "refused")).toEqual([])
  return { mod, text: moduleText(mod).join("\n") }
}

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(e.mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x === undefined ? "undefined" : x)) ?? "undefined"
/** The emitted definition of `name`. */
const defOf = (e: Emitted, name: string): string => new RegExp(`^def (?:${name}|«${name}») [\\s\\S]*?(?=\\n(?:def |end |--|$))`, "m").exec(e.text)![0]

type Outcome = { readonly value: unknown } | "throws" | "model failure"

function nodeRun(exports: Record<string, unknown>, fn: string, args: readonly unknown[]): Outcome {
  try {
    return { value: (exports[fn] as (...args: readonly unknown[]) => unknown)(...args) }
  } catch {
    return "throws"
  }
}

function guard(e: Emitted, name: string, args: readonly unknown[], node: Outcome): string {
  const fn = e.mod.functions.find((f) => f.name === name)!
  const err = defOf(e, name).includes("{ε : Type}") ? "(ε := Empty) " : ""
  const call = `(${defOf(e, name).split(" ")[1]} ${err}${fn.params.map((p, i) => term(args[i], p.type, e.mod)).join(" ")})`
  const expected = node === "model failure" ? "| some (.error (.model _)) => true" : node === "throws" ? "| some (.error (.thrown _)) => true" : fn.result.k === "map"
        ? `| some (.ok v) => TsLean.Unknown.obj (TsLean.JsMap.ownEntries v) == ${carrier(node.value)}`
        : `| some (.ok v) => v == ${term(node.value, fn.result, e.mod)}`
  return `-- ${name}(${args.map(shown).join(", ")}) ${typeof node === "string" ? node : `Node: ${shown(node.value)}`}\n#guard (match ${call}.run with ${expected} | _ => false)`
}

/** A guard per function, per nil its parameter admits and per value. */
function guards(e: Emitted, exports: Record<string, unknown>): readonly string[] {
  return ROWS.flatMap(({ fns, values, rest = [], outside }) =>
    fns.flatMap((name) => {
      const parameter = e.mod.functions.find((f) => f.name === name)!.params[0]!.type
      return [...nilsOf(parameter), ...values].map((v) => guard(e, name, [v, ...rest], outside?.(v) === true ? "model failure" : nodeRun(exports, name, [v, ...rest])))
    }),
  )
}

const load = async (): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>

describe("an element of an `unknown` value narrowed by `Array.isArray` (T-P6-215)", () => {
  it("every row and every constant agrees with Node in the real Lean compiler, and every function has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = await load()
    expect(new Set([...ROWS.flatMap((r) => r.fns), ...HELPERS])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline facts are Node's: an element past the end is `undefined`, and a nil one is no text.
    expect([["ofParameter", []], ["ofParameter", [null]], ["bound", [["a"]]], ["inner", [["a", "b"]]], ["kept", [null, "a"]], ["keysUntested", [null]]].map(([fn, arg]) => nodeRun(exports, fn as string, [arg]))).toEqual([
      { value: "undefined" }, { value: "null" }, { value: "object" }, { value: 2 }, { value: ["a"] }, "throws",
    ])
    const constants = e.mod.constants.map((c) => `-- ${c.name} Node: ${shown(exports[c.name])}\n#guard ${c.name} == ${term(exports[c.name], c.type, e.mod)}`)
    expect(constants).toHaveLength(4)
    const outcome = await lean(probe(e, [...guards(e, exports), ...constants]), { name: "ElementOfNarrowedUnknownProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("with `noUncheckedIndexedAccess` off, every row agrees with Node too: `any` and `unknown` admit the element that is not there", { timeout: 900000 }, async () => {
    const e = await fixture("tsconfig.unchecked.json")
    const outcome = await lean(probe(e, guards(e, await load())), { name: "ElementOfNarrowedUnknownUnchecked" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("an element at a place of another type has no conversion", async () => {
    const mod = (await modules()).find((m) => m.path === `${DIR}/refused.ts`) as TsirModule
    const { declarations } = translate([mod])
    const refused = mod.functions.flatMap(({ id, name }) => {
      const outcome = declarations.get(id as string)
      return outcome?.status === "refused" ? [[name, outcome.code]] : []
    })
    expect(refused).toEqual(["argument", "kept", "named", "returned"].map((name) => [name, "TSL-E512"]))
  })

  it("control: a guard that reads an element as another value is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const wrong = [guard(e, "ofParameter", [[null]], { value: "undefined" }), guard(e, "bound", [[]], { value: "null" }), guard(e, "kept", [[null]], { value: ["null"] })]
    const outcome = await lean(probe(e, wrong), { name: "ElementOfNarrowedUnknownControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })
})
