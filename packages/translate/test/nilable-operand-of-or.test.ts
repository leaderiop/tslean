import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-184: `||`, `&&` and `??` beside a `T | null | undefined` operand (`TsLean.Nilable`). On the right, the left operand
 * lands in a `Nilable` and was tested as an `Option`; on the left, it was read at its own payload where the result is a wider
 * union: Lean rejected both. And a left operand whose type says it is falsy (`q || 5` with `q: 0 | null | undefined`) was
 * tested at the result's type, `5`, so the `0` was yielded: a wrong value. Each row runs the fixture function in Node and is
 * a `#guard` on the emitted Lean. */

const DIR = "packages/translate/test/fixtures/nilable-operand-of-or"
const REL = `${DIR}/input.ts`

type Value = string | number | boolean | null | undefined | { readonly k: "a"; readonly n: number }

/** The Lean term of a value, given its Lean type as the emitted signature spells it. */
function term(value: Value, type: string): string {
  const option = /^\(Option (.*)\)$/s.exec(type)
  if (option !== null) return value === null || value === undefined ? "none" : `(some ${term(value, option[1]!)})`
  const nilable = /^\(TsLean\.Nilable (.*)\)$/s.exec(type)
  if (nilable !== null) return value === null ? ".null" : value === undefined ? ".undef" : `(.val ${term(value, nilable[1]!)})`
  if (value === null || value === undefined) throw new Error(`no nil at ${type}`)
  if (typeof value === "object") return `{ n := ${term(value.n, "")} }`
  const scalar =
    typeof value === "boolean" ? String(value)
    : typeof value === "number" ? (Number.isNaN(value) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int ${value})`)
    : `(TsLean.JsString.ofUtf16 ${JSON.stringify(value)})`
  return /\bSum_/.test(type) ? `(.${typeof value} ${scalar})` : scalar
}

const TEXT: readonly Value[] = ["", "a"]
const NUMBER: readonly Value[] = [0, NaN, 3]
const BOOL: readonly Value[] = [false, true]
const RECORD: Value = { k: "a", n: 0 }
const nils = (values: readonly Value[]): readonly Value[] => [null, undefined, ...values]
const absent = (values: readonly Value[]): readonly Value[] => [undefined, ...values]

const product = (...axes: readonly (readonly Value[])[]): Value[][] =>
  axes.reduce<Value[][]>((acc, axis) => acc.flatMap((row) => axis.map((v) => [...row, v])), [[]])

const ROWS: Readonly<Record<string, readonly (readonly Value[])[]>> = {
  f1: product(TEXT, nils(NUMBER)),
  f3: product(NUMBER, nils(NUMBER)),
  f5: product(TEXT, nils(TEXT)),
  f6: product(NUMBER, nils([RECORD])),
  f7: product(nils([RECORD]), absent(NUMBER)),
  f8: product(BOOL, nils([RECORD])),
  boolOr: product(BOOL, nils(NUMBER)),
  boolAnd: product(BOOL, nils(NUMBER)),
  mixed: product(TEXT, nils(NUMBER)),
  negated: product(TEXT, nils(NUMBER)),
  bound: product(TEXT, nils(NUMBER)),
  fallible: product(NUMBER, nils(NUMBER)),
  oneNil: product(NUMBER, absent(NUMBER)),
  emptyText: product(TEXT, nils(NUMBER)),
  zeroOrFive: product([0, 5], nils(NUMBER)),
  wider: product(nils(TEXT), absent(NUMBER)),
  widerNull: product(nils(TEXT), [null, ...NUMBER]),
  widerBound: product(nils(TEXT), absent(NUMBER)),
  widerFallible: product(nils(TEXT), absent(NUMBER)),
  coalesced: product(nils(TEXT), absent(NUMBER)),
  coalescedFallible: product(nils(TEXT), absent(NUMBER)),
  sameKind: product(nils(NUMBER), absent(NUMBER)),
  aliased: product(nils(NUMBER), absent(NUMBER)),
  zeroLeft: product(nils([0])),
  zeroOrSevenLeft: product(nils([0, 7])),
  falseLeft: product(nils([false]), absent([true])),
  flagLeft: product(nils(BOOL)),
  zeroLeftOption: product(nils([0]), absent([5])),
  emptyLeft: product(nils(TEXT), absent(NUMBER)),
  emptyLeftPlain: product(nils(TEXT), NUMBER),
  chain: product(nils(TEXT), NUMBER, nils(NUMBER)),
  unionLeft: product(nils([...TEXT, ...NUMBER]), absent(BOOL)),
  enumLeft: product(nils(["x", "y"]), absent(["z"])),
}
/** Functions over an array or a `Date`, which the rows do not build in Lean: they must elaborate. */
const ELABORATED = ["arrayLeft", "datesLeft"]

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** The Lean types of the parameters of `def fn`, in order (each binder is `(name : type)`, its type balanced), and of its value. */
function signature(text: string, fn: string): { readonly parameters: readonly string[]; readonly result: string } {
  const line = text.split("\n").find((l) => l.startsWith(`def ${fn} `))!
  const parameters: string[] = []
  for (let at = line.indexOf("("); at !== -1 && line[at] === "("; ) {
    let depth = 0
    let end = at
    do {
      if (line[end] === "(") depth++
      if (line[end] === ")") depth--
      end++
    } while (depth > 0)
    const binder = line.slice(at + 1, end - 1)
    parameters.push(binder.slice(binder.indexOf(" : ") + 3))
    at = line[end + 1] === "(" ? end + 1 : -1
  }
  return { parameters, result: / : TsLean\.JsResult ε (.*) :=$/.exec(line)![1]! }
}

/** `fn(args)` answers `value`, as a `#guard` on the emitted module `text`. */
function guard(text: string, fn: string, args: readonly Value[], value: Value): string {
  const { parameters, result } = signature(text, fn)
  expect(parameters).toHaveLength(args.length)
  const call = `(${fn} (ε := Empty) ${args.map((a, i) => term(a, parameters[i]!)).join(" ")})`
  return `#guard (match ${call}.run with | some (.ok v) => decide (v = (${term(value, result)} : ${result})) | _ => false)`
}

/** The probe's text: the emitted module, equality on the unions its functions return, then `guards`. */
function probe(mod: TsirModule, emitted: string, guards: readonly string[]): string {
  const unions = new Set(Object.keys(ROWS).flatMap((fn) => /[^\s()]*\bSum_[^\s()]*/.exec(signature(emitted, fn).result) ?? []))
  return [HEADER([mod]), emitted, derivingInstance("DecidableEq", [...unions], emitted), `open ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}`, ...guards, ""].join("\n")
}

describe("`||`, `&&` and `??` beside an operand that may be null and undefined (T-P6-184)", () => {
  it("every function is emitted, except the one whose left operand has no truthiness test", async () => {
    const declarations = translate([await fixture()]).declarations
    const statuses = [...declarations].filter(([key]) => key.startsWith("v:")).map(([key, d]) => [key.split("#")[1], d.status === "refused" ? d.code : d.status])
    const expected = [...[...Object.keys(ROWS), ...ELABORATED].map((fn) => [fn, "emitted"]), ["pattern", "TSL-E500"]]
    expect(statuses.sort()).toEqual(expected.sort())
  })

  it("every row agrees with Node, in the real Lean compiler", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly Value[]) => Value>
    const emitted = moduleText(mod).join("\n")
    const guards = Object.entries(ROWS).flatMap(([fn, rows]) => {
      const values = rows.map((args) => exports[fn]!(...args))
      // `zeroLeft` is the one constant function: its rows are all the falsy values.
      expect({ fn, varies: new Set(values).size > 1 }).toEqual({ fn, varies: fn !== "zeroLeft" })
      return rows.map((args, i) => guard(emitted, fn, args, values[i]!))
    })
    const result = await lean(probe(mod, emitted, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const emitted = moduleText(mod).join("\n")
    // `zeroLeft(0)` is 5 in Node; Lean answered 0.
    const wrong = guard(emitted, "zeroLeft", [0], 0)
    const result = await lean(probe(mod, emitted, [wrong]))
    expect(result.output).toContain("did not evaluate to `true`")
    expectRejected(result, FALSE_GUARD)
  })
})
