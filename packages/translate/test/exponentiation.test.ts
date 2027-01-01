import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm as term } from "./support/scalar-terms.ts"

const recorded = recordings(import.meta.url)

/** T-P0-62: `a ** b` in the real Lean compiler against a FRESH Node run of the same TypeScript.
 *
 * `**` lowers to the `Math.pow` libCall (it lowered to `floorDiv` until T-P0-52, `2 ** 3` = 0 in the model and 8 in
 * Node, then was refused TSL-E214); the translator emits `TsLean.Math.pow`, which is `JsNum.pow`: the exact
 * special-value steps of ECMA-262 Number::exponentiate and exact safe powers. Each row runs the fixture function in
 * Node and turns the answer into a `#guard` on the emitted Lean. Rows marked `model` are where the model fails on
 * purpose instead of guessing: a fraction or an erased value (`nonIntegral`), an unsafe power
 * (`unsupported`). The Node answer is still computed and pinned. */

const REL = "packages/translate/test/fixtures/exponentiation/input.ts"
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

interface Row {
  readonly fn: string
  readonly args: readonly number[]
  /** Node's documented answer (checked against the fresh run). */
  readonly node: number
  /** The model's failure when it does not give Node's value. */
  readonly model?: "nonIntegral" | "unsupported"
}

const ROWS: readonly Row[] = [
  // exact safe powers
  { fn: "power", args: [2, 10], node: 1024 },
  { fn: "power", args: [2, 3], node: 8 },
  { fn: "power", args: [-3, 3], node: -27 },
  { fn: "power", args: [10, 15], node: 1e15 },
  { fn: "power", args: [3, 33], node: 5559060566555523 },
  { fn: "power", args: [-2, 52], node: 4503599627370496 },
  { fn: "power", args: [-1, 9007199254740991], node: -1 },
  // Number::exponentiate steps 1-3: a NaN or zero exponent, a NaN base
  { fn: "power", args: [0, 0], node: 1 },
  { fn: "power", args: [NaN, 0], node: 1 },
  { fn: "power", args: [Infinity, 0], node: 1 },
  { fn: "power", args: [0.5, 0], node: 1 },
  { fn: "power", args: [2, NaN], node: NaN },
  { fn: "power", args: [1, NaN], node: NaN },
  { fn: "power", args: [NaN, 2], node: NaN },
  // The last digit is the engine's: Node 22 answers 0.000009999999999999999 and Node 26 0.00001 (T-P6-830). The model gives neither.
  { fn: "power", args: [10, -5], node: 10 ** -5, model: "nonIntegral" },
  { fn: "power", args: [1e21, 6], node: 1e21 ** 6, model: "unsupported" },
  // an infinite base (steps 4-5) or exponent (steps 6-9)
  { fn: "power", args: [Infinity, -1], node: 0 },
  { fn: "power", args: [-Infinity, 3], node: -Infinity },
  { fn: "power", args: [-Infinity, 2], node: Infinity },
  { fn: "power", args: [-Infinity, -3], node: -0 },
  { fn: "power", args: [1, Infinity], node: NaN },
  { fn: "power", args: [1, -Infinity], node: NaN },
  { fn: "power", args: [-1, Infinity], node: NaN },
  { fn: "power", args: [2, Infinity], node: Infinity },
  { fn: "power", args: [2, -Infinity], node: 0 },
  { fn: "power", args: [0, Infinity], node: 0 },
  { fn: "power", args: [0, -Infinity], node: Infinity },
  // a zero base, a negative finite base under a non-integral exponent, 1 ** x
  { fn: "power", args: [0, 5], node: 0 },
  { fn: "power", args: [0, -2], node: Infinity },
  { fn: "power", args: [0, -1], node: Infinity },
  { fn: "power", args: [-0, -1], node: -Infinity },
  { fn: "power", args: [-0, -2], node: Infinity },
  { fn: "power", args: [-0, 3], node: -0 },
  { fn: "power", args: [-0, 2], node: 0 },
  { fn: "power", args: [-8, 0.5], node: NaN },
  { fn: "power", args: [1, 0.5], node: 1 },
  { fn: "power", args: [1, -3], node: 1 },
  // the model's failures
  { fn: "power", args: [2, -1], node: 0.5, model: "nonIntegral" },
  { fn: "power", args: [4, 0.5], node: 2, model: "nonIntegral" },
  { fn: "power", args: [0.5, -1], node: 2, model: "nonIntegral" },
  { fn: "power", args: [0.5, 2], node: 0.25, model: "nonIntegral" },
  { fn: "power", args: [2, 53], node: 9007199254740992, model: "unsupported" },
  { fn: "power", args: [9007199254740992, 1], node: 9007199254740992, model: "unsupported" },
  // `**` as a sub-expression
  { fn: "square", args: [7], node: 49 },
  { fn: "square", args: [-7], node: 49 },
  { fn: "square", args: [NaN], node: NaN },
  { fn: "square", args: [-Infinity], node: Infinity },
  { fn: "square", args: [0.5], node: 0.25, model: "nonIntegral" },
  { fn: "square", args: [2 ** 30], node: 2 ** 60, model: "unsupported" },
  { fn: "chain", args: [2, 3, 2], node: 512 },
  { fn: "chain", args: [2, 2, 3], node: 256 },
  { fn: "chain", args: [2, -1, 2], node: 2 },
  { fn: "chain", args: [NaN, 0, 5], node: 1 },
  { fn: "negCube", args: [2], node: -8 },
  { fn: "negCube", args: [-3], node: 27 },
  { fn: "negCube", args: [Infinity], node: -Infinity },
  { fn: "negCube", args: [0], node: -0 },
  { fn: "affine", args: [3, 2], node: 19 },
  { fn: "affine", args: [NaN, 0], node: 3 },
  { fn: "affine", args: [2, -1], node: 2, model: "nonIntegral" },
  { fn: "viaMath", args: [2, 10], node: 1024 },
  { fn: "viaMath", args: [NaN, 0], node: 1 },
  { fn: "viaMath", args: [1, Infinity], node: NaN },
  { fn: "viaMath", args: [0, -1], node: Infinity },
  { fn: "viaMath", args: [-0, -1], node: -Infinity },
  { fn: "viaMath", args: [-0, -2], node: Infinity },
  { fn: "viaMath", args: [-0, 3], node: -0 },
  { fn: "viaMath", args: [-0, 2], node: 0 },
  { fn: "sumOfSquares", args: [30], node: 55 },
  { fn: "sumOfSquares", args: [100], node: 385 },
  { fn: "sumOfSquares", args: [0], node: 0 },
  { fn: "sumOfSquares", args: [NaN], node: 0 },
]

function guardFor(row: Row, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(term).join(" ")})`
  const doc = `-- ${row.fn}(${row.args.map(String).join(", ")}) — Node: ${Object.is(row.node, -0) ? "-0" : String(row.node)}`
  if (row.model !== undefined) return `${doc}; model: ${row.model}\n#guard (match ${call}.run with | some (.error (.model .${row.model})) => true | _ => false)`
  return `${doc}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(row.node)}) | _ => false)`
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/exponentiation/tsconfig.json")
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const index = indexProgram([mod])
  const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
  return { mod, generic }
}

/** Every libCall of a function body. */
function libCalls(mod: TsirModule, name: string): Extract<TsirExpr, { k: "libCall" }>[] {
  const found: Extract<TsirExpr, { k: "libCall" }>[] = []
  const fn = mod.functions.find((f) => f.name === name)!
  walkStmts(fn.body, { expr: (e) => { if (e.k === "libCall") found.push(e) } })
  return found
}

describe("`a ** b` in the real Lean compiler against fresh Node runs (T-P0-62)", () => {
  it("lowers to the Math.pow libCall (the same node as `Math.pow(a, b)`), never a `num` operation", async () => {
    const { mod } = await fixture()
    const [power] = libCalls(mod, "power")
    const [viaMath] = libCalls(mod, "viaMath")
    expect(power).toMatchObject({ model: "lib:es/Math#pow", form: "Math.pow", receiver: null, args: [{ k: "var" }, { k: "var" }] })
    const unspanned = (e: unknown): string => JSON.stringify(e, (key, value: unknown) => (key === "span" ? undefined : value))
    expect(unspanned(power)).toBe(unspanned(viaMath))
    let numOps = 0
    walkStmts(mod.functions.find((f) => f.name === "power")!.body, { expr: (e) => { if (e.k === "num") numOps++ } })
    expect(numOps).toBe(0)
    expect(libCalls(mod, "chain").map((c) => c.args[1]!.k)).toEqual(["libCall", "var"])
    expect(moduleText(mod).join("\n")).toMatch(/TsLean\.Math\.pow a b/)
  })

  it("every row agrees with Node (or fails the model where JS computes a fraction, or the power is unsafe)", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: number[]) => number>
    for (const row of ROWS) expect(exports[row.fn]!(...row.args), `${row.fn}(${row.args.join(", ")})`).toBe(row.node)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${ROWS.map((row) => guardFor(row, generic)).join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the floorDiv answer (power(2, 3) = 0) and the pre-T-P0-62 failure of NaN ** 0 are rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const g = generic.has("power") ? " (ε := Empty)" : ""
    for (const wrong of [
      `#guard (match (power${g} (TsLean.JsNum.int 2) (TsLean.JsNum.int 3)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 0) | _ => false)`,
      `#guard (match (power${g} TsLean.JsNum.nan (TsLean.JsNum.int 0)).run with | some (.error (.model .unsupported)) => true | _ => false)`,
    ]) {
      const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`)
      expectRejected(result, FALSE_GUARD, { about: wrong })
    }
  })
})
