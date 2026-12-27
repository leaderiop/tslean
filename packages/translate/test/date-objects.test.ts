import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DATE_VALUE_TYPE, ERROR_VALUE_TYPE, isDateValueType } from "@ts-lean/tsir/builtins"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { DATE_NO_CODEC, mentionsDate } from "../src/codec.ts"
import { translate } from "../src/translation.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-52: `Date` objects under realm.7 (spec 007 §10, D-17). A `Date` is the time-value cell `TsLean.JsDate.Cell` of
 * `lean/TsLean/Lib/Date.lean`: `new Date(t)` (TimeClip of a Number), `new Date(d)` (the slot read of ECMA-262 §21.4.2.1
 * step 4.a), `getTime` / `valueOf` and the number-hint coercions (`+d`, `-d`, `<`, `<=`), the UTC getters, `setTime` and
 * the `setUTC*` setters on a fresh receiver. Each row runs the fixture function in Node (this process imports the
 * fixture; a `Date` argument is `new Date(t)`) and becomes a `#guard` on the emitted Lean, through the real compiler:
 * NaN time values (get* on NaN is NaN, set* on NaN keeps NaN, `setUTCFullYear` starts from +0), the TimeClip edges
 * (±8.64e15 and one past), the epoch, negative times, carried fields. The documented differences are labelled rows that
 * assert the model's failure: a non-integral argument (JavaScript truncates it, the model erased it: `nonIntegral`), an
 * intermediate past 2^53 - 1 (`unsafeNumber`) and a month outside the engine's `MakeDay` range (`unsupported`); Node
 * answers NaN on every row of the last two kinds, which the test checks. */

const DIR = "packages/translate/test/fixtures/date-objects"
const REL = `${DIR}/input.ts`

type Failure = "nonIntegral" | "unsafeNumber" | "unsupported"

interface Row {
  readonly fn: string
  readonly args: readonly number[]
  readonly fails?: Failure
}

const MAX = 8.64e15
/** Time values a `Date` argument holds: the epoch and its neighbours, a leap day, a time with every field set, a
 * negative year, both ends of the time range, and NaN (an invalid date). */
const DATES = [0, 1, -1, 86399999, -86400000, 951782400000, 1709164800123, -62167219200001, MAX, -MAX, Number.NaN]
/** Numbers a constructor or `setTime` is given: the dates above, one past each end, infinities, `-0`. */
const TIMES = [...DATES, MAX + 1, -MAX - 1, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0, 1e15]
/** Receivers of the setters: a valid date, a date with every field set, a negative year, the range's upper end, NaN. */
const RECEIVERS = [0, 1709164800123, -62167219200001, MAX, -MAX, Number.NaN]
const FIELDS = [0, 1, -1, 12, 23, 24, 31, 59, 60, 999, 1000, 2024, Number.NaN, Number.POSITIVE_INFINITY]

const ROWS: readonly Row[] = [
  ...TIMES.map((t) => ({ fn: "fromTime", args: [t] })),
  ...["copied", "timeOf", "valueOfDate", "plus", "minus", "utcFields", "startOfDay"].flatMap((fn) => DATES.map((d) => ({ fn, args: [d] }))),
  ...["before", "notAfter", "sameUtcDay"].flatMap((fn) => DATES.flatMap((a) => [0, 1709164800123, Number.NaN, MAX].map((b) => ({ fn, args: [a, b] })))),
  ...RECEIVERS.flatMap((t) => TIMES.map((u) => ({ fn: "setTimeOf", args: [t, u] }))),
  ...["setMs", "setSec1", "setMin1", "setHours1", "setDate", "setMonth1", "setYear1"].flatMap((fn) => RECEIVERS.flatMap((t) => FIELDS.map((v) => ({ fn, args: [t, v] })))),
  ...RECEIVERS.flatMap((t) => [[0, 0], [59, 999], [60, 1000], [-1, -1], [30, Number.NaN]].map((a) => ({ fn: "setSec2", args: [t, ...a] }))),
  ...RECEIVERS.flatMap((t) => [[0, 0], [23, 59], [24, 60], [-1, 0], [12, Number.POSITIVE_INFINITY]].map((a) => ({ fn: "setHours2", args: [t, ...a] }))),
  ...RECEIVERS.flatMap((t) => [[0, 0, 0, 0], [23, 59, 59, 999], [24, 0, 0, 0], [0, 0, 0, -1], [1, 2, 3, Number.NaN]].map((a) => ({ fn: "setHours4", args: [t, ...a] }))),
  ...RECEIVERS.flatMap((t) => [[0, 0, 0], [59, 59, 999], [60, 60, 1000], [-1, 0, 0]].map((a) => ({ fn: "setMin3", args: [t, ...a] }))),
  ...RECEIVERS.flatMap((t) => [[0, 1], [1, 29], [1, 30], [11, 31], [12, 1], [-1, 0], [5, Number.NaN]].map((a) => ({ fn: "setMonth2", args: [t, ...a] }))),
  ...RECEIVERS.flatMap((t) => [[2024, 1, 29], [2023, 1, 29], [1970, 0, 1], [0, 0, 1], [-271821, 3, 20], [275760, 8, 13], [275760, 8, 14], [99, 0, 1], [2000, Number.NaN, 1]].map((a) => ({ fn: "setYear3", args: [t, ...a] }))),
  { fn: "fromTime", args: [0.5], fails: "nonIntegral" },
  { fn: "fromTime", args: [-1.5], fails: "nonIntegral" },
  { fn: "setTimeOf", args: [0, 2.5], fails: "nonIntegral" },
  { fn: "setHours1", args: [0, 1.5], fails: "nonIntegral" },
  { fn: "setYear3", args: [0, 2024, 0.5, 1], fails: "nonIntegral" },
  { fn: "setHours1", args: [0, 1e13], fails: "unsafeNumber" },
  { fn: "setMs", args: [0, 2 ** 53], fails: "unsafeNumber" },
  { fn: "setDate", args: [0, 1e9], fails: "unsafeNumber" },
  { fn: "setMonth1", args: [0, 1e8], fails: "unsupported" },
  { fn: "setYear1", args: [0, 1e7], fails: "unsupported" },
]

function term(v: number, type: TsirType): string {
  if (isDateValueType(type)) return Number.isNaN(v) ? "TsLean.JsDate.nanCell" : `(TsLean.JsDate.cellOfInt ${v < 0 ? `(${BigInt(v)})` : BigInt(v)})`
  if (type.k !== "num") throw new Error(`no Lean term at ${type.k}`)
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
  if (v === Number.NEGATIVE_INFINITY) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${BigInt(v)})` : BigInt(v)})`
}

function result(v: unknown): string {
  if (typeof v === "boolean") return String(v)
  if (Array.isArray(v)) return `[${v.map(result).join(", ")}]`
  return term(v as number, { k: "num" })
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** Every `libCall` / `extCall` node of a function, in order. */
function callsOf(mod: TsirModule, name: string): TsirExpr[] {
  const found: TsirExpr[] = []
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return void node.forEach(walk)
    if (typeof node !== "object" || node === null) return
    const k = (node as { k?: unknown }).k
    if (k === "libCall" || k === "extCall") found.push(node as TsirExpr)
    Object.values(node).forEach(walk)
  }
  walk(mod.functions.find((f) => f.name === name)!.body)
  return found
}

type Fn = (...args: unknown[]) => unknown

/** Node's answer for a row: a `Date` parameter is given `new Date(t)`. */
function nodeValue(exports: Record<string, Fn>, mod: TsirModule, row: Row): unknown {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  return exports[row.fn]!(...row.args.map((a, i) => (isDateValueType(fn.params[i]!.type) ? new Date(a) : a)))
}

function guardFor(row: Row, node: unknown, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i]!, p.type)).join(" ")})`
  const head = `-- ${row.fn}(${row.args.join(", ")}) — Node: ${JSON.stringify(node)}${row.fails === undefined ? "" : ` (Lean fails ${row.fails})`}`
  if (row.fails !== undefined) return `${head}\n#guard (match ${call}.run with | some (.error (.model .${row.fails})) => true | _ => false)`
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => v == ${result(node)} | _ => false)`
}

describe("`Date` objects (realm.7) in the real Lean compiler against fresh Node runs (T-P6-52)", () => {
  it("the front end records one form per member, the coercions as `valueOf`; nothing stays an external", async () => {
    const mod = await fixture()
    const forms = (name: string): unknown[] => callsOf(mod, name).map((c) => (c.k === "libCall" ? [c.model, c.form] : [c.k]))
    expect(forms("fromTime")).toEqual([["lib:es/Date#prototype.getTime", "Date.timeValue"], ["lib:es/Date#constructor", "Date.new:time"]])
    expect(forms("copied")).toEqual([["lib:es/Date#prototype.getTime", "Date.timeValue"], ["lib:es/Date#constructor", "Date.new:copy"]])
    expect(forms("plus")).toEqual([["lib:es/Date#prototype.valueOf", "Date.timeValue"]])
    expect(forms("before")).toEqual([["lib:es/Date#prototype.valueOf", "Date.timeValue"], ["lib:es/Date#prototype.valueOf", "Date.timeValue"]])
    expect(forms("setHours4")).toEqual([["lib:es/Date#prototype.setUTCHours", "Date.setUTC"], ["lib:es/Date#constructor", "Date.new:time"]])
    expect(forms("utcFields").map((f) => (f as string[])[1])).toEqual(Array(8).fill("Date.getUTC"))
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain("(d : TsLean.JsDate.Cell)")
    // an absent optional argument is `none` (the date's own field), a present one `some`
    expect(emitted).toMatch(/← TsLean\.JsDate\.setUTCHours \(← TsLean\.JsDate\.ofTime t\) h none none none\n|TsLean\.JsDate\.setUTCHours [^\n]* h none none none/)
    expect(emitted).toMatch(/TsLean\.JsDate\.setUTCHours [^\n]* h \(some m\) \(some s\) \(some ms\)/)
    expect(emitted).not.toContain("ext_es_Date")
  })

  it("every row agrees with Node (the labelled rows assert the model's failure)", { timeout: 900000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const mod = await fixture()
    // The headline rows are real in Node: TimeClip at both ends, NaN kept by a setter, `setUTCFullYear` from +0 on NaN.
    expect(exports.fromTime!(MAX)).toBe(MAX)
    expect(exports.fromTime!(MAX + 1)).toBeNaN()
    expect(exports.setHours1!(Number.NaN, 1)).toBeNaN()
    expect(exports.setYear1!(Number.NaN, 2000)).toBe(Date.UTC(2000, 0, 1))
    expect(exports.startOfDay!(new Date(1709164800123))).toBe(Date.UTC(2024, 1, 29))
    // The labelled differences are real: Node truncates a fractional argument; it answers NaN on the others.
    expect(exports.fromTime!(0.5)).toBe(0)
    for (const row of ROWS.filter((r) => r.fails === "unsafeNumber" || r.fails === "unsupported")) expect(nodeValue(exports, mod, row), row.fn).toBeNaN()
    const guards = ROWS.map((row) => guardFor(row, nodeValue(exports, mod, row), mod))
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const outcome = await lean(text, { name: "DateObjectsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
  })

  it("control: a guard claiming the epoch is a Wednesday is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const wrong = `#guard (match (utcFields (ε := Empty) (TsLean.JsDate.cellOfInt 0)).run with | some (.ok v) => v == [TsLean.JsNum.int 1970, TsLean.JsNum.int 0, TsLean.JsNum.int 1, TsLean.JsNum.int 3, TsLean.JsNum.int 0, TsLean.JsNum.int 0, TsLean.JsNum.int 0, TsLean.JsNum.int 0] | _ => false)`
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "DateObjectsControl" })
    expectRejected(outcome, FALSE_GUARD)
  })
})

describe("a `Date` has no tsl-value/0 codec (T-P6-52): the DRT never builds one, so realm.7 rests on its located reliances", () => {
  const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
  const NUM: TsirType = { k: "num" }
  const id = (name: string): `t:${string}#${string}` => `t:p.ts#${name}`
  const record = (name: string, fields: readonly { readonly name: string; readonly type: TsirType }[]) =>
    ({ k: "record", id: id(name), name, exact: true, fields: fields.map((f) => ({ name: f.name, type: f.type, optional: false, readonly: false })) }) as never
  const one = (name: string, params: Record<string, TsirType>) => functionOf("p.ts", name, { params, result: NUM, body: [{ k: "return", value: { k: "lit", value: 1, type: NUM, span: SPAN } }] as never })

  it("mentionsDate sees the cell inside elements, options, tuples, maps and functions, and no other opaque value", () => {
    expect(mentionsDate(DATE_VALUE_TYPE)).toBe(true)
    expect(mentionsDate({ k: "array", elem: DATE_VALUE_TYPE, readonly: true })).toBe(true)
    expect(mentionsDate({ k: "option", some: DATE_VALUE_TYPE, none: "undef" } as never)).toBe(true)
    expect(mentionsDate({ k: "tuple", elems: [NUM, DATE_VALUE_TYPE] } as never)).toBe(true)
    expect(mentionsDate({ k: "map", key: { k: "str" }, value: DATE_VALUE_TYPE } as never)).toBe(true)
    expect(mentionsDate({ k: "fn", params: [], result: DATE_VALUE_TYPE, throws: null } as never)).toBe(true)
    expect(mentionsDate(ERROR_VALUE_TYPE)).toBe(false)
    expect(mentionsDate({ k: "array", elem: NUM, readonly: true })).toBe(false)
    expect(isDateValueType(ERROR_VALUE_TYPE)).toBe(false)
  })

  it("a record holding one is a codec comment with the reason; an oracle position of that type is refused", () => {
    const types = [record("Stamp", [{ name: "at", type: DATE_VALUE_TYPE }]), record("Ok", [{ name: "n", type: NUM }])]
    const translation = translate([moduleOf("p.ts", { types, functions: [one("takesDate", { d: DATE_VALUE_TYPE }), one("takesStamp", { s: { k: "ref", decl: id("Stamp") } as never }), one("takesNum", { n: NUM })] })])
    const file = translation.files[translation.modules.get("p.ts")!.file]!
    expect(file).toContain("-- no codec for Stamp: ")
    expect(file).toContain(DATE_NO_CODEC)
    expect(file).toContain("def enc_Record_Ok ")
    expect(file).not.toMatch(/def (enc|dec)_Record_Stamp /)
    const refused = new Map(translation.oracle.map((e) => [e.key.replace(/.*#/, ""), e.refused]))
    expect(refused.get("takesDate")).toBe(DATE_NO_CODEC)
    expect(refused.get("takesStamp")).not.toBeNull()
    expect(refused.get("takesNum")).toBeNull()
  })
})
