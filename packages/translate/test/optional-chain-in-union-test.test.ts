import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-187: the test of a union value that holds an optional chain (`if (i || !o?.a)` with `i: string | number | boolean`).
 * The chain is `_root_.Option.map (fun o => o.a) o`, whose untyped projection Lean postpones: a bare `match` on a term
 * that holds one was elaborated against the `Prop` of its `if` (`Decidable (match …)`), and `(o?.a ?? "").units` had no
 * type to look `units` up in. The truthiness of a union is now an applied `match`, and that of a compound string an
 * applied projection (`truthiness`). Each row runs the fixture function in Node and is a `#guard` on the emitted Lean. */

const DIR = "packages/translate/test/fixtures/optional-chain-in-union-test"
const REL = `${DIR}/input.ts`

interface O { readonly a: string; readonly n: number; readonly xs: readonly string[]; readonly p: { readonly z: string; readonly w?: string } }
type Scalar = string | number | boolean
type Value = Scalar | null | undefined | O | { readonly t: Scalar }

const scalar = (value: Scalar): string =>
  typeof value === "boolean" ? String(value)
  : typeof value === "number" ? (Number.isNaN(value) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int ${value})`)
  : `(TsLean.JsString.ofUtf16 ${JSON.stringify(value)})`
const inUnion = (value: Scalar): string => `(.${typeof value} ${scalar(value)})`

/** The Lean term of an argument: every scalar parameter is a `Text`, every object parameter an option of one. */
function term(value: Value, nilable: boolean): string {
  if (value === null || value === undefined) return !nilable ? "none" : value === null ? ".null" : ".undef"
  if (typeof value !== "object") return inUnion(value)
  const record =
    "t" in value ? `{ t := ${inUnion(value.t)} }`
    : `{ a := ${scalar(value.a)}, n := ${scalar(value.n)}, xs := [${value.xs.map(scalar).join(", ")}], p := { z := ${scalar(value.p.z)}, w := ${value.p.w === undefined ? "none" : `some ${scalar(value.p.w)}`} } }`
  return `(${nilable ? ".val" : "some"} ${record})`
}

const O_VALUES: readonly O[] = [
  { a: "", n: 0, xs: [], p: { z: "" } },
  { a: "x", n: 3, xs: ["b"], p: { z: "z", w: "w" } },
  { a: " ", n: NaN, xs: [""], p: { z: "", w: "" } },
]
const OBJ: readonly Value[] = [null, ...O_VALUES]
const TEXT: readonly Scalar[] = ["", "z", 0, 3, NaN, false, true]

const product = (...axes: readonly (readonly Value[])[]): Value[][] =>
  axes.reduce<Value[][]>((acc, axis) => acc.flatMap((row) => axis.map((v) => [...row, v])), [[]])

const OI = product(OBJ, TEXT)
const ROWS: Readonly<Record<string, readonly (readonly Value[])[]>> = {
  c1: OI,
  c2: OI,
  c4: OI,
  c5: OI,
  c6: product(OBJ, TEXT, TEXT),
  c8: OI,
  d1: OI,
  andLast: OI,
  negated: OI,
  ternary: OI,
  loop: OI,
  undef: product([undefined, ...O_VALUES], TEXT),
  bothNils: product([undefined, ...OBJ], TEXT),
  deep: OI,
  deepOptional: OI,
  element: OI,
  absent: OI,
  bound: OI,
  twice: OI,
  textField: product([null, ...TEXT.map((t) => ({ t }))], TEXT),
  nullishString: product(OBJ),
  nullishBound: product(OBJ),
  nullishNumber: OI,
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** `#guard` that the call of `fn` gives `expected`. */
const guard = (fn: string, args: readonly Value[], expected: number | boolean): string =>
  `#guard (match (${fn} (ε := Empty) ${args.map((a) => term(a, fn === "bothNils")).join(" ")}).run with | some (.ok v) => decide (v = ${scalar(expected)}) | _ => false)`

describe("the test of a union value that holds an optional chain builds in Lean (T-P6-187)", () => {
  it("every function is emitted, and a union's truthiness is an applied match", async () => {
    const mod = await fixture()
    const declarations = translate([mod]).declarations
    const statuses = [...declarations].filter(([key]) => key.startsWith("v:")).map(([key, d]) => [key.split("#")[1], d.status])
    expect(statuses.sort()).toEqual(Object.keys(ROWS).sort().map((fn) => [fn, "emitted"]))
    const text = moduleText(mod).join("\n")
    const body = (fn: string): string => text.slice(text.indexOf(`def ${fn} `), text.indexOf("\ndef ", text.indexOf(`def ${fn} `) + 1))
    // The value tested is an argument of a typed function, whether it is a term or a name.
    expect(body("c1")).toMatch(/if \(\(fun \(x : [\w.]*\.Sum_\w+\) => match x with \| \.string v => .*\) \(if /)
    expect(body("bound")).toMatch(/if \(\(fun \(x : [\w.]*\.Sum_\w+\) => match x with .*\) c\) then/)
    // A compound string is the projection's argument; a name keeps the field notation.
    expect(body("nullishString")).toContain("(TsLean.JsString.units (TsLean.Logic.nullish ")
    expect(body("c1")).toMatch(/\(!present_\d+\.units\.isEmpty\)/)
  })

  it("every row agrees with Node, in the real Lean compiler", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly Value[]) => number | boolean>
    const guards = Object.entries(ROWS).flatMap(([fn, rows]) => {
      const answers = rows.map((args) => exports[fn]!(...args))
      // Both answers of the test are observed, so no row set passes on a constant.
      expect({ fn, varies: new Set(answers).size > 1 }).toEqual({ fn, varies: true })
      return rows.map((args, i) => guard(fn, args, answers[i]!))
    })
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture()
    // `c1({ a: "x", … }, 0)` is 0 in Node.
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}\n${guard("c1", [O_VALUES[1]!, 0], 1)}\n`)
    expect(result.output).toContain("did not evaluate to `true`")
    expectRejected(result, FALSE_GUARD)
  })
})
