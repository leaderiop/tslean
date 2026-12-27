import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { isMonadic } from "../src/expr.ts"
import { runConstant, show } from "../src/model-run.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-20: `<`, `<=`, `>`, `>=` on two strings are the UTF-16 code-unit order (`TsLean.JsString.lt` …, pure), and on a
 * `string | number` operand ECMA-262 IsLessThan (`TsLean.JsStrNum.lt` …: two strings by code units, otherwise
 * StringToNumber and the number order, NaN false). Each row runs the fixture function in Node (this process imports the
 * fixture) and becomes a `#guard` on the emitted Lean, through the real compiler; the grid covers non-BMP characters
 * (EV-11), lone surrogates, proper prefixes and the mixed pairs of the task's pitfalls (`"10" < 9` false, `"10" < "9"`
 * true, `"abc" < 1` and `1 < "abc"` both false). The module constants go through the translator's reference run
 * (`model-run.ts`), which must agree with Node, and refuse the one that leaves the number model. */

const REL = "packages/front/test/fixtures/string-relational-comparison/input.ts"
const TSCONFIG = "packages/front/test/fixtures/string-relational-comparison/tsconfig.json"

type Kind = "str" | "num" | "bool" | "SN" | "Level"

const SIGNATURES: Readonly<Record<string, { readonly params: readonly Kind[]; readonly result: Kind }>> = {
  compareStrings: { params: ["str", "str"], result: "num" },
  lessThan: { params: ["str", "str"], result: "num" },
  lt: { params: ["str", "str"], result: "bool" },
  le: { params: ["str", "str"], result: "bool" },
  gt: { params: ["str", "str"], result: "bool" },
  ge: { params: ["str", "str"], result: "bool" },
  beforeM: { params: ["str"], result: "bool" },
  levelBelow: { params: ["Level", "Level"], result: "bool" },
  compareSegments: { params: ["SN", "SN"], result: "num" },
  mixedLt: { params: ["SN", "SN"], result: "bool" },
  mixedLe: { params: ["SN", "SN"], result: "bool" },
  mixedGt: { params: ["SN", "SN"], result: "bool" },
  mixedGe: { params: ["SN", "SN"], result: "bool" },
  stringAboveUnion: { params: ["str", "SN"], result: "bool" },
  between: { params: ["str", "str", "str"], result: "bool" },
  maxString: { params: ["str", "str"], result: "str" },
}

/** Code-unit order: empty, a proper prefix and its extension, case, a non-BMP character against U+FF01 and U+FFFF (EV-11),
 * lone surrogates of each half, numeric strings. */
const STRINGS = ["", "a", "ab", "abc", "B", "b", "\u{1F600}", "！", "￿", "\uD800", "\uDC00", "a\uD800", "10", "9", "m"]
/** Mixed operands: numeric strings that order differently as strings and as numbers, a non-numeric string (NaN), white
 * space, `Infinity`, and numbers including NaN and both infinities. */
const SN_VALUES: readonly (string | number)[] = ["10", "9", "abc", "", " 12 ", "Infinity", "-1", 9, 10, 1, 0, -3, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
const LEVELS = ["low", "mid", "high"]

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const pairs = <T>(xs: readonly T[]): (readonly [T, T])[] => xs.flatMap((a) => xs.map((b) => [a, b] as const))
const ROWS: Row[] = [
  ...["lt", "le", "gt", "ge", "compareStrings", "lessThan", "maxString"].flatMap((fn) => pairs(STRINGS).map((args) => ({ fn, args }))),
  ...STRINGS.map((s) => ({ fn: "beforeM", args: [s] })),
  ...pairs(LEVELS).map((args) => ({ fn: "levelBelow", args })),
  ...["mixedLt", "mixedLe", "mixedGt", "mixedGe", "compareSegments"].flatMap((fn) => pairs(SN_VALUES).map((args) => ({ fn, args }))),
  ...STRINGS.flatMap((s) => SN_VALUES.map((v) => ({ fn: "stringAboveUnion", args: [s, v] }))),
  ...[["a", "b", "c"], ["a", "a", "b"], ["b", "a", "c"], ["a", "c", "c"], ["", "\u{1F600}", "￿"]].map((args) => ({ fn: "between", args })),
]

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

function num(v: number): string {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
  if (v === Number.NEGATIVE_INFINITY) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}

/** Code units, so a lone surrogate half is exact. */
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

function term(kind: Kind, v: unknown): string {
  switch (kind) {
    case "num":
      return num(v as number)
    case "bool":
      return String(v as boolean)
    case "str":
    case "Level":
      return str(v as string)
    case "SN":
      return typeof v === "string" ? `(Sum_StringOrNumber.string ${str(v)})` : `(Sum_StringOrNumber.number ${num(v as number)})`
  }
}

const shown = (v: unknown): string => (typeof v === "number" && !Number.isFinite(v) ? String(v) : JSON.stringify(v))

function guardFor(row: Row, node: unknown): string {
  const signature = SIGNATURES[row.fn]!
  const call = `(${row.fn} (ε := Empty) ${row.args.map((arg, k) => term(signature.params[k]!, arg)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(signature.result, node)} | _ => false)`
}

const extracted = (async (): Promise<TsirModule> => {
  const { program } = await recorded(TSCONFIG)
  return program.modules.find((m) => m.path === REL) as TsirModule
})()

type Fn = (...args: unknown[]) => unknown

/** The emitted body of one function, from its `def` line to the next `def`. */
function defText(emitted: string, fn: string): string {
  const start = emitted.indexOf(`def ${fn} `)
  expect(start, fn).toBeGreaterThanOrEqual(0)
  const end = emitted.indexOf("\ndef ", start + 1)
  return emitted.slice(start, end < 0 ? undefined : end)
}

describe("relational comparison on strings and string | number operands agrees with Node in the real Lean compiler (T-P6-20)", () => {
  it("two strings are the pure code-unit order; a union operand is matched into JsStrNum and bound once", async () => {
    const mod = await extracted
    const emitted = moduleText(mod).join("\n")
    for (const op of ["lt", "le", "gt", "ge"]) {
      const body = defText(emitted, op)
      expect(body, op).toContain(`TsLean.JsString.${op} a b`)
      expect(body, op).not.toContain("JsStrNum")
      expect(body, op).not.toContain("←")
    }
    expect(defText(emitted, "levelBelow")).toContain("TsLean.JsString.lt a b")
    const mixed = defText(emitted, "mixedLt")
    expect(mixed).toMatch(/let rel\w* ← TsLean\.JsStrNum\.lt \(match a with \| [\w.]*\.Sum_StringOrNumber\.string (\w+) => TsLean\.JsStrNum\.str \1 \| [\w.]*\.Sum_StringOrNumber\.number \1 => TsLean\.JsStrNum\.num \1\) \(match b with/)
    // A string against a union: the string by its constructor, the union by the match.
    expect(defText(emitted, "stringAboveUnion")).toMatch(/TsLean\.JsStrNum\.gt \(TsLean\.JsStrNum\.str s\) \(match b with/)
    // `isMonadic` agrees: pure on two strings, monadic once an operand is a union.
    const relOf = (fn: string) => JSON.parse(JSON.stringify(mod.functions.find((f) => f.name === fn)!.body), (_k, v: unknown) => v) as unknown
    const findRel = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(findRel).find((x) => x !== undefined)
      if (value !== null && typeof value === "object") return (value as { k?: unknown }).k === "rel" ? value : Object.values(value).map(findRel).find((x) => x !== undefined)
      return undefined
    }
    const decls = new Map(mod.types.map((t) => [t.id as string, t] as const))
    expect(isMonadic(findRel(relOf("lt")) as never, decls as never)).toBe(false)
    expect(isMonadic(findRel(relOf("levelBelow")) as never, decls as never)).toBe(false)
    expect(isMonadic(findRel(relOf("beforeM")) as never, decls as never)).toBe(false)
    expect(isMonadic(findRel(relOf("mixedLt")) as never, decls as never)).toBe(true)
    expect(isMonadic(findRel(relOf("stringAboveUnion")) as never, decls as never)).toBe(true)
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const mod = await extracted
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    // The task's pitfalls, pinned against Node before the rows are built from it.
    expect([exports.mixedLt!("10", 9), exports.mixedLt!("10", "9"), exports.mixedLt!("abc", 1), exports.mixedLt!(1, "abc"), exports.lt!("\u{1F600}", "￿")]).toEqual([false, true, false, false, true])
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as Fn)(...row.args)))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "StringRelationalProbe", runTimeoutMs: 400000 })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("the module constants: the reference run agrees with Node, refuses the fraction, and Lean holds Node's values", { timeout: 600000 }, async () => {
    const mod = await extracted
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    const index = indexProgram([mod])
    const translation = translate([mod])
    const outcome = (name: string) => translation.declarations.get(`v:${REL}#${name}`)!
    const emittedConstants = ["ORDERED", "ASTRAL_FIRST", "SEGMENT_ORDER", "SEGMENT_STRINGS", "NAN_NEVER_LE", "NUMBER_GE", "SAME_NOT_ABOVE", "SAME_STRING_LE", "SAME_STRING_NOT_LT", "SAME_STRING_GE", "SAME_STRING_NOT_GT"]
    for (const name of emittedConstants) {
      const constant = mod.constants.find((c) => c.name === name)!
      const run = runConstant(constant, index)
      expect(run.verdict.k, name).toBe("completes")
      expect(show(run.value!), name).toBe(String(node[name]))
      expect(outcome(name).status, name).toBe("emitted")
    }
    expect([node["SEGMENT_ORDER"], node["SEGMENT_STRINGS"], node["NAN_NEVER_LE"], node["NUMBER_GE"], node["SAME_NOT_ABOVE"], node["SAME_STRING_LE"], node["SAME_STRING_NOT_LT"], node["SAME_STRING_GE"], node["SAME_STRING_NOT_GT"]]).toEqual([1, -1, false, false, false, true, false, true, false])
    const fraction = runConstant(mod.constants.find((c) => c.name === "FRACTION_SEGMENT")!, index)
    expect(fraction.verdict.k).toBe("fails")
    expect(fraction.verdict.k === "fails" ? fraction.verdict.why : "").toBe("`<a non-integral number> > 1` leaves the verified model: a non-integral number, whose value the model erases (at 43:7)")
    const refused = outcome("FRACTION_SEGMENT")
    expect(refused.status === "refused" && refused.code === "TSL-E502" && /leaves the verified model/.test(refused.detail), JSON.stringify(refused)).toBe(true)
    const guards = emittedConstants.map((name) => (typeof node[name] === "boolean" ? `#guard (${name} == ${String(node[name])})` : `#guard decide (${name} = ${num(node[name] as number)})`))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "StringRelationalConstants" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("a number operand (a TSIR `rel` of another producer: the checker rejects `number > string | number`, TS2365) is `JsStrNum.num` and agrees with Node's IsLessThan", { timeout: 600000 }, async () => {
    const mod = await extracted
    /** `stringAboveUnion` with its first parameter `s` retyped `number`: every `l:s` read and the parameter itself. */
    const retype = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(retype)
      if (value === null || typeof value !== "object") return value
      const o = value as Record<string, unknown>
      if ((o.k === "var" && o.ref === "l:s") || (o.id === "l:s" && "type" in o)) return { ...o, type: { k: "num" } }
      return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, retype(v)]))
    }
    const probe = { ...mod, functions: mod.functions.map((f) => (f.name === "stringAboveUnion" ? (retype(f) as typeof f) : f)) }
    const emitted = moduleText(probe).join("\n")
    expect(defText(emitted, "stringAboveUnion")).toMatch(/TsLean\.JsStrNum\.gt \(TsLean\.JsStrNum\.num s\) \(match b with/)
    const rows = [9, 10, Number.NaN, Number.POSITIVE_INFINITY].flatMap((n) => SN_VALUES.map((b) => [n, b] as const))
    const guards = rows.map(([n, b]) => `-- ${shown(n)} > ${shown(b)}\n#guard (match (stringAboveUnion (ε := Empty) ${num(n)} ${term("SN", b)}).run with | some (.ok v) => v == ${String((n as number | string) > (b as number | string))} | _ => false)`)
    const result = await lean(`${HEADER([probe])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "StringRelationalNumberOperand" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard claiming the code-point order (U+FFFF before the non-BMP character) is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await extracted
    const wrong = `#guard (match (lt (ε := Empty) ${str("￿")} ${str("\u{1F600}")}).run with | some (.ok v) => v == true | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "StringRelationalControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
