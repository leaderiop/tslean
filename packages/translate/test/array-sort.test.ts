import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import * as js from "./fixtures/array-sort/input.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-29: `Array#sort` lowers to the TsLean facade (EL-COMP-014 §7), not to
 * the opaque external `ext_es_Array_prototype_sort_*`.
 *
 * The expected value of every guard is computed HERE by running the fixture
 * module itself in Node, so the emitted Lean is checked against JavaScript
 * row by row. A row where the model fails instead of answering is justified
 * by the JavaScript side: the comparator throws (whether Node throws depends
 * on which pairs the engine compares), returns a finite non-integer (erased
 * by the model), or is inconsistent (the order is implementation-defined).
 *
 * Failing-first: before T-P2-29 every call below was the opaque external, the
 * module had externals and no guard could be evaluated. */

const DIR = "packages/translate/test/fixtures/array-sort"
const INPUT = `${DIR}/input.ts`
const SHAPES = `${DIR}/shapes.ts`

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

// A seeded LCG (seed 29): rows long enough for V8's TimSort to merge runs.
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
  ["é", "é", "e"],
]
const NUM_DEFAULT_ROWS: readonly (readonly number[])[] = [[10, 9, 1], [-1, -10, 2], [NaN, 1, Infinity, -Infinity], [3, 1, 2], [], [0], lcg(40, 29, 1000)]
const CMP_ROWS: readonly (readonly number[])[] = [[10, 9, 1], [5, -3, 0], [], [7], [Infinity, -Infinity, 0, -1], [3, NaN, 1], [1.5, 2], [2, 2, 1], lcg(70, 29, 50)]
const MOD3_ROWS: readonly (readonly number[])[] = [[5, 3, 4, 1, 2, 0, 6, 9, 7], [-1, 2, -4, 5], lcg(70, 7, 50), [3, NaN, 1]]
const LENGTH_ROWS: readonly (readonly string[])[] = [["ccc", "a", "bb", "d", "ee", "f", ""], ["😀", "ab", "c", "de"], []]
const UNION_ROWS: readonly (readonly [readonly string[], readonly string[]])[] = [
  [["b", "a"], ["c", "a"]],
  [["～"], ["😀"]],
  [[], []],
]
const THROW_ROWS: readonly (readonly number[])[] = [[1, 99], [99], [3, 1, 2], [], [99, 99]]

/** The Node answer of a comparator row, or the model failure it justifies. */
function cmpRow(fn: string, xs: readonly number[], run: (xs: number[]) => number[], cmp: (a: number, b: number) => number): string {
  const call = `${fn} ${nums(xs)}`
  const fault = comparatorFault(xs, cmp)
  if (fault === "frac") return fails(call, "nonIntegral")
  if (fault !== undefined) return fails(call, "unsupported")
  return ok(call, nums(run([...xs])))
}

function guards(): string[] {
  const out: string[] = []
  for (const xs of STR_ROWS) out.push(ok(`sortStrs (ε := Empty) ${strs(xs)}`, strs(js.sortStrs(xs))))
  for (const [a, b] of UNION_ROWS) out.push(ok(`sortedUnion (ε := Empty) ${strs(a)} ${strs(b)}`, strs(js.sortedUnion(a, b))))
  for (const xs of NUM_DEFAULT_ROWS) out.push(ok(`sortNums (ε := Empty) ${nums(xs)}`, nums(js.sortNums(xs))))
  // [1.5, 2]: Node displays 1.5; the model erased it (EL-COMP-006).
  out.push(fails(`sortNums (ε := Empty) ${nums([1.5, 2])}`, "nonIntegral"))
  for (const xs of CMP_ROWS) {
    out.push(cmpRow("sortAsc (ε := Empty)", xs, js.sortAsc, (a, b) => a - b))
    out.push(cmpRow("sortDesc (ε := Empty)", xs, js.sortDesc, (a, b) => b - a))
  }
  for (const xs of MOD3_ROWS) {
    out.push(cmpRow("sortByMod3 (ε := Empty)", xs, js.sortByMod3, (a, b) => (a % 3) - (b % 3)))
    out.push(cmpRow("sortRecords (ε := Empty)", xs, js.sortRecords, (a, b) => (a % 3) - (b % 3)))
  }
  for (const xs of LENGTH_ROWS) {
    expect(comparatorFault(xs, (a, b) => a.length - b.length)).toBeUndefined()
    out.push(ok(`sortByLength (ε := Empty) ${strs(xs)}`, strs(js.sortByLength(xs))))
  }
  for (const xs of THROW_ROWS) {
    const cmp = (a: number, b: number): number => {
      if (a === 99 || b === 99) throw "cmp"
      return a - b
    }
    const fault = comparatorFault(xs, cmp)
    if (fault === "throws") {
      // Node really throws on these rows (it has to compare the 99).
      expect(() => js.sortThrowing(xs)).toThrow()
      out.push(fails(`sortThrowing ${nums(xs)}`, "unsupported"))
    } else {
      out.push(ok(`sortThrowing ${nums(xs)}`, nums(js.sortThrowing(xs))))
    }
  }
  return out
}

describe("Array#sort through the facade (T-P2-29)", () => {
  it("lowers every modelled shape to a facade row and matches Node in the real compiler", { timeout: 400000 }, async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === INPUT) as TsirModule
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#`) && o.status !== "extracted")).toEqual([])
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain("TsLean.Array.sortDefaultStr xs")
    expect(emitted).toContain("TsLean.Array.sortDefault xs")
    expect(emitted).toContain(`TsLean.Array.sort ${namespacePrefix(INPUT)}.byMod3 xs`)
    expect(emitted).toMatch(/TsLean\.Array\.sort \(fun \(a : TsLean\.JsNum\) \(b : TsLean\.JsNum\)/)
    expect(emitted).not.toContain("ext_es_Array_prototype_sort")
    const rows = guards()
    expect(rows.length).toBeGreaterThan(40)
    const text = `${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(INPUT)}\n${rows.join("\n")}\n`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the code-POINT order (the pre-EV-11 answer) is rejected by the same probe", { timeout: 400000 }, async () => {
    const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === INPUT) as TsirModule
    const wrong = ok(`sortStrs (ε := Empty) ${strs(["～", "😀"])}`, strs(["～", "😀"]))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(INPUT)}\n${wrong}\n`)
    expectRejected(result, FALSE_GUARD)
  })

  it("keeps every shape the facade does not model the opaque external, and refuses a non-fresh receiver", async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === SHAPES) as TsirModule
    const sortCalls = (name: string): string[] => {
      const fn = mod.functions.find((f) => f.name === name)!
      return (JSON.stringify(fn.body).match(/"(ext|model)":"[^"]*sort[^"]*"/g) ?? []) as string[]
    }
    // A one-parameter comparator, boolean elements, possibly-undefined
    // elements (sorted last without a comparison), an `undefined` comparator.
    for (const name of ["sortOneParam", "sortBools", "sortOptional", "sortUndefinedCmp"]) {
      expect(sortCalls(name), name).toEqual(['"ext":"x:es/Array#prototype.sort"'])
    }
    const inPlace = outcomes.find((o) => o.decl === `v:${SHAPES}#sortInPlace`)!
    expect(inPlace.status).toBe("refused")
    expect(JSON.stringify(inPlace)).toContain("TSL-E313")
    // Reviewer: a side-effecting comparator is refused, never lowered (the
    // model's n² calls would not match the engine's call sequence).
    for (const [name, code] of [["sortCountingCalls", "TSL-E302"], ["sortRecordingCmp", "TSL-E313"]] as const) {
      const outcome = outcomes.find((o) => o.decl === `v:${SHAPES}#${name}`)!
      expect(outcome.status, name).toBe("refused")
      expect(JSON.stringify(outcome), name).toContain(code)
    }
  })
})
