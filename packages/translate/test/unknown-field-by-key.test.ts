import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { fieldValueType, isUnknownType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-214: a field declared `unknown` read by a literal key (`e["v"]`, `e?.["v"]`, a constant key) is the carrier, as `e.v` is,
 * wherever a test narrowed it. Every function is run in Node (this process imports the fixture) at every nil its parameter
 * admits and at values, and each run becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/unknown-field-by-key"
const REL = `${DIR}/input.ts`

const PAYLOADS = [undefined, null, "s", "", 7, false, [], ["x", 1, null], { k: "v", w: 1 }, {}]
const record = (v: unknown): object => ({ v, n: 7 })
const RECORDS = PAYLOADS.map(record)
const STYLES = [{ date: "d" }, { time: "t" }]

/** The present first arguments of each function. */
interface Rows {
  readonly fns: readonly string[]
  readonly values: readonly unknown[]
}

const ROWS: readonly Rows[] = [
  { fns: ["notUndefined", "notNull", "neither", "present", "size", "mapped", "each", "text", "double", "isUndefined", "isNull", "values", "wrapped"], values: RECORDS },
  { fns: ["byTemplate", "byConstant", "mappedByConstant", "testedByName", "readByName"], values: RECORDS },
  { fns: ["chainUndefined", "chainNull", "chainNotUndefined", "chainNotNull", "chainPresent", "chainSize", "chainMapped", "chainText", "chainAbsent"], values: RECORDS },
  { fns: ["nested", "nestedChain"], values: [...RECORDS.map((inner) => ({ inner })), ...RECORDS.map((maybe) => ({ inner: record("i"), maybe }))] },
  { fns: ["ofElement"], values: [[], ...RECORDS.map((r) => [r])] },
  { fns: ["styled", "styledByKeys", "styledWhole", "pairStyled"], values: STYLES.flatMap((style) => STYLES.map((other) => ({ style, pair: [other, 1] }))) },
]
/** Functions that only show a value. */
const HELPERS = ["show"]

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
    case "tuple":
      return `(${type.elems.map((x, i) => term((v as readonly unknown[])[i], x, mod)).join(", ")})`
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

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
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

/** A guard per function, per nil its parameter admits and per value. */
function guards(e: Emitted, exports: Record<string, unknown>): readonly string[] {
  return ROWS.flatMap(({ fns, values }) =>
    fns.flatMap((name) => {
      const first = e.mod.functions.find((f) => f.name === name)!.params[0]!.type
      return [...nilsOf(first), ...values].map((v) => guard(e, name, [v], nodeRun(exports, name, [v])))
    }),
  )
}

const load = async (): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>

describe("a field declared `unknown` read by a literal key (T-P6-214)", () => {
  it("every row and every constant agrees with Node in the real Lean compiler, and every function has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = await load()
    expect(new Set([...ROWS.flatMap((r) => r.fns), ...HELPERS])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline facts are Node's: a nil field, or a nil receiver under `?.`, is not the value `"absent"` reads.
    expect([["notUndefined", { v: null }], ["notUndefined", {}], ["size", { v: [1] }], ["chainNotNull", null], ["chainSize", undefined]].map(([fn, arg]) => nodeRun(exports, fn as string, [arg]))).toEqual([
      { value: "null" }, { value: "absent" }, { value: 1 }, { value: "undefined" }, { value: -1 },
    ])
    const constants = e.mod.constants.filter((c) => c.name.startsWith("OF_")).map((c) => `-- ${c.name} Node: ${shown(exports[c.name])}\n#guard ${c.name} == ${term(exports[c.name], c.type, e.mod)}`)
    expect(constants).toHaveLength(3)
    const outcome = await lean(probe(e, [...guards(e, exports), ...constants]), { name: "UnknownFieldByKeyProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard that reads a nil field as another value is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const wrong = [guard(e, "notUndefined", [{ v: null, n: 0 }], { value: "absent" }), guard(e, "chainNotNull", [null], { value: "is null" })]
    const outcome = await lean(probe(e, wrong), { name: "UnknownFieldByKeyControl" })
    expect(outcome.status).not.toBe(0)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(2)
  })
})
