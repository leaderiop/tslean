import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { translateOne } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-158: a property read of a string-keyed plain object (`Record<string, V>`, `{ [k: string]: V }`: the TSIR `map`
 * marked `plain`) is modelled: `m[k]`, `m.k`, `m?.[k]`, `m?.k` translate to `TsLean.JsMap.ownGetM`, the own value, an
 * absent key `undefined`, and a key the object does not own that `Object.prototype` defines (`toString`, `constructor`,
 * `__proto__`, …) a model failure. Each read is evaluated by the real Lean compiler (`#guard`) on the same inputs Node
 * runs, the expectation computed from Node: a number or `undefined` is the model's value, anything else (a function, the
 * prototype) the model's failure. A control row with a wrong expectation must be rejected by the same probe. */

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    noEmit: true,
    allowImportingTsExtensions: true,
    module: "nodenext",
    moduleResolution: "nodenext",
    target: "es2022",
    skipLibCheck: true,
    types: [],
    lib: ["es2022"],
  },
  include: ["input.ts"],
})

const SOURCE = `
type Lookup = Record<string, number>
export function indexRead(m: Record<string, number>, k: string): number | undefined { return m[k] }
export function fieldRead(m: Record<string, number>): number | undefined { return m.foo }
export function chainIndex(m: Record<string, number> | undefined, k: string): number | undefined { return m?.[k] }
export function chainField(m: Record<string, number> | undefined): number | undefined { return m?.foo }
export function aliasRead(m: Lookup, k: string): number | undefined { return m[k] }
export function sizeKey(m: Record<string, number>): number | undefined { return m.size }
export function protoKey(m: Record<string, number>): number | undefined { return m["__proto__"] }
export function toStringKey(m: Record<string, number>): number | undefined { return m["toString"] }
export function sigRead(m: { readonly [k: string]: number }, k: string): number | undefined { return m[k] }
export function optValue(m: Record<string, number | undefined>, k: string): number | undefined { return m[k] }
export function nestedRead(o: { readonly m: Record<string, number> }, k: string): number | undefined { return o.m[k] }
export function withDefault(m: Record<string, number>, k: string): number { return m[k] ?? -1 }
`

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

async function extract() {
  const dir = mkdtempSync(join(tmpdir(), "tsl-record-plain-map-reads-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
  writeFileSync(join(dir, "input.ts"), SOURCE)
  const { program, outcomes } = await recorded(join(dir, "tsconfig.json"), { root: dir })
  const js = (await import(pathToFileURL(join(dir, "input.ts")).href)) as Record<string, (...a: unknown[]) => unknown>
  return { module: program.modules.find((m) => m.path === "input.ts") as TsirModule, outcomes, js }
}

const NS = prefixUnder("input.ts", DEFAULT_LEAN_ROOT)

function str(s: string): string {
  const units: number[] = []
  for (let i = 0; i < s.length; i += 1) units.push(s.charCodeAt(i))
  return `(JsString.ofUnits #[${units.join(", ")}])`
}
const num = (n: number): string => `(.int (${n}))`
/** A plain object as the model's `JsMap`: its own keys in [[OwnPropertyKeys]] order (`Object.keys`), as the codec encodes it. */
function obj(o: Record<string, number | undefined>, value = "JsNum", optional = false): string {
  const entries = Object.keys(o).map((k) => {
    const v = o[k]
    const term = optional ? (v === undefined ? "none" : `(some ${num(v)})`) : num(v!)
    return `(JsKey.str ${str(k)}, ${term})`
  })
  return `(⟨[${entries.join(", ")}]⟩ : JsMap ${optional ? `(Option ${value})` : value})`
}

/** The `#guard` row of one call whose Node answer is `answer`: a number or `undefined` is the model's value (`expected`
 * as Lean), anything else (a function, the prototype object) the model's failure. */
function row(call: string, answer: unknown, total = false): string {
  if (typeof answer === "number") return `#guard match (${call}).run with | some (.ok r) => r == ${total ? num(answer) : `(some ${num(answer)} : Option JsNum)`} | _ => false`
  if (answer === undefined) return `#guard match (${call}).run with | some (.ok r) => r == (none : Option JsNum) | _ => false`
  return `#guard match (${call}).run with | some (.error (.model .unsupported)) => true | _ => false`
}

const OBJECTS: readonly Record<string, number>[] = [
  {},
  { a: 1, foo: 2 },
  { size: 7, b: 3 },
  Object.fromEntries([["__proto__", 4], ["toString", 5], ["constructor", 6]]),
  { 10: 8, 2: 9, z: 10, 0: 11 },
]
const KEYS = ["a", "foo", "b", "size", "missing", "toString", "constructor", "__proto__", "valueOf", "hasOwnProperty", "isPrototypeOf", "__defineGetter__", "0", "2", "10", "01", ""]

function guards(js: Record<string, (...a: unknown[]) => unknown>): string[] {
  const rows: string[] = []
  const call = (fn: string, ...args: string[]): string => `${fn} (ε := Empty) ${args.join(" ")}`
  for (const o of OBJECTS) {
    const m = obj(o)
    for (const k of KEYS) {
      rows.push(row(call("indexRead", m, str(k)), js.indexRead!(o, k)))
      rows.push(row(call("aliasRead", m, str(k)), js.aliasRead!(o, k)))
      rows.push(row(call("sigRead", m, str(k)), js.sigRead!(o, k)))
      rows.push(row(call("chainIndex", `(some ${m})`, str(k)), js.chainIndex!(o, k)))
      rows.push(row(call("nestedRead", `{ m := ${m} }`, str(k)), js.nestedRead!({ m: o }, k)))
      // `?? -1` on a function or the prototype is that value, not -1: the model's failure, as for the bare read.
      rows.push(row(call("withDefault", m, str(k)), js.withDefault!(o, k), true))
    }
    rows.push(row(call("fieldRead", m), js.fieldRead!(o)))
    rows.push(row(call("chainField", `(some ${m})`), js.chainField!(o)))
    rows.push(row(call("sizeKey", m), js.sizeKey!(o)))
    rows.push(row(call("protoKey", m), js.protoKey!(o)))
    rows.push(row(call("toStringKey", m), js.toStringKey!(o)))
  }
  // An absent receiver is an absent property, and the key is not read.
  rows.push(row(call("chainIndex", "(none : Option (JsMap JsNum))", str("toString")), js.chainIndex!(undefined, "toString")))
  rows.push(row(call("chainField", "(none : Option (JsMap JsNum))"), js.chainField!(undefined)))
  // A value `number | undefined`: an own `undefined` and an absent key are one `undefined` (the read is joined once).
  for (const o of [{}, { a: 1 }, { a: undefined }] as Record<string, number | undefined>[]) {
    for (const k of ["a", "b", "toString"]) rows.push(row(call("optValue", obj(o, "JsNum", true), str(k)), js.optValue!(o, k)))
  }
  return rows
}

describe("a property read of a string-keyed plain object is the modelled own-property read (T-P2-158)", () => {
  it("each form translates to `TsLean.JsMap.ownGetM`, and agrees with Node in the real compiler (a prototype-chain key a model failure)", { timeout: 400000 }, async () => {
    const { module, outcomes, js } = await extract()
    expect(outcomes.filter((o) => o.status !== "extracted" && o.decl.startsWith("v:"))).toEqual([])
    const emitted = moduleText(module).join("\n")
    expect(emitted).toContain("TsLean.JsMap.ownGetM m k")
    expect(emitted).toContain('TsLean.JsMap.ownGetM m (TsLean.JsString.ofUtf16 "foo")')
    expect(emitted).toContain('TsLean.JsMap.ownGetM m (TsLean.JsString.ofUtf16 "__proto__")')
    expect(emitted).toContain("_root_.Option.join")
    // Node's own answers: an own key, the key `size` (never an entry count), and the prototype chain.
    expect(js.sizeKey!({ a: 1, b: 2 })).toBe(undefined)
    expect(typeof js.toStringKey!({})).toBe("function")
    expect(js.protoKey!({})).toBe(Object.prototype)
    expect(js.protoKey!(Object.fromEntries([["__proto__", 4]]))).toBe(4)
    const rows = guards(js)
    expect(rows.filter((r) => r.includes(".model .unsupported")).length).toBeGreaterThan(50)
    const result = await lean(`${HEADER([module])}\n${emitted}\nopen ${NS}\n${rows.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a prototype-chain key read as `undefined`, an absent key read as a failure and an own `__proto__` read as the prototype are rejected", { timeout: 400000 }, async () => {
    const { module } = await extract()
    const wrong = [
      `#guard match (toStringKey (ε := Empty) ${obj({})}).run with | some (.ok r) => r == (none : Option JsNum) | _ => false`,
      `#guard match (indexRead (ε := Empty) ${obj({ a: 1 })} ${str("b")}).run with | some (.error (.model .unsupported)) => true | _ => false`,
      `#guard match (protoKey (ε := Empty) ${obj(Object.fromEntries([["__proto__", 4]]))}).run with | some (.error (.model .unsupported)) => true | _ => false`,
    ]
    for (const r of wrong) {
      const result = await lean(`${HEADER([module])}\n${moduleText(module).join("\n")}\nopen ${NS}\n${r}\n`)
      expectRejected(result, FALSE_GUARD, { about: r })
    }
  })
})

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const OPT = (some: TsirType, none: "undef" | "null" = "undef"): TsirType => ({ k: "option", some, none })
const PLAIN = (value: TsirType): TsirType => ({ k: "map", key: STR, value, plain: true })
const node = (k: string, type: TsirType, rest: Record<string, unknown>): TsirExpr => ({ k, type, span: SPAN, ...rest }) as unknown as TsirExpr
const local = (name: string, type: TsirType): TsirExpr => node("var", type, { ref: `l:${name}` })
const field = (obj: TsirExpr, name: string, type: TsirType, optionalChain = false): TsirExpr => node("field", type, { obj, name, optionalChain })
const index = (arr: TsirExpr, key: TsirExpr, type: TsirType): TsirExpr => node("index", type, { arr, index: key })

describe("the translator's plain-object read, from the read's type (T-P2-158)", () => {
  it("a read typed as the value (no option) narrows the option: an absent key is a model failure, never a wrong value", () => {
    const { outcome, bodyLines } = translateOne({ expr: field(local("m", PLAIN(NUM)), "foo", NUM) }, { params: { m: PLAIN(NUM) } })
    expect(outcome.status).toBe("emitted")
    const body = bodyLines.join("\n")
    expect(body).toContain('TsLean.JsMap.ownGetM m (TsLean.JsString.ofUtf16 "foo")')
    expect(body).toContain(".getDM (TsLean.failModel TsLean.ModelError.unsupported)")
  })

  it("an option-typed read keeps the option; a value `V | undefined` is joined once", () => {
    const kept = translateOne({ expr: index(local("m", PLAIN(NUM)), local("k", STR), OPT(NUM)) }, { params: { m: PLAIN(NUM), k: STR } })
    expect(kept.outcome.status).toBe("emitted")
    expect(kept.bodyLines.join("\n")).not.toContain("getDM")
    expect(kept.bodyLines.join("\n")).not.toContain("Option.join")
    const joined = translateOne({ expr: index(local("m", PLAIN(OPT(NUM))), local("k", STR), OPT(NUM)) }, { params: { m: PLAIN(OPT(NUM)), k: STR } })
    expect(joined.outcome.status).toBe("emitted")
    expect(joined.bodyLines.join("\n")).toContain("_root_.Option.join")
  })

  it("an optional-chain receiver evaluates the key only when present", () => {
    const { outcome, bodyLines } = translateOne({ expr: index(local("m", OPT(PLAIN(NUM))), local("k", STR), OPT(NUM)) }, { params: { m: OPT(PLAIN(NUM)), k: STR } })
    expect(outcome.status).toBe("emitted")
    const body = bodyLines.join("\n")
    expect(body).toMatch(/match m with\n\s+\| some present_\d+ => do\n\s+TsLean\.JsMap\.ownGetM present_\d+ k\n\s+\| none => pure none/)
  })

  it("refuses a value `V | null` (its `null` and the absent `undefined` would join) and a read at a type narrowed from the value", () => {
    const nullable = translateOne({ expr: index(local("m", PLAIN(OPT(NUM, "null"))), local("k", STR), OPT(NUM, "null")) }, { params: { m: PLAIN(OPT(NUM, "null")), k: STR } })
    expect(nullable.outcome.status === "refused" ? [nullable.outcome.code, nullable.outcome.detail] : nullable.outcome.status).toEqual(["TSL-E500", expect.stringContaining("`V | null`")])
    const narrowed = translateOne({ expr: field(local("m", PLAIN(STR)), "k", { k: "lit", value: "a" }) }, { params: { m: PLAIN(STR) } })
    expect(narrowed.outcome.status === "refused" ? [narrowed.outcome.code, narrowed.outcome.detail] : narrowed.outcome.status).toEqual(["TSL-E500", expect.stringContaining("narrowed from its value type")])
  })
})
