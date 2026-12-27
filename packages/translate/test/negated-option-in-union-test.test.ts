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

/** T-P6-182: the test of a union value that holds the truthiness of an option (`if ((s || i) || !b)` with
 * `b: string | null`). The option's test had an untyped binder, Lean postponed its body, and the `match` that tests the
 * whole value was elaborated against `Prop`: `Decidable (match …)` failed. The binder of a test that reads it now
 * carries its type (`optionTest`). Each row runs the fixture function in Node and is a `#guard` on the emitted Lean. */

const DIR = "packages/translate/test/fixtures/negated-option-in-union-test"
const REL = `${DIR}/input.ts`

type Value = string | number | boolean | null | undefined | Date | { readonly kind: string; readonly n?: number; readonly s?: string }

/** The Lean term of an argument, given the Lean type of its parameter as the emitted signature spells it. */
function term(value: Value, type: string): string {
  const option = /^\(Option (.*)\)$/s.exec(type)
  if (option !== null) return value === null || value === undefined ? "none" : `(some ${term(value, option[1]!)})`
  const nilable = /^\(TsLean\.Nilable (.*)\)$/s.exec(type)
  if (nilable !== null) return value === null ? ".null" : value === undefined ? ".undef" : `(.val ${term(value, nilable[1]!)})`
  const scalar =
    typeof value === "boolean" ? String(value)
    : typeof value === "number" ? (Number.isNaN(value) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int ${value})`)
    : `(TsLean.JsString.ofUtf16 ${JSON.stringify(value)})`
  return /\bSum_/.test(type) ? `(.${typeof value} ${scalar})` : scalar
}

const S: readonly Value[] = ["", "a"]
const I: readonly Value[] = ["", "z", 0, 3, NaN, false, true]
const OPT_STRING: readonly Value[] = [null, "", "b"]
const OPT_NUMBER: readonly Value[] = [null, 0, NaN, 7]
const OPT_TEXT: readonly Value[] = [null, ...I]

const product = (...axes: readonly (readonly Value[])[]): Value[][] =>
  axes.reduce<Value[][]>((acc, axis) => acc.flatMap((row) => axis.map((v) => [...row, v])), [[]])

const SIB = product(S, I, OPT_STRING)
const ROWS: Readonly<Record<string, readonly (readonly Value[])[]>> = {
  f: SIB,
  andLast: SIB,
  negated: SIB,
  ternary: SIB,
  undef: product(S, I, [undefined, "", "b"]),
  numberOption: product(S, I, OPT_NUMBER),
  rung: product(["", "a", "z"], I, OPT_STRING),
  loop: SIB,
  bound: SIB,
  twice: SIB,
  longer: product(S, I, OPT_STRING, OPT_STRING),
  boundTernary: SIB,
  condTest: product(I, I, OPT_STRING),
  condTestBound: product(I, I, OPT_STRING),
  boundCondTest: SIB,
  condLet: product(S, I, ["", 1], OPT_STRING),
  narrowedOption: product(S, I, OPT_TEXT),
  narrowedValue: product(OPT_TEXT),
  bothNils: product(S, I, [null, undefined, "", "b"]),
  landedOption: product([0, 2, NaN], OPT_NUMBER, OPT_STRING),
  narrowedLiterals: product(S, I, [null, "", "x", "y"]),
  wantedNumber: product(S, I, OPT_NUMBER),
  nilableLeft: product([undefined, ...OPT_NUMBER]),
}
/** Functions over an object, which the rows do not build in Lean: they must elaborate, and their text is pinned below. */
const ELABORATED = ["dateOption", "narrowedRecord"]

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** The Lean types of the parameters of `def fn`, in order (each binder is `(name : type)`, its type balanced). */
function parameterTypes(text: string, fn: string): string[] {
  const line = text.split("\n").find((l) => l.startsWith(`def ${fn} `))!
  const types: string[] = []
  for (let at = line.indexOf("("); at !== -1 && line[at] === "("; ) {
    let depth = 0
    let end = at
    do {
      if (line[end] === "(") depth++
      if (line[end] === ")") depth--
      end++
    } while (depth > 0)
    const binder = line.slice(at + 1, end - 1)
    types.push(binder.slice(binder.indexOf(" : ") + 3))
    at = line[end + 1] === "(" ? end + 1 : -1
  }
  return types
}

describe("the test of a union value that holds an option's truthiness builds in Lean (T-P6-182)", () => {
  it("every function is emitted", async () => {
    const declarations = translate([await fixture()]).declarations
    const statuses = [...declarations].filter(([key]) => key.startsWith("v:")).map(([key, d]) => [key.split("#")[1], d.status])
    expect(statuses.sort()).toEqual([...Object.keys(ROWS), ...ELABORATED].sort().map((fn) => [fn, "emitted"]))
  })

  it("the binder of an option's test carries its type exactly when the test reads it", async () => {
    const text = moduleText(await fixture()).join("\n")
    const body = (fn: string): string => text.slice(text.indexOf(`def ${fn} `), text.indexOf("\ndef ", text.indexOf(`def ${fn} `) + 1))
    expect(body("f")).toMatch(/Option\.any \(fun \(present_\d+ : TsLean\.JsString\) => \(!present_\d+\.units\.isEmpty\)\) b\)/)
    expect(body("numberOption")).toMatch(/Option\.any \(fun \(present_\d+ : TsLean\.JsNum\) => \(match present_\d+ with/)
    expect(body("bothNils")).toMatch(/Option\.any \(fun \(present_\d+ : TsLean\.JsString\) => [^\n]*\(TsLean\.Nilable\.val\? b\)/)
    // `n || m` lands `some n`: the payload's type, not the option's (Lean would coerce a pattern to it and accept both).
    expect(body("landedOption")).toMatch(/let or_l_\d+ := \(some n\)\n {4}let c := \(if \(_root_\.Option\.any \(fun \(present_\d+ : TsLean\.JsNum\) => /)
    // `b || 5` over both nils is read through `val?`: its option holds the result's type.
    expect(body("nilableLeft")).toMatch(/Option\.any \(fun \(present_\d+ : TsLean\.JsNum\) => \(match present_\d+ with/)
    // `d instanceof Date` asks the constructor of the union the option holds.
    expect(body("dateOption")).toMatch(/Option\.any \(fun \(present_\d+ : [\w.]*\bSum_StringOrDate\) => /)
    // A record is truthy whatever it is: the constant test holds of a value Lean keeps at the declared union's type.
    expect(body("narrowedRecord")).toMatch(/Option\.any \(fun present_\d+ => true\) r\)/)
  })

  it("every row agrees with Node, in the real Lean compiler", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly Value[]) => number | boolean>
    const emitted = moduleText(mod).join("\n")
    const guards = Object.entries(ROWS).flatMap(([fn, rows]) => {
      const types = parameterTypes(emitted, fn)
      const answers = new Set<number | boolean>()
      const lines = rows.map((args) => {
        expect(types).toHaveLength(args.length)
        const value = exports[fn]!(...args)
        answers.add(value)
        const call = `(${fn} (ε := Empty) ${args.map((a, i) => term(a, types[i]!)).join(" ")})`
        return `#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(value, "")}) | _ => false)`
      })
      // Both answers of the test are observed, so no row set passes on a constant.
      expect({ fn, varies: answers.size > 1 }).toEqual({ fn, varies: true })
      return lines
    })
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture()
    // `f("", 0, "b")` is 0 in Node.
    const wrong = `#guard (match (f (ε := Empty) ${term("", "")} (.number ${term(0, "")}) (some ${term("b", "")})).run with | some (.ok v) => decide (v = ${term(1, "")}) | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`)
    expect(result.output).toContain("did not evaluate to `true`")
    expectRejected(result, FALSE_GUARD)
  })
})
