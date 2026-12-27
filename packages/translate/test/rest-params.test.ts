import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"

/** T-CHK-25 (C09.24, CCR-EL-239): a rest parameter is an ordinary LIST parameter of the Lean function, flagged `rest` in TSIR, so a call packs
 * its trailing arguments into one list (`sum(a, b, c)` is `sum [a, b, c]`, `sum()` is `sum []`, `sum(...ys)` is `sum ys`, `sum(a, ...ys)` is
 * `sum ([a] ++ ys)`) and a rest FUNCTION VALUE is adapted at each flow site against the slot it lands in (`etaRestFunction`):
 * a rest value into a fixed-arity slot packs the slot's arguments, a rest value into a rest slot is the value itself. Each row below is
 * run on real Node and in the real Lean compiler, and both must give the same number. */

const DIR = "packages/translate/test/fixtures/rest-params"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

type Fn = (...args: unknown[]) => unknown

async function extracted(): Promise<TsirModule> {
  const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return program.modules.find((m) => m.path === REL) as TsirModule
}

const num = (v: number): string => (Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")
const list = (xs: readonly number[]): string => `[${xs.map(num).join(", ")}]`

/** One call: the arguments as Node takes them and as Lean's function takes them (a rest function takes ONE list at the end). */
interface Row {
  readonly fn: string
  readonly node: readonly unknown[]
  readonly lean: readonly string[]
  /** The function's error type is fixed (it holds a record with a function field), so it takes no `(ε := Empty)`. */
  readonly fixedError?: true
}
const ys = [[], [4], [1, 2, 3]] as const
const ROWS: readonly Row[] = [
  { fn: "callLiteral", node: [1, 2, 3], lean: [num(1), num(2), num(3)] },
  { fn: "callLiteral", node: [-1, 0, 5], lean: [num(-1), num(0), num(5)] },
  { fn: "callEmpty", node: [], lean: [] },
  ...ys.map((y) => ({ fn: "callSpread", node: [y], lean: [list(y)] })),
  ...ys.map((y) => ({ fn: "callMixed", node: [10, y], lean: [num(10), list(y)] })),
  { fn: "callBoth", node: [[1, 2], [3]], lean: [list([1, 2]), list([3])] },
  { fn: "callBoth", node: [[], []], lean: [list([]), list([])] },
  ...ys.map((y) => ({ fn: "callLeading", node: [7, y], lean: [num(7), list(y)] })),
  ...ys.map((y) => ({ fn: "callOptional", node: [3, y], lean: [num(3), list(y)] })),
  ...ys.map((y) => ({ fn: "callReadonly", node: [y], lean: [list(y)] })),
  { fn: "restToFixed", node: [3, 4], lean: [num(3), num(4)] },
  { fn: "lambdaToFixed", node: [3, 4], lean: [num(3), num(4)] },
  { fn: "lambdaToFixed", node: [0, 9], lean: [num(0), num(9)] },
  ...ys.map((y) => ({ fn: "restToRest", node: [y], lean: [list(y)] })),
  ...ys.map((y) => ({ fn: "lambdaToRest", node: [y], lean: [list(y)] })),
  { fn: "callReturned", node: [5], lean: [num(5)] },
  ...ys.map((y) => ({ fn: "viaRecord", node: [y], lean: [list(y)], fixedError: true as const })),
  ...ys.flatMap((y) => [true, false].map((c) => ({ fn: "viaCond", node: [c, y], lean: [String(c), list(y)] }))),
]

describe("rest parameters: packed at the call, adapted at the flow site, and Lean agrees with Node (T-CHK-25)", () => {
  it("every declaration is extracted and emitted", async () => {
    const mod = await extracted()
    const translation = translate([mod])
    expect([...translation.declarations.values()].filter((d) => d.status !== "emitted").map((d) => d.id)).toEqual([])
    // The rows cover every exported function that is not a plain helper.
    const covered = new Set(ROWS.map((r) => r.fn))
    for (const f of mod.functions) if (!["sum", "leadingRest", "optionalRest", "readonlyRest", "applyTwo", "applyRest", "returnsRest"].includes(f.name)) expect(covered.has(f.name), f.name).toBe(true)
  })

  it("the rest parameter is one list parameter, and the call packs it", async () => {
    const mod = await extracted()
    const translation = translate([mod])
    const text = translation.files[translation.modules.get(REL)!.file]!
    const prefix = namespacePrefix(REL)
    expect(text).toContain("def sum {ε : Type} (xs : (List TsLean.JsNum))")
    expect(text).toContain(`${prefix}.sum (TsLean.List.ofArray [a, b, c])`)
    // T-BLT-35 (C03.44): the empty pack carries its list type, like every empty array literal
    expect(text).toContain(`${prefix}.sum (TsLean.List.ofArray [] : (List TsLean.JsNum))`)
    expect(text).toMatch(new RegExp(`${prefix.replace(/\./g, "\\.")}\\.sum ys\\b`))
    expect(text).toContain(`${prefix}.sum ((TsLean.List.ofArray [a]) ++ ys)`)
    // A rest value into a fixed-arity slot is adapted (the slot's two arguments are packed); into a rest slot it is passed as it is.
    expect(text).toMatch(/applyTwo \(fun p_\d+ p_\d+ => [\w.]*sum \[p_\d+, p_\d+\]\) a b/)
    expect(text).toMatch(/applyRest [\w.]*\.sum ys/)
  })

  it("elaborates in the real Lean compiler, and every row has Node's value", { timeout: 900000 }, async () => {
    const mod = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => {
      const value = exports[row.fn]!(...row.node) as number
      const erasure = row.fixedError === true ? "" : " (ε := Empty)"
      return `-- ${row.fn}(${JSON.stringify(row.node)}) — Node: ${value}\n#guard (match (${row.fn}${erasure} ${row.lean.join(" ")}).run with | some (.ok r) => decide (r = ${num(value)}) | _ => false)`
    })
    const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
    const result = await lean([header, moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n"))
    expect(result.output.split("\n").filter((l) => l.includes("error")).join("\n")).toBe("")
    expect(result.status).toBe(0)
  })

  it("control: a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await extracted()
    const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
    const wrong = `#guard (match (callLiteral (ε := Empty) ${num(1)} ${num(2)} ${num(3)}).run with | some (.ok r) => decide (r = ${num(7)}) | _ => false)`
    const result = await lean([header, moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, wrong].join("\n"))
    expectRejected(result, FALSE_GUARD)
  })
})

describe("a rest callback handed to a library call is adapted to the calling type's arity (T-CHK-25)", () => {
  const LIB = "packages/translate/test/fixtures/rest-params-library"
  it("sort's two-argument comparator packs its two arguments into the rest list, for a lambda and for a named function", async () => {
    const { program } = await extractTypeValid(`${LIB}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === `${LIB}/input.ts`) as TsirModule
    const translation = translate([mod])
    expect([...translation.declarations.values()].filter((d) => d.status !== "emitted").map((d) => d.id)).toEqual([])
    const text = translation.files[translation.modules.get(`${LIB}/input.ts`)!.file]!
    // A lambda is wrapped, never handed over as a function of ONE list where the form calls with TWO arguments.
    expect(text).toMatch(/External\.compared slice_\d+ \(fun p_\d+ p_\d+ => \(fun \(p : \(List TsLean\.JsNum\)\) => do[\s\S]*?pure sub_\d+\) \[p_\d+, p_\d+\]\)/)
    expect(text).toMatch(/External\.compared slice_\d+ \(fun p_\d+ p_\d+ => [\w.]*\.descending \[p_\d+, p_\d+\]\)/)
    // The sort gets the function after its calls (T-P6-293).
    expect(text.match(/_sort_\w+ slice_\d+ callback_\d+\n/g)).toHaveLength(2)
  })
})
