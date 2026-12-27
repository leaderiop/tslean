import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { ENDS, endGuard, leanTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-192: two terms Lean could not type.
 * - `o?.a ?? p?.a ?? ""`: the inner `??` is a `match` over options, and nothing gave its chains
 *   (`_root_.Option.map (fun o => o.a) o`, an untyped projection) a type. The `match` now carries it (`nullishOf`).
 * - `(n ?? 0) || i` at a union: the test of the left operand, a `match` on the `let` that holds it, was reduced into the
 *   value of the `let` and stuck. It is now an `Option.any` of `some` of the binding (`landedTest`).
 * Each row runs the fixture function in Node and is a `#guard` on the emitted Lean. */

const DIR = "packages/translate/test/fixtures/untyped-chain-in-nullish"
const REL = `${DIR}/input.ts`

type Scalar = string | number | boolean
interface O { readonly a: string; readonly n: number; readonly t: Scalar; readonly q?: string; readonly xs: readonly string[]; readonly p: { readonly z: string; readonly w?: string } }
type Value = Scalar | null | undefined | O | readonly Scalar[]

type Axis = readonly Value[]

const OBJECTS: readonly O[] = [
  { a: "", n: 0, t: "", xs: [], p: { z: "" } },
  { a: "x", n: 3, t: 0, q: "q", xs: ["b"], p: { z: "z", w: "w" } },
  { a: " y", n: NaN, t: true, q: "", xs: [""], p: { z: "k", w: "" } },
]
const obj: Axis = [null, ...OBJECTS]
const undefObj: Axis = [undefined, ...OBJECTS]
const bothObj: Axis = [null, undefined, ...OBJECTS]
const text: Axis = ["", "z", 0, 3, NaN, false, true]

const FUNCTIONS: Readonly<Record<string, readonly Axis[]>> = {
  left: [obj, text],
  leftValue: [obj, text],
  nested: [obj, obj],
  nestedHead: [[null, "", "h"], obj],
  nestedLength: [obj, obj],
  nestedNumber: [obj, obj],
  nestedUnion: [obj, obj, text],
  plain: [[null, 0, 3, NaN], text],
  plainTest: [[null, 0, 3, NaN], text],
  leftUnion: [obj, text],
  leftUnionPlain: [[null, ...text], text],
  leftUnionAnd: [obj, text],
  leftString: [obj, text],
  leftBound: [obj, text],
  leftNested: [obj, obj, text],
  leftMaybe: [obj, [undefined, "", "z", 0, 3, false, true]],
  leftFallible: [obj, [["z"], [0], [false]]],
  leftLoop: [obj, text],
  three: [obj, obj, obj],
  grouped: [obj, obj, obj],
  noDefault: [obj, obj],
  noDefaultBound: [obj, obj],
  noDefaultEq: [obj, obj],
  noDefaultOr: [obj, obj],
  nullLast: [obj, obj],
  oneNull: [obj],
  template: [obj, obj],
  record: [obj, obj, ["", "d"]],
  deepOptional: [obj, obj],
  element: [obj, obj],
  call: [obj, obj],
  undef: [undefObj, undefObj],
  bothNils: [bothObj, bothObj],
  bothHead: [[null, undefined, "", "h"], obj],
  bothTail: [obj, [null, undefined, "", "h"]],
  bothResult: [obj, [null, undefined, "", "h"]],
  bothOther: [[null, undefined, "", "h"], bothObj],
  fallible: [obj, obj, [["e"], [""]]],
  widened: [obj, obj],
  loop: [obj, obj],
}

const product = (axes: readonly Axis[]): Value[][] =>
  axes.reduce<Value[][]>((acc, axis) => acc.flatMap((row) => axis.map((v) => [...row, v])), [[]])

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** `#guard` that the call of `fn` gives `expected`. `NaN` has the model's derived equality: it is equal to itself. */
function guard(mod: TsirModule, name: string, args: readonly Value[], expected: Value): string {
  const fn = mod.functions.find((f) => f.name === name)!
  const terms = args.map((a, i) => leanTerm(a, fn.params[i]!.type, mod)).join(" ")
  return endGuard(`${name} (ε := Empty) ${terms}`, ENDS.value(`reprStr v == reprStr (${leanTerm(expected, fn.result, mod)} : type_of% v)`))
}

const program = (mod: TsirModule, guards: readonly string[]): string =>
  `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

describe("an optional chain under `??`, and a left operand of `||` at a union, build in Lean (T-P6-192)", () => {
  it("every function is emitted, and each of the two terms carries what Lean needs", async () => {
    const mod = await fixture()
    const declarations = translate([mod]).declarations
    const statuses = [...declarations].filter(([key]) => key.startsWith("v:")).map(([key, d]) => [key.split("#")[1], d.status])
    expect(statuses.sort()).toEqual(Object.keys(FUNCTIONS).sort().map((fn) => [fn, "emitted"]))
    const text = moduleText(mod).join("\n")
    const body = (fn: string): string => text.slice(text.indexOf(`def ${fn} `), text.indexOf("\ndef ", text.indexOf(`def ${fn} `) + 1))
    expect(body("nested")).toContain("| none => (_root_.Option.map (fun o => o.a) p) : (Option TsLean.JsString))")
    expect(body("oneNull")).toContain("| none => none : (Option TsLean.JsString))")
    // At `T | null | undefined` the type is the `Nilable`'s.
    expect(body("bothResult")).toContain("| _ => d : (TsLean.Nilable TsLean.JsString))")
    expect(body("plain")).toMatch(/\(_root_\.Option\.any \(fun \(present_\d+ : [\w.]*\.Sum_\w+\) => \(match present_\d+ with .*\)\) \(some or_l_\d+\)\)/)
  })

  it("every row agrees with Node, in the real Lean compiler", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly Value[]) => Value>
    const guards = Object.entries(FUNCTIONS).flatMap(([fn, args]) => {
      const rows = product(args)
      const answers = rows.map((row) => exports[fn]!(...row))
      // More than one answer is observed, so no row set passes on a constant.
      expect({ fn, varies: new Set(answers).size > 1 }).toEqual({ fn, varies: true })
      return rows.map((row, i) => guard(mod, fn, row, answers[i]))
    })
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture()
    // `nested({ a: "x", … }, null)` is `"x"` in Node.
    const result = await lean(program(mod, [guard(mod, "nested", [OBJECTS[1]!, null], "")]))
    expect(result.output).toContain("did not evaluate to `true`")
    expectRejected(result, FALSE_GUARD)
  })
})
