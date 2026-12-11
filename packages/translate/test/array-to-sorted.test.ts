import { describe, expect, it } from "vitest"
import type { TsirConst, TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { runConstant, show } from "../src/model-run.ts"
import { indexProgram } from "../src/program.ts"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import type { Key } from "./fixtures/array-to-sorted/alias.ts"
import * as js from "./fixtures/array-to-sorted/input.ts"
import { moduleOf } from "./support/translate-one.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-53: `Array#toSorted` (ECMA-262 §23.1.3.34) lowers to the TsLean facade
 * like `sort` (EL-COMP-014 §6.3, §7): `toSorted()` to `sortDefaultStr` /
 * `sortDefault`, `toSorted(cmp)` to `TsLean.Array.toSorted`. It sorts a copy, so
 * a parameter receiver extracts (no TSL-E313). An element type named in another
 * module (a primitive alias, a string-literal union, a string enum) reaches the
 * comparator-less string row, for `sort` too. The string enum lives in modules
 * this file does not import (`erasableSyntaxOnly` rejects `enum`); its expected
 * values are Node's own `toSorted`/`sort` over the enum's values.
 *
 * The expected value of every guard is computed HERE by running the fixture
 * module itself in Node, so the emitted Lean is checked against JavaScript
 * row by row. A row where the model fails instead of answering is justified
 * by the JavaScript side: the comparator throws (whether Node throws depends
 * on which pairs the engine compares), returns a finite non-integer (erased
 * by the model), or is inconsistent (the order is implementation-defined).
 *
 * Failing-first: before T-P2-53 every `toSorted` call below was the opaque
 * external `ext_es_*Array_prototype_toSorted_*` (a throwing comparator was even
 * refused TSL-E240), and the sorts over a literal union or an enum were the
 * opaque `sort` external: the module had externals and no guard could be evaluated. */

const DIR = "packages/translate/test/fixtures/array-to-sorted"
const INPUT = `${DIR}/input.ts`
const SHAPES = `${DIR}/shapes.ts`
const ENUM_SORTS = `${DIR}/enum-sorts.ts`

const isFrac = (v: number): boolean => Number.isFinite(v) && !Number.isInteger(v)

function num(v: number): string {
  if (Number.isNaN(v)) return ".nan"
  if (v === Infinity) return ".posInf"
  if (v === -Infinity) return ".negInf"
  if (isFrac(v)) return ".frac"
  expect(Number.isSafeInteger(v)).toBe(true)
  return `(.int (${Object.is(v, -0) ? 0 : v}))`
}
const nums = (xs: readonly number[]): string => `([${xs.map(num).join(", ")}] : List JsNum)`
function str(s: string): string {
  const units: number[] = []
  for (let i = 0; i < s.length; i += 1) units.push(s.charCodeAt(i))
  return `(JsString.ofUnits #[${units.join(", ")}])`
}
const strs = (xs: readonly string[]): string => `([${xs.map(str).join(", ")}] : List JsString)`

/** Why the model may not answer: what the comparator does on every ordered
 * pair (the model's `signMatrix`), then whether the signs are a total preorder. */
function comparatorFault<T>(xs: readonly T[], cmp: (a: T, b: T) => number): "throws" | "frac" | "inconsistent" | undefined {
  if (xs.length <= 1) return undefined
  const sign: number[][] = []
  for (const a of xs) {
    const row: number[] = []
    for (const b of xs) {
      let v: number
      try {
        v = cmp(a, b)
      } catch {
        return "throws"
      }
      if (isFrac(v)) return "frac"
      row.push(Number.isNaN(v) || v === 0 ? 0 : Math.sign(v))
    }
    sign.push(row)
  }
  const n = xs.length
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (sign[i]![j] !== -sign[j]![i]!) return "inconsistent"
      for (let k = 0; k < n; k += 1) if (sign[i]![j]! <= 0 && sign[j]![k]! <= 0 && sign[i]![k]! > 0) return "inconsistent"
    }
  }
  return undefined
}

const ok = (call: string, expected: string): string => `#guard match (${call}).run with | some (.ok r) => r == ${expected} | _ => false`
const fails = (call: string, reason: string): string => `#guard match (${call}).run with | some (.error (.model .${reason})) => true | _ => false`

/** A declaration whose whole body is the pure string sort of its parameter. */
const sortDefaultStrDef = (name: string): RegExp => new RegExp(`def ${name} [^\\n]*\\n(?:[^\\n]*\\n)??\\s+return \\(TsLean\\.Array\\.sortDefaultStr xs\\)`)

/** Runs a fixture function in Node and checks that it left its argument alone (`toSorted` copies). */
function copying<T, R>(run: (xs: T[]) => R, xs: readonly T[]): R {
  const arg = [...xs]
  const out = run(arg)
  expect(arg).toEqual(xs)
  return out
}

// A seeded LCG (seed 53): rows long enough for V8's TimSort to merge runs.
function lcg(n: number, seed: number, mod: number): number[] {
  let state = seed
  const out: number[] = []
  for (let k = 0; k < n; k += 1) {
    state = (state * 1103515245 + 12345) % 2147483648
    out.push(state % mod)
  }
  return out
}

const STR_ROWS: readonly (readonly string[])[] = [
  ["～", "😀"],
  ["b", "a", "c", "a"],
  [],
  ["x"],
  ["ab", "a", "", "abc"],
  ["B", "a", "A", "b"],
  ["\ud800", "\udc00", "￿", "😀", "퟿"],
  ["é", "é", "e"],
]
const NUM_DEFAULT_ROWS: readonly (readonly number[])[] = [[10, 9, 1], [-1, -10, 2], [NaN, 1, Infinity, -Infinity], [3, 1, 2], [], [0], lcg(40, 53, 1000)]
const CMP_ROWS: readonly (readonly number[])[] = [[10, 9, 1], [5, -3, 0], [], [7], [Infinity, -Infinity, 0, -1], [3, NaN, 1], [1.5, 2], [2, 2, 1], lcg(70, 53, 50)]
const MOD3_ROWS: readonly (readonly number[])[] = [[5, 3, 4, 1, 2, 0, 6, 9, 7], [-1, 2, -4, 5], lcg(70, 7, 50), [3, NaN, 1]]
const LENGTH_ROWS: readonly (readonly string[])[] = [["ccc", "a", "bb", "d", "ee", "f", ""], ["😀", "ab", "c", "de"], []]
const THROW_ROWS: readonly (readonly number[])[] = [[1, 99], [99], [3, 1, 2], [], [99, 99]]
const KEY_ROWS: readonly (readonly Key[])[] = [["～", "😀"], ["b", "a", "B", "a"], [], ["😀", "b", "～", "B", "a"]]
/** The values of `colors.ts#Color` (`red`, `blue`, `Green`). */
const COLOR_ROWS: readonly (readonly string[])[] = [["red", "blue", "Green"], ["blue", "blue"], ["Green", "red"], []]
const LOCAL_ROWS: readonly (readonly ("y" | "x" | "xy")[])[] = [["y", "xy", "x"], ["x"], []]
const DIGIT_ROWS: readonly (readonly (1 | 2 | 10)[])[] = [[10, 2, 1], [2, 2, 10], []]

/** The Node answer of a comparator row, or the model failure it justifies. */
function cmpRow(fn: string, xs: readonly number[], run: (xs: number[]) => number[], cmp: (a: number, b: number) => number): string {
  const call = `${fn} ${nums(xs)}`
  const fault = comparatorFault(xs, cmp)
  if (fault === "frac") return fails(call, "nonIntegral")
  if (fault !== undefined) return fails(call, "unsupported")
  return ok(call, nums(copying(run, xs)))
}

function guards(): string[] {
  const out: string[] = []
  for (const xs of STR_ROWS) {
    out.push(ok(`toSortedStrs (ε := Empty) ${strs(xs)}`, strs(copying(js.toSortedStrs, xs))))
    out.push(ok(`toSortedNames (ε := Empty) ${strs(xs)}`, strs(copying(js.toSortedNames, xs))))
  }
  for (const xs of NUM_DEFAULT_ROWS) {
    out.push(ok(`toSortedNums (ε := Empty) ${nums(xs)}`, nums(copying(js.toSortedNums, xs))))
    out.push(ok(`toSortedMutableParam (ε := Empty) ${nums(xs)}`, nums(copying(js.toSortedMutableParam, xs))))
  }
  // [1.5, 2]: Node displays 1.5; the model erased it (EL-COMP-006).
  out.push(fails(`toSortedNums (ε := Empty) ${nums([1.5, 2])}`, "nonIntegral"))
  for (const xs of DIGIT_ROWS) out.push(ok(`toSortedDigits (ε := Empty) ${nums(xs)}`, nums(copying(js.toSortedDigits, xs))))
  for (const xs of KEY_ROWS) {
    out.push(ok(`toSortedKeys (ε := Empty) ${strs(xs)}`, strs(copying(js.toSortedKeys, xs))))
    out.push(ok(`sortKeys (ε := Empty) ${strs(xs)}`, strs(copying(js.sortKeys, xs))))
  }
  for (const xs of LOCAL_ROWS) out.push(ok(`toSortedLocal (ε := Empty) ${strs(xs)}`, strs(copying(js.toSortedLocal, xs))))
  for (const xs of CMP_ROWS) {
    out.push(cmpRow("toSortedAsc (ε := Empty)", xs, js.toSortedAsc, (a, b) => a - b))
    out.push(cmpRow("toSortedDesc (ε := Empty)", xs, js.toSortedDesc, (a, b) => b - a))
  }
  for (const xs of MOD3_ROWS) {
    out.push(cmpRow("toSortedByMod3 (ε := Empty)", xs, js.toSortedByMod3, (a, b) => (a % 3) - (b % 3)))
    out.push(cmpRow("toSortedRecords (ε := Empty)", xs, js.toSortedRecords, (a, b) => (a % 3) - (b % 3)))
  }
  for (const xs of LENGTH_ROWS) {
    expect(comparatorFault(xs, (a, b) => a.length - b.length)).toBeUndefined()
    out.push(ok(`toSortedByLength (ε := Empty) ${strs(xs)}`, strs(copying(js.toSortedByLength, xs))))
  }
  for (const xs of THROW_ROWS) {
    const cmp = (a: number, b: number): number => {
      if (a === 99 || b === 99) throw "cmp"
      return a - b
    }
    const fault = comparatorFault(xs, cmp)
    if (fault === "throws") {
      // Node really throws on these rows (it has to compare the 99).
      expect(() => js.toSortedThrowing(xs)).toThrow()
      out.push(fails(`toSortedThrowing ${nums(xs)}`, "unsupported"))
    } else {
      out.push(ok(`toSortedThrowing ${nums(xs)}`, nums(copying(js.toSortedThrowing, xs))))
    }
  }
  return out
}

describe("Array#toSorted through the facade (T-P2-53)", () => {
  it("lowers every modelled shape to a facade row and matches Node in the real compiler", { timeout: 400000 }, async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === INPUT) as TsirModule
    // Every declaration extracts: a `toSorted` on a parameter is no receiver mutation (no TSL-E313).
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#`) && o.status !== "extracted")).toEqual([])
    const forms = (name: string): string[] => {
      const fn = mod.functions.find((f) => f.name === name)!
      return (JSON.stringify(fn.body).match(/"(form|ext)":"[^"]*(sort|Sort)[^"]*"/g) ?? []) as string[]
    }
    expect(forms("toSortedStrs")).toEqual(['"form":"Array.toSorted:default"'])
    expect(forms("toSortedMutableParam")).toEqual(['"form":"Array.toSorted:default"'])
    expect(forms("toSortedAsc")).toEqual(['"form":"Array.toSorted:cmp"'])
    expect(forms("sortKeys")).toEqual(['"form":"Array.sort:default"'])
    const emitted = moduleText(mod).join("\n")
    for (const name of ["toSortedStrs", "toSortedNames", "toSortedKeys", "toSortedLocal", "sortKeys"]) expect(emitted, name).toMatch(sortDefaultStrDef(name))
    expect(emitted).toContain("TsLean.Array.sortDefault xs")
    expect(emitted).toContain(`TsLean.Array.toSorted ${namespacePrefix(INPUT)}.byMod3 xs`)
    expect(emitted).toMatch(/TsLean\.Array\.toSorted \(fun \(a : TsLean\.JsNum\) \(b : TsLean\.JsNum\)/)
    expect(emitted).not.toContain("ext_es_")
    const rows = guards()
    expect(rows.length).toBeGreaterThan(60)
    const text = `${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(INPUT)}\n${rows.join("\n")}\n`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("an imported string `enum` element reaches the string row too, and matches Node", { timeout: 400000 }, async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === ENUM_SORTS) as TsirModule
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${ENUM_SORTS}#`) && o.status !== "extracted")).toEqual([])
    const emitted = moduleText(mod).join("\n")
    for (const name of ["toSortedColors", "sortColors"]) expect(emitted, name).toMatch(sortDefaultStrDef(name))
    const rows: string[] = []
    for (const xs of COLOR_ROWS) {
      rows.push(ok(`toSortedColors (ε := Empty) ${strs(xs)}`, strs(xs.toSorted())))
      rows.push(ok(`sortColors (ε := Empty) ${strs(xs)}`, strs([...xs].sort())))
    }
    // Code-unit order, not the declaration order: "Green" < "blue" < "red".
    expect(["red", "blue", "Green"].toSorted()).toEqual(["Green", "blue", "red"])
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(ENUM_SORTS)}\n${rows.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the code-POINT order (the pre-EV-11 answer) is rejected by the same probe", { timeout: 400000 }, async () => {
    const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === INPUT) as TsirModule
    const wrong = ok(`toSortedKeys (ε := Empty) ${strs(["～", "😀"])}`, strs(["～", "😀"]))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(INPUT)}\n${wrong}\n`)
    expect(result.status).not.toBe(0)
  })

  it("keeps every shape the facade does not model the opaque external, and refuses a side-effecting comparator", async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === SHAPES) as TsirModule
    const sortCalls = (name: string): string[] => {
      const fn = mod.functions.find((f) => f.name === name)!
      return (JSON.stringify(fn.body).match(/"(ext|model)":"[^"]*[sS]ort[^"]*"/g) ?? []) as string[]
    }
    // A one-parameter comparator, boolean elements, possibly-undefined
    // elements (sorted last without a comparison), an `undefined` comparator,
    // records without a comparator (their own `toString`).
    for (const name of ["toSortedOneParam", "toSortedBools", "toSortedOptional", "toSortedOptionalDefault", "toSortedUndefinedCmp", "toSortedRecordsDefault"]) {
      expect(sortCalls(name), name).toEqual(['"ext":"x:es/ReadonlyArray#prototype.toSorted"'])
    }
    for (const [name, code] of [["toSortedCountingCalls", "TSL-E302"], ["toSortedRecordingCmp", "TSL-E313"]] as const) {
      const outcome = outcomes.find((o) => o.decl === `v:${SHAPES}#${name}`)!
      expect(outcome.status, name).toBe("refused")
      expect(JSON.stringify(outcome), name).toContain(code)
    }
  })
})

/** The reference run of a constant's initialiser (`model-run.ts`) answers the `toSorted` forms as it answers `sort`'s
 * (`model-run.test.ts`): Lean's evaluator does not unfold the merge sort, so every comparator-less sort and every
 * comparator sort of two or more elements fails, naming the member; a comparator sort of at most one element answers. */
describe("toSorted in the reference run of a constant (T-P2-53)", () => {
  const NUM: TsirType = { k: "num" }
  const SPAN = { file: "input.ts", start: 0, end: 0, line: 3, column: 7 }
  const at = (e: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...e }) as unknown as TsirExpr
  const lit = (value: number): TsirExpr => at({ k: "lit", value })
  const arrayOf = (...values: readonly number[]): TsirExpr => at({ k: "array", items: values.map((v) => ({ k: "item", value: lit(v) })) }, { k: "array", elem: NUM, readonly: false })
  const local = (name: string): TsirExpr => at({ k: "var", ref: `l:${name}` })
  const cmp = at({ k: "lambda", params: ["a", "b"].map((p) => ({ id: `l:${p}`, name: p, type: NUM })), body: at({ k: "num", op: "sub", args: [local("a"), local("b")] }), captures: [] }, { k: "fn", params: [NUM, NUM], result: NUM, throws: null })
  const libCall = (form: string, receiver: TsirExpr, ...args: readonly TsirExpr[]): TsirExpr => at({ k: "libCall", model: `lib:es/test#${form}`, form, receiver, args }, receiver.type)
  function verdictOf(value: TsirExpr): string {
    const target = { id: "v:input.ts#C", name: "C", exported: true, type: value.type, value, span: SPAN } as unknown as TsirConst
    const { verdict, value: result } = runConstant(target, indexProgram([moduleOf("input.ts", { functions: [], constants: [target] })]))
    if (verdict.k === "completes") return `completes ${show(result)}`
    return `${verdict.k}: ${"why" in verdict ? verdict.why : ""}`
  }

  it("fails every comparator-less toSorted and every comparator toSorted of two or more elements, and answers the rest", () => {
    expect(verdictOf(libCall("Array.toSorted:default", arrayOf(2, 1)))).toMatch(/^fails: `toSorted\(\)` at /)
    expect(verdictOf(libCall("Array.toSorted:default", arrayOf()))).toMatch(/^fails: `toSorted\(\)` at /)
    expect(verdictOf(libCall("Array.toSorted:cmp", arrayOf(2, 1), cmp))).toMatch(/^fails: `toSorted\(compare\)` of 2 elements at /)
    expect(verdictOf(libCall("Array.toSorted:cmp", arrayOf(2), cmp))).toBe("completes [2]")
    expect(verdictOf(libCall("Array.toSorted:cmp", arrayOf(), cmp))).toBe("completes []")
    // `sort` keeps its own name in the reason.
    expect(verdictOf(libCall("Array.sort:default", arrayOf(2, 1)))).toMatch(/^fails: `sort\(\)` at /)
    expect(verdictOf(libCall("Array.sort:cmp", arrayOf(2, 1), cmp))).toMatch(/^fails: `sort\(compare\)` of 2 elements at /)
  })
})
