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

const scalar = (value: Scalar): string =>
  typeof value === "boolean" ? String(value)
  : typeof value === "number" ? (Number.isNaN(value) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int ${value})`)
  : `(TsLean.JsString.ofUtf16 ${JSON.stringify(value)})`
const inUnion = (value: Scalar): string => `(.${typeof value} ${scalar(value)})`
const optional = (value: Scalar | undefined): string => (value === undefined ? "none" : `(some ${scalar(value)})`)
const record = (o: O): string =>
  `{ a := ${scalar(o.a)}, n := ${scalar(o.n)}, t := ${inUnion(o.t)}, q := ${optional(o.q)}, xs := [${o.xs.map(scalar).join(", ")}], p := { z := ${scalar(o.p.z)}, w := ${optional(o.p.w)} } }`

/** How Lean holds a value of a type of the fixture. */
const HELD = {
  scalar: (v: Value) => scalar(v as Scalar),
  text: (v: Value) => inUnion(v as Scalar),
  maybeScalar: (v: Value) => (v === null || v === undefined ? "none" : `(some ${scalar(v as Scalar)})`),
  maybeText: (v: Value) => (v === null || v === undefined ? "none" : `(some ${inUnion(v as Scalar)})`),
  nilableScalar: (v: Value) => (v === null ? ".null" : v === undefined ? ".undef" : `(.val ${scalar(v as Scalar)})`),
  object: (v: Value) => (v === null || v === undefined ? "none" : `(some ${record(v as O)})`),
  nilableObject: (v: Value) => (v === null ? ".null" : v === undefined ? ".undef" : `(.val ${record(v as O)})`),
  scalars: (v: Value) => `[${(v as readonly Scalar[]).map(scalar).join(", ")}]`,
  texts: (v: Value) => `[${(v as readonly Scalar[]).map(inUnion).join(", ")}]`,
} as const
type Held = keyof typeof HELD
interface Axis { readonly held: Held; readonly values: readonly Value[] }

const OBJECTS: readonly O[] = [
  { a: "", n: 0, t: "", xs: [], p: { z: "" } },
  { a: "x", n: 3, t: 0, q: "q", xs: ["b"], p: { z: "z", w: "w" } },
  { a: " y", n: NaN, t: true, q: "", xs: [""], p: { z: "k", w: "" } },
]
const obj: Axis = { held: "object", values: [null, ...OBJECTS] }
const undefObj: Axis = { held: "object", values: [undefined, ...OBJECTS] }
const bothObj: Axis = { held: "nilableObject", values: [null, undefined, ...OBJECTS] }
const text: Axis = { held: "text", values: ["", "z", 0, 3, NaN, false, true] }

const FUNCTIONS: Readonly<Record<string, { readonly args: readonly Axis[]; readonly result: Held }>> = {
  left: { args: [obj, text], result: "scalar" },
  leftValue: { args: [obj, text], result: "text" },
  nested: { args: [obj, obj], result: "scalar" },
  nestedHead: { args: [{ held: "maybeScalar", values: [null, "", "h"] }, obj], result: "scalar" },
  nestedLength: { args: [obj, obj], result: "scalar" },
  nestedNumber: { args: [obj, obj], result: "scalar" },
  nestedUnion: { args: [obj, obj, text], result: "scalar" },
  plain: { args: [{ held: "maybeScalar", values: [null, 0, 3, NaN] }, text], result: "text" },
  plainTest: { args: [{ held: "maybeScalar", values: [null, 0, 3, NaN] }, text], result: "scalar" },
  leftUnion: { args: [obj, text], result: "text" },
  leftUnionPlain: { args: [{ held: "maybeText", values: [null, ...text.values] }, text], result: "text" },
  leftUnionAnd: { args: [obj, text], result: "text" },
  leftString: { args: [obj, text], result: "text" },
  leftBound: { args: [obj, text], result: "scalar" },
  leftNested: { args: [obj, obj, text], result: "text" },
  leftMaybe: { args: [obj, { held: "maybeText", values: [undefined, "", "z", 0, 3, false, true] }], result: "maybeText" },
  leftFallible: { args: [obj, { held: "texts", values: [["z"], [0], [false]] }], result: "text" },
  leftLoop: { args: [obj, text], result: "scalar" },
  three: { args: [obj, obj, obj], result: "scalar" },
  grouped: { args: [obj, obj, obj], result: "scalar" },
  noDefault: { args: [obj, obj], result: "maybeScalar" },
  noDefaultBound: { args: [obj, obj], result: "scalar" },
  noDefaultEq: { args: [obj, obj], result: "scalar" },
  noDefaultOr: { args: [obj, obj], result: "scalar" },
  nullLast: { args: [obj, obj], result: "scalar" },
  oneNull: { args: [obj], result: "scalar" },
  template: { args: [obj, obj], result: "scalar" },
  record: { args: [obj, obj, { held: "scalar", values: ["", "d"] }], result: "scalar" },
  deepOptional: { args: [obj, obj], result: "scalar" },
  element: { args: [obj, obj], result: "scalar" },
  call: { args: [obj, obj], result: "scalar" },
  undef: { args: [undefObj, undefObj], result: "scalar" },
  bothNils: { args: [bothObj, bothObj], result: "scalar" },
  bothHead: { args: [{ held: "nilableScalar", values: [null, undefined, "", "h"] }, obj], result: "scalar" },
  bothTail: { args: [obj, { held: "nilableScalar", values: [null, undefined, "", "h"] }], result: "scalar" },
  bothResult: { args: [obj, { held: "nilableScalar", values: [null, undefined, "", "h"] }], result: "nilableScalar" },
  bothOther: { args: [{ held: "nilableScalar", values: [null, undefined, "", "h"] }, bothObj], result: "scalar" },
  fallible: { args: [obj, obj, { held: "scalars", values: [["e"], [""]] }], result: "scalar" },
  widened: { args: [obj, obj], result: "text" },
  loop: { args: [obj, obj], result: "scalar" },
}

const product = (axes: readonly Axis[]): Value[][] =>
  axes.reduce<Value[][]>((acc, axis) => acc.flatMap((row) => axis.values.map((v) => [...row, v])), [[]])

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** `#guard` that the call of `fn` gives `expected`. `NaN` has the model's derived equality: it is equal to itself. */
function guard(fn: string, args: readonly Value[], expected: Value): string {
  const { args: axes, result } = FUNCTIONS[fn]!
  const terms = args.map((a, i) => HELD[axes[i]!.held](a)).join(" ")
  return `#guard (match (${fn} (ε := Empty) ${terms}).run with | some (.ok v) => reprStr v == reprStr (${HELD[result](expected)} : type_of% v) | _ => false)`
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
    const guards = Object.entries(FUNCTIONS).flatMap(([fn, { args }]) => {
      const rows = product(args)
      const answers = rows.map((row) => exports[fn]!(...row))
      // More than one answer is observed, so no row set passes on a constant.
      expect({ fn, varies: new Set(answers).size > 1 }).toEqual({ fn, varies: true })
      return rows.map((row, i) => guard(fn, row, answers[i]))
    })
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture()
    // `nested({ a: "x", … }, null)` is `"x"` in Node.
    const result = await lean(program(mod, [guard("nested", [OBJECTS[1]!, null], "")]))
    expect(result.output).toContain("did not evaluate to `true`")
    expectRejected(result, FALSE_GUARD)
  })
})
