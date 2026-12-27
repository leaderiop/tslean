import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl, TypeofTag } from "@ts-lean/tsir"
import { DATE_VALUE_TYPE, ERROR_VALUE_TYPE, isDateValueType } from "@ts-lean/tsir/builtins"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { typeofCtorName, typeofNarrowing } from "../src/typeof-unions.ts"
import type { TypeofUnionDecl } from "../src/typeof-unions.ts"
import { HEADER, REPO, canonicalText, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-57: a union of primitive members and a `Date` (`string | Date`, tempo's `DateInput`, `tsir/0.17`) is a Lean sum
 * whose `.object` constructor carries the `Date` cell; `x instanceof Date` is the test of that constructor (realm
 * assumption 7), `false` on an absent operand, and `typeof` and it narrow both branches. Each row runs the fixture
 * function in Node (this process imports the fixture; a `Date` argument is a fresh `new Date(t)` per run) and becomes a
 * `#guard` on the emitted Lean, through the real compiler: strings (the empty one, which is falsy), valid dates and the
 * invalid date (NaN, an object still: truthy, `instanceof Date`). */

const DIR = "packages/translate/test/fixtures/string-or-date-union"
const REL = `${DIR}/input.ts`

/** A `Date` argument, by its time value. */
class At {
  readonly t: number
  constructor(t: number) {
    this.t = t
  }
}
const at = (t: number): At => new At(t)

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const DATES = [at(0), at(1709164800123), at(-62167219200001), at(Number.NaN)]
const TEXTS = ["", "2020-01-01", " 😀 "]
const SD = [...TEXTS, ...DATES]
const NILS = [undefined, null]

const ROWS: readonly Row[] = [
  ...["isDate", "isNoDate", "isText", "isObject", "kindOf", "isList", "truthy", "timeOrLength", "lengthOrTime", "objectTime", "epochDate", "date"].flatMap((fn) => SD.map((x) => ({ fn, args: [x] }))),
  ...SD.map((x) => ({ fn: "copyKeepsInput", args: [x, 5] })),
  ...[undefined, null, ...SD].flatMap((x) => ["tempoShape", "maybeIsDate", "maybeTime", "maybeTimeDirect"].map((fn) => ({ fn, args: [x] }))),
  ...[undefined, ...SD].flatMap((x) => ["", at(0)].map((y) => ({ fn: "reassigned", args: [x, y] }))),
  ...[undefined, ...SD].map((x) => ({ fn: "optionalIsDate", args: [x] })),
  ...[null, ...SD].map((x) => ({ fn: "nullableIsDate", args: [x] })),
  ...TEXTS.map((s) => ({ fn: "fromText", args: [s] })),
  ...DATES.flatMap((d) => ["fromDate", "plainIsDate"].map((fn) => ({ fn, args: [d] }))),
  ...[0, 5, -1, Number.NaN].map((t) => ({ fn: "fromEither", args: [t, "abc"] })),
  { fn: "countDates", args: [SD] },
  { fn: "countDates", args: [[]] },
  ...SD.map((x) => ({ fn: "optionTime", args: [{ date: x }] })),
  ...[undefined, ...DATES].map((d) => ({ fn: "optionalDateIsDate", args: [d] })),
  ...[...NILS, ...DATES].map((d) => ({ fn: "maybeDateIsDate", args: [d] })),
  ...[3, Number.NaN, ...DATES].map((x) => ({ fn: "numberOrDate", args: [x] })),
  ...["", "a", 0, 7, ...DATES].flatMap((x) => ["threeKinds", "dropText"].map((fn) => ({ fn, args: [x] }))),
  ...SD.flatMap((x) => ["", "ab", [], ["a", "b", "c"]].map((y) => ({ fn: "arrayOrDate", args: [x, y] }))),
  { fn: "loaded", args: [] },
  { fn: "loadedLength", args: [] },
]

const num = (v: number): string => {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (Object.is(v, -0)) throw new Error("no row holds -0")
  if (!Number.isSafeInteger(v)) throw new Error(`no row holds ${v}`)
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

interface Emitted {
  readonly mod: TsirModule
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type (a `Date` is an {@link At} or a real `Date`). */
function term(v: unknown, type: TsirType, e: Emitted): string {
  if (isDateValueType(type)) {
    const t = v instanceof Date ? v.getTime() : (v as At).t
    return Number.isNaN(t) ? "TsLean.JsDate.nanCell" : `(TsLean.JsDate.cellOfInt ${t < 0 ? `(${t})` : t})`
  }
  switch (type.k) {
    case "num":
      return num(v as number)
    case "bool":
      return String(v)
    case "str":
      return str(v as string)
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "enum") return str(v as string)
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, e)}`).join(", ")} }`
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k !== "typeofUnion") break
      const tag = typeof v as TypeofTag
      const member = decl.members.find((m) => (tag === "object" ? isDateValueType(m) || m.k === "array" : m.k === (tag === "string" ? "str" : "num")))!
      return `(${typeofCtorName(e.names, decl, tag)} ${term(v, member, e)})`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

type Fn = (...args: unknown[]) => unknown

/** The argument Node is given: every {@link At} a fresh `Date`. */
function live(v: unknown): unknown {
  if (v instanceof At) return new Date(v.t)
  if (Array.isArray(v)) return v.map(live)
  if (v !== null && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, live(x)]))
  return v
}

const shown = (v: unknown): string => (v instanceof At ? `Date(${v.t})` : v instanceof Date ? `Date(${v.getTime()})` : Array.isArray(v) ? `[${v.map(shown).join(", ")}]` : v !== null && typeof v === "object" ? JSON.stringify(v) : typeof v === "string" ? JSON.stringify(v) : String(v))

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)
  if (fn === undefined) throw new Error(`no function ${row.fn}`)
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${moduleText(e.mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

describe("`string | Date` agrees with Node in the real Lean compiler (T-P6-57)", () => {
  it("every row agrees with Node, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    const answers = ROWS.map((row) => ({ row, node: exports[row.fn]!(...row.args.map(live)) }))
    const node = (fn: string, ...args: unknown[]): unknown => exports[fn]!(...args.map(live))
    // The headline rows are real in Node: an invalid `Date` is an instance and truthy; a string and a nil are not.
    expect([node("isDate", at(Number.NaN)), node("isDate", "2020-01-01"), node("maybeIsDate", null), node("optionalIsDate", undefined)]).toEqual([true, false, false, false])
    expect([node("truthy", at(Number.NaN)), node("truthy", ""), node("isList", at(0)), node("kindOf", at(0))]).toEqual([true, false, false, "object"])
    const outcome = await lean(probe(e, answers.map(({ row, node: v }) => guardFor(row, v, e))), { name: "StringOrDateUnionProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming a string is an instance of `Date` is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "isDate", args: ["2020-01-01"] }, true, e)]), { name: "StringOrDateUnionControl" })
    expectRejected(outcome, FALSE_GUARD)
  })

  it("the test is the union's `Date` constructor, constant for a value typed `Date`; `Array.isArray` of the union is `false`", async () => {
    const e = await fixture()
    const emitted = moduleText(e.mod).join("\n")
    expect(canonicalText(e.mod, "Sum_StringOrDate")).toMatch(/inductive Sum_StringOrDate where\n {2}\| string \(v : TsLean\.JsString\)\n {2}\| object \(v : TsLean\.JsDate\.Cell\)\n/)
    expect(emitted).toMatch(/def isDate [^\n]*\n {2}do\n {4}return \([^\n]*Sum_StringOrDate\.tsTypeof x == \(TsLean\.JsString\.ofUtf16 "object"\)\)\n/)
    expect(emitted).toMatch(/def plainIsDate [^\n]*\n {2}do\n {4}return true\n/)
    expect(emitted).toMatch(/def isList [^\n]*\n {2}do\n {4}return false\n/)
    expect(emitted).toContain("no codec for Options: field date: type StringOrDate has no codec: member object: a `Date` has no tsl-value/0 encoding")
  })
})

describe("the translator refuses what has no emission, whatever the front end admits (T-P6-57)", () => {
  const altered = async (value: (x: TsirExpr, y: TsirExpr, fn: TsirModule["functions"][number]) => TsirExpr, params?: TsirType): Promise<unknown> => {
    const { mod } = await fixture()
    const fn = mod.functions.find((f) => f.name === "isDate")!
    const p = params === undefined ? fn.params[0]! : { ...fn.params[0]!, type: params }
    const x: TsirExpr = { k: "var", ref: p.id, type: p.type, span: fn.span }
    const same = { ...fn, params: [p], body: [{ k: "return" as const, value: value(x, x, fn), span: fn.span }] }
    return translate([{ ...mod, functions: [same], constants: [] }]).declarations.get(fn.id)
  }

  it("`===` of two such values: object identity (TSL-E500)", async () => {
    const outcome = await altered((l, r, fn) => ({ k: "eq", strict: true, negate: false, l, r, type: { k: "bool" }, span: fn.span }))
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E500" })
    expect((outcome as { detail: string }).detail).toContain("object identity")
  })

  it("the truthiness of an opaque value that is no `Date` (TSL-E500); a `Date`'s is `true`", async () => {
    const negated = (arg: TsirExpr, _: TsirExpr, fn: TsirModule["functions"][number]): TsirExpr => ({ k: "not", arg, type: { k: "bool" }, span: fn.span })
    expect(await altered(negated, ERROR_VALUE_TYPE)).toMatchObject({ status: "refused", code: "TSL-E500" })
    expect(await altered(negated, DATE_VALUE_TYPE)).toMatchObject({ status: "emitted" })
  })

  it("`instanceof` of a value that holds no `Date`: a string, another opaque value, a union with an array (TSL-E500)", async () => {
    const test = (arg: TsirExpr, _: TsirExpr, fn: TsirModule["functions"][number]): TsirExpr => ({ k: "typeTest", op: "instanceof", arg, value: "Date", type: { k: "bool" }, span: fn.span })
    const { mod } = await fixture()
    const arrays = mod.functions.find((f) => f.name === "arrayOrDate")!.params[1]!.type
    for (const type of [{ k: "str" }, ERROR_VALUE_TYPE, arrays, { k: "option", some: { k: "str" }, none: "undef" }] as TsirType[]) {
      const outcome = await altered(test, type)
      expect(outcome, JSON.stringify(type)).toMatchObject({ status: "refused", code: "TSL-E500" })
      expect((outcome as { detail: string }).detail).toContain("holds no `Date`")
    }
    expect(await altered(test, DATE_VALUE_TYPE)).toMatchObject({ status: "emitted" })
  })

  it("a narrowing never takes an array of strings for a `Date`, nor the reverse: one tag, two carriers", async () => {
    const { mod, names } = await fixture()
    const decls = new Map<string, TsirTypeDecl>(mod.types.map((t) => [t.id, t]))
    const named = (name: string): TypeofUnionDecl => mod.types.find((t) => t.name === name) as TypeofUnionDecl
    const ref = (decl: TypeofUnionDecl): TsirType => ({ k: "ref", decl: decl.id })
    const dates = ref(named("StringOrDate"))
    const arrays = ref(named("StringOrArray"))
    const array: TsirType = { k: "array", elem: { k: "str" }, readonly: false }
    expect(typeofNarrowing(dates, DATE_VALUE_TYPE, decls, names)).toMatch(/StringOrDate\.tsAs_object$/)
    expect(typeofNarrowing(arrays, array, decls, names)).toMatch(/StringOrArray\.tsAs_object$/)
    expect(typeofNarrowing(ref(named("StringOrNumberOrDate")), dates, decls, names)).toBeDefined()
    expect(typeofNarrowing(dates, array, decls, names)).toBeUndefined()
    expect(typeofNarrowing(arrays, DATE_VALUE_TYPE, decls, names)).toBeUndefined()
    expect(typeofNarrowing(dates, arrays, decls, names)).toBeUndefined()
    expect(typeofNarrowing(arrays, dates, decls, names)).toBeUndefined()
  })
})
