import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-27, ADR-EL-006 clause (e): with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` OFF, the declarations
 * the front end keeps (an index read whose use takes `undefined`, a value read of an optional field, a spread update) agree
 * with Node on out-of-range index reads and on optional fields that hold an explicit `undefined`. Each row runs the
 * fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real
 * compiler. The fixture is the front end's clause-(e) project (both flags off in its tsconfig.json); the declarations it
 * refuses (`TSL-E246`, `TSL-E201`) are asserted refused here and are never translated. */

const REL = "packages/front/test/fixtures/flag-dependent-types/input.ts"
const TSCONFIG = "packages/front/test/fixtures/flag-dependent-types/tsconfig.json"

type Kind = "num" | "bool" | "str" | "optNum" | "optStr" | "numArr" | "strArr" | "P"

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** `"error"`: Lean must NOT produce `.ok` (Node's `undefined` at a type that excludes it is not compared). */
  readonly lean?: "error"
}

interface Signature {
  readonly params: readonly Kind[]
  readonly result: Kind
}

const SIGNATURES: Readonly<Record<string, Signature>> = {
  returnsOption: { params: ["numArr", "num"], result: "optNum" },
  nullish: { params: ["numArr", "num"], result: "num" },
  nullishParen: { params: ["numArr", "num"], result: "num" },
  optionalArgument: { params: ["numArr", "num"], result: "num" },
  isUndefined: { params: ["numArr", "num"], result: "bool" },
  notEqual: { params: ["numArr", "num", "num"], result: "bool" },
  nonNull: { params: ["numArr", "num"], result: "num" },
  annotatedLocal: { params: ["numArr", "num"], result: "optNum" },
  strOption: { params: ["str", "num"], result: "optStr" },
  comparesElement: { params: ["strArr", "str"], result: "bool" },
  valueRead: { params: ["P"], result: "bool" },
  spreadUpdate: { params: ["P"], result: "P" },
}

/** Refused with both flags off (the front end's matrix in packages/front/test/flag-dependent-types.test.ts is the full one). */
const REFUSED: Readonly<Record<string, string>> = {
  needsElement: "TSL-E246",
  unannotatedLocal: "TSL-E246",
  strNeedsChar: "TSL-E246",
  assignedLocal: "TSL-E246",
  keysOfOptional: "TSL-E246",
  hasOwnOfOptional: "TSL-E246",
  hasOwnPropertyOfOptional: "TSL-E246",
  spreadMerge: "TSL-E246",
}

const INDEXES = [0, 1, 2, 3, -1, -3, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
const ARRAYS: readonly (readonly number[])[] = [[10, 20, 30], []]
const STRINGS = ["abc", "", "a\u{1F600}b"]
/** An optional field absent, present with an explicit `undefined`, and present with a value. */
const PS: readonly Record<string, unknown>[] = [{ b: 1 }, { a: undefined, b: 1 }, { a: 2, b: 1 }]

const inRange = (xs: readonly unknown[], i: number): boolean => Number.isInteger(i) && i >= 0 && i < xs.length

const ROWS: Row[] = [
  ...["returnsOption", "nullish", "nullishParen", "optionalArgument", "isUndefined", "annotatedLocal"].flatMap((fn) => ARRAYS.flatMap((xs) => INDEXES.map((i) => ({ fn, args: [xs, i] })))),
  ...ARRAYS.flatMap((xs) => INDEXES.flatMap((i) => [10, 30, 0].map((v) => ({ fn: "notEqual", args: [xs, i, v] })))),
  // `xs[i]!`: the non-null assertion (an assumption, as with the flag on): in range the element, out of range a model failure.
  ...ARRAYS.flatMap((xs) => INDEXES.map((i) => (inRange(xs, i) ? { fn: "nonNull", args: [xs, i] } : { fn: "nonNull", args: [xs, i], lean: "error" as const }))),
  ...STRINGS.flatMap((s) => INDEXES.map((i) => ({ fn: "strOption", args: [s, i] }))),
  // `xs.every((x, i) => x === s[i])`: `s[i]` past the end of `s` is `undefined`, unequal to every element.
  ...[
    [["a", "b"], "ab"],
    [["a", "b", "c"], "ab"],
    [["a", "b"], "abc"],
    [["b", "a"], "ab"],
    [[], ""],
    [["x"], ""],
  ].map((args) => ({ fn: "comparesElement", args })),
  // An optional field holding an explicit `undefined` reads as absent in both (the model has one absent value).
  ...PS.map((p) => ({ fn: "valueRead", args: [p] })),
  ...PS.map((p) => ({ fn: "spreadUpdate", args: [p] })),
]

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

function num(v: number): string {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
  if (v === Number.NEGATIVE_INFINITY) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}

/** Code units, so a lone surrogate half (an astral character indexed by unit) is exact. */
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

function term(kind: Kind, v: unknown): string {
  switch (kind) {
    case "num":
      return num(v as number)
    case "bool":
      return String(v as boolean)
    case "str":
      return str(v as string)
    case "optNum":
      return v === undefined ? "none" : `(some ${num(v as number)})`
    case "optStr":
      return v === undefined ? "none" : `(some ${str(v as string)})`
    case "numArr":
      return `[${(v as number[]).map(num).join(", ")}]`
    case "strArr":
      return `([${(v as string[]).map(str).join(", ")}] : List TsLean.JsString)`
    case "P": {
      const p = v as { a?: number; b: number }
      return `({ a := ${term("optNum", p.a)}, b := ${num(p.b)} } : Record_P)`
    }
  }
}

function guardFor(row: Row, node: unknown): string {
  const signature = SIGNATURES[row.fn] as Signature
  const call = `(${row.fn} (ε := Empty) ${row.args.map((arg, k) => term(signature.params[k] as Kind, arg)).join(" ")})`
  const shown = (v: unknown): string => (typeof v === "number" && !Number.isFinite(v) ? String(v) : (JSON.stringify(v) ?? "undefined"))
  const head = `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}`
  if (row.lean === "error") return `${head} (Lean must not be .ok)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  if (signature.result === "P") {
    const p = node as { a?: number; b: number }
    return `${head}\n#guard (match ${call}.run with | some (.ok v) => decide (v.a = ${term("optNum", p.a)} ∧ v.b = ${num(p.b)}) | _ => false)`
  }
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(signature.result, node)}) | _ => false)`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly codes: ReadonlyMap<string, readonly string[]> }> {
  const { program, outcomes } = await recorded(TSCONFIG)
  const codes = new Map<string, readonly string[]>()
  for (const outcome of outcomes) {
    if (!outcome.decl.startsWith(`v:${REL}#`)) continue
    codes.set(outcome.decl.slice(`v:${REL}#`.length), outcome.status === "extracted" ? [] : (JSON.stringify(outcome).match(/TSL-E\d{3}/g) ?? ["?"]))
  }
  const whole = program.modules.find((m) => m.path === REL) as TsirModule
  // The rows' functions only: `keysOfRequired` calls an `Object.keys` external the probe header does not declare.
  const keep = new Set([...Object.keys(SIGNATURES), "take"].map((name) => `v:${REL}#${name}`))
  return { mod: { ...whole, functions: whole.functions.filter((f) => keep.has(f.id)), externals: [] }, codes }
}

describe("clause (e) with both flags off: the kept declarations agree with Node in the real Lean compiler (T-P6-27)", () => {
  it("the fixture runs with both flags off; the refused declarations carry their codes, the rows' declarations are extracted", async () => {
    const { codes } = await extracted()
    for (const [fn, code] of Object.entries(REFUSED)) expect(codes.get(fn), fn).toContain(code)
    for (const fn of Object.keys(SIGNATURES)) expect(codes.get(fn), fn).toEqual([])
  })

  it("Node really yields `undefined` out of range and keeps an explicit `undefined` key (the cases the rows exercise)", async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: unknown[]) => unknown>
    expect((exports.returnsOption as (...args: unknown[]) => unknown)([10, 20, 30], -1)).toBeUndefined()
    expect((exports.nonNull as (...args: unknown[]) => unknown)([10, 20, 30], 3)).toBeUndefined()
    expect(Object.keys({ a: undefined, b: 1 })).toEqual(["a", "b"])
    expect(Object.keys((exports.spreadUpdate as (...args: unknown[]) => unknown)({ a: undefined, b: 2 }) as object)).toEqual(["a", "b"])
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: unknown[]) => unknown>
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as (...args: unknown[]) => unknown)(...row.args)))
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "FlagDependentTypesProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // The out-of-range reads are option-typed (`getIndex` / `JsString.get`), never narrowed with a model failure, except
    // under the non-null assertion.
    expect(emitted).toContain("TsLean.Array.getIndex xs i")
    expect(emitted).toContain("TsLean.JsString.get s i")
    expect(emitted.match(/getDM/g) ?? []).toHaveLength(1)
  })

  it("control: a guard that asserts a value for an out-of-range read is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    const wrong = "#guard (match (returnsOption (ε := Empty) [(TsLean.JsNum.int 10)] (TsLean.JsNum.int 1)).run with | some (.ok v) => decide (v = some (TsLean.JsNum.int 10)) | _ => false)"
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "FlagDependentTypesControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
