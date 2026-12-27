import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import * as js from "./fixtures/array-index-callbacks/input.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-30: array callbacks that read the index (`(x, i) => ..`, `reduce`'s
 * `(acc, x, i) => ..`) lower to the index-passing facade rows
 * (`TsLean.Array.everyIdxM` …, EL-COMP-014 §6), and the read-only
 * `slice`/`concat`/`includes`/`indexOf` to the same rows as the mutable ones —
 * not to the opaque externals `ext_es_ReadonlyArray_prototype_*`.
 *
 * The expected value of every guard is computed HERE by running the fixture
 * module itself in Node, so the emitted Lean is checked against JavaScript row
 * by row (index values, short-circuiting and the reached positions: a callback
 * that throws at position `j` throws in Node iff the walk reaches `j`). The one
 * kind of row where the model fails instead of answering is justified by the
 * JavaScript side: an erased `frac` element compared with an int index.
 *
 * Failing-first: before T-P2-30 every call below was an opaque external (the
 * guards cannot be evaluated) and `everyThrowAt`/`someThrowAt` were refused. */

const DIR = "packages/translate/test/fixtures/array-index-callbacks"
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
const bool = (b: boolean): string => (b ? "true" : "false")
const optNum = (v: number | undefined): string => (v === undefined ? "(none : Option JsNum)" : `(some ${num(v)})`)

const ok = (call: string, expected: string): string => `#guard match (${call}).run with | some (.ok r) => r == ${expected} | _ => false`
const fails = (call: string, reason: string): string => `#guard match (${call}).run with | some (.error (.model .${reason})) => true | _ => false`
const throws = (call: string): string => `#guard match (${call}).run with | some (.error (.thrown _)) => true | _ => false`

/** Node's answer, or `THROWN` when the JavaScript function throws. */
const THROWN = Symbol("thrown")
function node<T>(run: () => T): T | typeof THROWN {
  try {
    return run()
  } catch {
    return THROWN
  }
}

const NUM_ROWS: readonly (readonly number[])[] = [
  [],
  [0],
  [7],
  [0, 1, 2],
  [5, 1, 2],
  [0, 1, 5, 3],
  [-1, 0, 1, 2],
  [3, 2, 1, 0],
  [NaN, 1],
  [Infinity, 1, -Infinity],
  [0, -5, 2, 9],
]
const PATH_ROWS: readonly (readonly [readonly string[], readonly string[]])[] = [
  [[], []],
  [["a"], ["a"]],
  [["a"], ["a", "b"]],
  [["a", "b"], ["a"]],
  [["a", "b"], ["a", "c"]],
  [["a", "b"], ["a", "b", "c"]],
  [["x", "b"], ["a", "b", "c"]],
  [["😀", "\ud800"], ["😀", "\ud800", ""]],
  [[""], []],
]
const BOUNDS: readonly number[] = [0, 1, 2, -1, -2, -10, 10, NaN, Infinity, -Infinity, -0]

function guards(): string[] {
  const out: string[] = []
  for (const [a, b] of PATH_ROWS) {
    out.push(ok(`samePath (ε := Empty) ${strs(a)} ${strs(b)}`, bool(js.samePath(a, b))))
    out.push(ok(`isStrictPrefix (ε := Empty) ${strs(a)} ${strs(b)}`, bool(js.isStrictPrefix(a, b))))
    out.push(ok(`indices (ε := Empty) ${strs(a)}`, nums(js.indices(a))))
    out.push(ok(`dropLast (ε := Empty) ${strs(a)}`, strs(js.dropLast(a))))
  }
  for (const xs of NUM_ROWS) {
    out.push(ok(`everyAtIndex (ε := Empty) ${nums(xs)}`, bool(js.everyAtIndex(xs))))
    out.push(ok(`someBelowIndex (ε := Empty) ${nums(xs)}`, bool(js.someBelowIndex(xs))))
    out.push(ok(`findAfterFirst (ε := Empty) ${nums(xs)}`, optNum(js.findAfterFirst(xs))))
    out.push(ok(`evenPositions (ε := Empty) ${nums(xs)}`, nums(js.evenPositions([...xs]))))
    out.push(ok(`plusIndex (ε := Empty) ${nums(xs)}`, nums(js.plusIndex(xs))))
    out.push(ok(`weighted (ε := Empty) ${nums(xs)}`, num(js.weighted(xs))))
    out.push(ok(`someEven (ε := Empty) ${nums(xs)}`, bool(js.someEven(xs))))
    out.push(ok(`everyEven (ε := Empty) ${nums(xs)}`, bool(js.everyEven([...xs]))))
    for (const n of [0, 1, 2]) out.push(ok(`deep (ε := Empty) ${num(n)} ${nums(xs)}`, bool(js.deep(n, xs))))
    // A callback throwing at position j: Node throws iff the walk reaches j.
    for (const j of [-1, ...xs.map((_x, k) => k)]) {
      for (const [name, fn] of [["everyThrowAt", js.everyThrowAt], ["someThrowAt", js.someThrowAt]] as const) {
        const r = node(() => fn(xs, j))
        const call = `${name} ${nums(xs)} ${num(j)}`
        out.push(r === THROWN ? throws(call) : ok(call, bool(r)))
      }
    }
    out.push(ok(`sliceAll (ε := Empty) ${nums(xs)}`, nums(js.sliceAll(xs))))
    for (const b of BOUNDS) {
      out.push(ok(`sliceFrom (ε := Empty) ${nums(xs)} ${num(b)}`, nums(js.sliceFrom(xs, b))))
      for (const e of BOUNDS) out.push(ok(`sliceRange (ε := Empty) ${nums(xs)} ${num(b)} ${num(e)}`, nums(js.sliceRange(xs, b, e))))
    }
    out.push(ok(`concatRo (ε := Empty) ${nums(xs)} ${nums([NaN, 4])}`, nums(js.concatRo(xs, [NaN, 4]))))
    for (const x of [0, -0, 1, NaN, Infinity, 9]) {
      out.push(ok(`includesRo (ε := Empty) ${nums(xs)} ${num(x)}`, bool(js.includesRo(xs, x))))
      out.push(ok(`indexOfRo (ε := Empty) ${nums(xs)} ${num(x)}`, num(js.indexOfRo(xs, x))))
    }
  }
  // An erased frac element: `1.5 === 0` is decided (false), `1.5 < 0` is not
  // (Node compares the value the model erased), and `slice` truncates a frac
  // bound the model cannot recover.
  out.push(ok(`everyAtIndex (ε := Empty) ${nums([1.5])}`, bool(js.everyAtIndex([1.5]))))
  expect(js.someBelowIndex([1.5])).toBe(false)
  out.push(fails(`someBelowIndex (ε := Empty) ${nums([1.5])}`, "nonIntegral"))
  out.push(fails(`sliceFrom (ε := Empty) ${nums([1, 2, 3])} ${num(1.5)}`, "nonIntegral"))
  return out
}

async function extract(): Promise<{ readonly input: TsirModule; readonly shapes: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return {
    input: program.modules.find((m) => m.path === INPUT) as TsirModule,
    shapes: program.modules.find((m) => m.path === SHAPES) as TsirModule,
    outcomes,
  }
}

describe("index callbacks and read-only slice through the facade (T-P2-30)", () => {
  it("lowers every modelled shape to a facade row and matches Node in the real compiler", { timeout: 400000 }, async () => {
    const { input, outcomes } = await extract()
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#`) && o.status !== "extracted")).toEqual([])
    const emitted = moduleText(input).join("\n")
    for (const fn of ["everyIdxM", "someIdxM", "findIdxM", "filterIdxM", "mapIdxM", "reduceIdxM", "slice", "concat", "includesM", "indexOfM"]) {
      expect(emitted).toContain(`TsLean.Array.${fn} `)
    }
    expect(emitted).toContain(`TsLean.Array.everyIdxM ${namespacePrefix(INPUT)}.positiveAtEven xs`)
    expect(emitted).not.toContain("ext_es_")
    const rows = guards()
    expect(rows.length).toBeGreaterThan(1500)
    const text = `${HEADER([input])}\n${emitted}\nopen ${namespacePrefix(INPUT)}\n${rows.join("\n")}\n`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: an index shifted by one and a walk that does not stop are rejected by the same probe", { timeout: 400000 }, async () => {
    const { input } = await extract()
    expect(js.everyThrowAt([-1, 1, 2], 2)).toBe(false)
    const wrong = [
      ok(`indices (ε := Empty) ${strs(["a", "b"])}`, nums([1, 2])),
      // [-1, 1, 2]: `every` stops at position 0 (-1 >= 0 is false), so a throw
      // at position 2 is never reached (Node answers false).
      throws(`everyThrowAt ${nums([-1, 1, 2])} ${num(2)}`),
    ]
    for (const row of wrong) {
      const result = await lean(`${HEADER([input])}\n${moduleText(input).join("\n")}\nopen ${namespacePrefix(INPUT)}\n${row}\n`)
      expectRejected(result, FALSE_GUARD, { about: row })
    }
  })

  it("keeps every shape the facade does not model the opaque external, and refuses a side-effecting callback", async () => {
    const { shapes, outcomes } = await extract()
    const calls = (name: string): string[] => {
      const fn = shapes.functions.find((f) => f.name === name)!
      return (JSON.stringify(fn.body).match(/"(ext|model)":"[^"]*Array#prototype[^"]*"/g) ?? []) as string[]
    }
    // The array parameter, an optional (`number | undefined`) index, a `thisArg`.
    expect(calls("withArray")).toEqual(['"ext":"x:es/ReadonlyArray#prototype.every"'])
    expect(calls("optionalIndex")).toEqual(['"ext":"x:es/ReadonlyArray#prototype.some"'])
    expect(calls("withThisArg")).toEqual(['"ext":"x:es/ReadonlyArray#prototype.every"'])
    expect(calls("reduceWithArray")).toEqual(['"ext":"x:es/ReadonlyArray#prototype.reduce"'])
    // A predicate returning a number (JavaScript tests its truthiness).
    expect(calls("truthyIndex")).toEqual(['"ext":"x:es/ReadonlyArray#prototype.some"'])
    expect(calls("truthyValue")).toEqual(['"ext":"x:es/ReadonlyArray#prototype.every"'])
    // restParams: the rest lambda is a flagged list parameter since T-CHK-25 (T-CHK-21 refused it TSL-E230), so the lowering reaches
    // the element type of its rest list, `unknown`, which no program holds (TSL-E101).
    for (const [name, code] of [["restParams", "TSL-E101"], ["countingCalls", "TSL-E302"]] as const) {
      const outcome = outcomes.find((o) => o.decl === `v:${SHAPES}#${name}`)!
      expect(outcome.status, name).toBe("refused")
      expect(JSON.stringify(outcome), name).toContain(code)
    }
  })
})
