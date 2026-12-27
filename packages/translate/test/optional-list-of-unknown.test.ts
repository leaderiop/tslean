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

/** T-P6-210: a list of `unknown` values, or a record that holds one, that may be `undefined`, `null` or both, read through
 * `?.`. An absent receiver reads as `undefined`, which the carrier `TsLean.Unknown` holds itself, so the read of an `unknown`
 * element or field is the carrier, never an option of it. Every function is run in Node (this process imports the fixture) at
 * every nil its parameter admits and at values, and each run becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/optional-list-of-unknown"
const file = (name: string): string => `${DIR}/${name}.ts`

const LISTS = [[], [null], [undefined], ["a", 1], [3, "b", null], [["x", 2]], [{ k: 1 }], [true]]
const PAYLOADS = [undefined, null, "s", 7, false, ["x", 1], [], { k: "v" }]
const record = (v: unknown): object => ({ n: 7, v, xs: ["x"] })
const RECORDS = [...PAYLOADS.map(record), { n: 0, v: 1, xs: [], ys: [] }, { n: 0, v: 1, xs: [null], ys: [undefined, 1] }, { n: 0, v: 1, xs: [undefined], ys: ["y"] }]
const NESTED = [[], [[]], [[null, "b"]], [["a", 4], []]]

/** The present first arguments of each function, and its second ones. */
interface Rows {
  readonly fns: readonly string[]
  readonly values: readonly unknown[]
  readonly rest?: readonly unknown[]
}

const ROWS: readonly Rows[] = [
  { fns: ["elementUndefined", "elementNull", "element", "returned", "isUndefined", "isNull", "kind", "isList", "narrowed", "narrowedAgain", "notNull", "narrowedList", "bound", "lengthUndefined", "lengthNull", "length", "lengthOr", "count"], values: LISTS },
  { fns: ["at"], values: LISTS, rest: [-1, 0, 1, 2] },
  // The index, or the call that gives the receiver, throws on -1 in both runs: the index only when the list is present.
  { fns: ["thrown", "ofLists"], values: LISTS, rest: [-1, 0] },
  { fns: ["nested"], values: NESTED, rest: [0, 1, 2] },
  { fns: ["nestedLength", "inPlain"], values: NESTED },
  { fns: ["ofOptions"], values: [...NESTED, [undefined]] },
  { fns: ["fieldUndefined", "fieldNull", "field", "fieldKey", "fieldShown", "plainField", "listField", "listFieldLength", "optionalListField", "optionalInPlain", "fieldIs", "fieldKind", "fieldKindAgain", "fieldAgain", "fieldNotNull", "fieldList", "fieldMapped", "fieldAbsent", "fieldUndefinedOnly", "fieldBound"], values: RECORDS },
  { fns: ["smallShown"], values: PAYLOADS.map((v) => ({ v })) },
  { fns: ["innerField", "maybeField"], values: [{ inner: record("i") }, { inner: record(undefined), maybe: record(null) }, { inner: record(null), maybe: record("m") }] },
  { fns: ["elementField", "elementPlainField"], values: [[], [record(null)], [record("r"), record(1)]] },
  { fns: ["ofRecords"], values: RECORDS, rest: [-1, 0] },
]
/** Functions that only give another its value, its index or its receiver. */
const HELPERS = ["show", "pos", "lists", "records"]

const UNCHECKED_ROWS: readonly Rows[] = [
  { fns: ["element", "isUndefined", "length"], values: LISTS },
  { fns: ["nested"], values: NESTED },
  { fns: ["field"], values: PAYLOADS.map((v) => ({ v })) },
  { fns: ["elementField"], values: [[], [{ v: null }], [{ v: "r" }]] },
]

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

async function fixture(name: "input" | "unchecked"): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/${name === "input" ? "tsconfig.json" : "tsconfig.unchecked.json"}`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === file(name)) as TsirModule
  expect([...translate([mod]).declarations.values()].filter((d) => d.status === "refused")).toEqual([])
  return { mod, text: moduleText(mod).join("\n") }
}

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(e.mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x === undefined ? "undefined" : x)) ?? "undefined"
/** The emitted definition of `name`. */
const defOf = (e: Emitted, name: string): string => new RegExp(`^def (?:${name}|«${name}») [\\s\\S]*?(?=\\n(?:def |end |--|$))`, "m").exec(e.text)![0]

type Outcome = { readonly value: unknown } | "throws"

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
  const expected = node === "throws" ? "| some (.error (.thrown _)) => true" : `| some (.ok v) => v == ${term(node.value, fn.result, e.mod)}`
  return `-- ${name}(${args.map(shown).join(", ")}) Node: ${node === "throws" ? node : shown(node.value)}\n#guard (match ${call}.run with ${expected} | _ => false)`
}

/** A guard per function, per nil its parameter admits and per value, per second argument. */
function guards(e: Emitted, exports: Record<string, unknown>, rows: readonly Rows[]): readonly string[] {
  return rows.flatMap(({ fns, values, rest }) =>
    fns.flatMap((name) => {
      const first = e.mod.functions.find((f) => f.name === name)!.params[0]!.type
      return [...nilsOf(first), ...values].flatMap((v) => (rest === undefined ? [[v]] : rest.map((r) => [v, r]))).map((args) => guard(e, name, args, nodeRun(exports, name, args)))
    }),
  )
}

const load = async (name: string): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, file(name))).href)) as Record<string, unknown>
const names = (rows: readonly Rows[]): Set<string> => new Set(rows.flatMap((r) => r.fns))

describe("an optional list, or record, of `unknown` values read through `?.` (T-P6-210)", () => {
  it("every row and every constant agrees with Node in the real Lean compiler, and every function has a row", { timeout: 900000 }, async () => {
    const e = await fixture("input")
    const exports = await load("input")
    expect(new Set([...names(ROWS), ...HELPERS])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline facts are Node's: either nil reads as `undefined`, as an element that is not there does, and skips the index.
    expect([["returned", [undefined]], ["returned", [null]], ["returned", [[]]], ["returned", [[null]]], ["field", [null]], ["thrown", [null, -1]], ["thrown", [[], -1]]].map(([fn, args]) => nodeRun(exports, fn as string, args as unknown[]))).toEqual([
      { value: undefined }, { value: undefined }, { value: undefined }, { value: null }, { value: undefined }, { value: undefined }, "throws",
    ])
    const constants = e.mod.constants.map((c) => `-- ${c.name} Node: ${shown(exports[c.name])}\n#guard ${c.name} == ${term(exports[c.name], c.type, e.mod)}`)
    expect(constants).toHaveLength(6)
    const outcome = await lean(probe(e, [...guards(e, exports, ROWS), ...constants]), { name: "OptionalListOfUnknownProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("every row agrees with Node with `noUncheckedIndexedAccess` off", { timeout: 900000 }, async () => {
    const e = await fixture("unchecked")
    const exports = await load("unchecked")
    expect(new Set([...names(UNCHECKED_ROWS), "show"])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    const outcome = await lean(probe(e, guards(e, exports, UNCHECKED_ROWS)), { name: "OptionalListOfUnknownUncheckedProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard that reads a nil as `null` is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture("input")
    const outcome = await lean(probe(e, [guard(e, "returned", [null], { value: null }), guard(e, "field", [null], { value: null })]), { name: "OptionalListOfUnknownControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(2)
  })
})
