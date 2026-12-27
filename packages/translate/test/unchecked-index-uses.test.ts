import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-88, ADR-EL-006 clause (e): with `noUncheckedIndexedAccess` off, an index read at a use that takes `undefined`
 * (`Number(xs[i])`, a template literal, `typeof`, truthiness) agrees with Node on out-of-range reads and on a capture
 * group that did not participate. Each row runs the fixture function in Node and becomes a `#guard` on the emitted Lean. */

const REL = "packages/front/test/fixtures/unchecked-index-uses/input.ts"
const TSCONFIG = "packages/front/test/fixtures/unchecked-index-uses/tsconfig.json"

type Kind = "num" | "bool" | "str" | "optStr" | "numArr" | "strArr" | "boxArr"

interface Signature {
  readonly params: readonly Kind[]
  readonly result: "num" | "bool" | "str"
  readonly rows: readonly (readonly unknown[])[]
}

const INDEXES = [0, 1, 2, 3, 4, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]
const NUMBERS = [[0, 7, Number.NaN, -3], []]
const STRINGS = [["", " 12 ", "x", "0"], []]
const BOXES = [[{ a: 0 }, { a: 1 }], []]
const DATES = ["2024-02", "2024-02-31", "2024-02-00", "2024-13-01", "2024-00", "2024-12-09T23", "2024-12T24", "2024-12T07", "", "x"]

const at = (values: readonly unknown[]): readonly (readonly unknown[])[] => values.flatMap((xs) => INDEXES.map((i) => [xs, i]))
const atWith = (values: readonly unknown[], last: readonly unknown[]): readonly (readonly unknown[])[] => at(values).flatMap((row) => last.map((v) => [...row, v]))
const dates = DATES.map((s) => [s])

const FUNCTIONS: Readonly<Record<string, Signature>> = {
  iso8601: { params: ["str"], result: "bool", rows: dates },
  numberOfString: { params: ["strArr", "num"], result: "num", rows: at(STRINGS) },
  numberOfNumber: { params: ["numArr", "num"], result: "num", rows: at(NUMBERS) },
  numberOfUnit: { params: ["str", "num"], result: "num", rows: at(["70", ""]) },
  unknownArgument: { params: ["numArr", "num"], result: "bool", rows: at(NUMBERS) },
  numberOfOptional: { params: ["optStr"], result: "num", rows: [[undefined], ["5"], [""], ["undefined"]] },
  template: { params: ["strArr", "num"], result: "str", rows: at(STRINGS) },
  templateOfNumber: { params: ["numArr", "num"], result: "str", rows: at(NUMBERS) },
  kindOf: { params: ["numArr", "num"], result: "str", rows: at(NUMBERS) },
  isNumber: { params: ["numArr", "num"], result: "bool", rows: at(NUMBERS) },
  kindIsNotUndefinedValue: { params: ["numArr", "num"], result: "bool", rows: at(NUMBERS) },
  switchKindDefault: { params: ["numArr", "num"], result: "num", rows: at(NUMBERS) },
  switchKindDefaultFirst: { params: ["numArr", "num"], result: "num", rows: at(NUMBERS) },
  switchKindLocal: { params: ["numArr", "num"], result: "num", rows: at(NUMBERS) },
  switchKindParenthesized: { params: ["numArr", "num"], result: "num", rows: at(NUMBERS) },
  ifTest: { params: ["strArr", "num"], result: "num", rows: at(STRINGS) },
  ifTestOfBox: { params: ["boxArr", "num"], result: "num", rows: at(BOXES) },
  conditionalTest: { params: ["numArr", "num"], result: "num", rows: at(NUMBERS) },
  whileTest: { params: ["strArr"], result: "num", rows: [[["a", "b"]], [["a", "", "b"]], [[]]] },
  forTest: { params: ["strArr"], result: "num", rows: [[["a", "b"]], [["a", "", "b"]], [[]]] },
  doTest: { params: ["strArr"], result: "num", rows: [[["a", "b"]], [["a", "", "b"]], [[]]] },
  negation: { params: ["strArr", "num"], result: "bool", rows: at(STRINGS) },
  negationOfBox: { params: ["boxArr", "num"], result: "bool", rows: at(BOXES) },
  negationArgument: { params: ["boxArr", "num"], result: "bool", rows: at(BOXES) },
  negationTest: { params: ["boxArr", "num"], result: "num", rows: at(BOXES) },
  doubleNegationTest: { params: ["boxArr", "num"], result: "num", rows: at(BOXES) },
  andTest: { params: ["strArr", "num", "num"], result: "num", rows: atWith(STRINGS, [1, 0, 9]) },
  andTestOfBox: { params: ["boxArr", "num", "bool"], result: "num", rows: atWith(BOXES, [true, false]) },
  orTestOfBox: { params: ["boxArr", "num", "bool"], result: "num", rows: atWith(BOXES, [true, false]) },
  negatedAndTest: { params: ["boxArr", "num", "str"], result: "num", rows: atWith(BOXES, ["s", ""]) },
  nestedTest: { params: ["boxArr", "num", "num", "bool"], result: "num", rows: atWith(BOXES, [0, 9]).flatMap((row) => [[...row, true], [...row, false]]) },
  negatedLocal: { params: ["strArr", "num"], result: "bool", rows: at(STRINGS) },
  innerLeftTest: { params: ["boxArr", "num", "bool", "str"], result: "num", rows: atWith(BOXES, [true, false]).flatMap((row) => [[...row, "s"], [...row, ""]]) },
  innerRightTest: { params: ["boxArr", "num", "bool", "bool"], result: "num", rows: atWith(BOXES, [true, false]).flatMap((row) => [[...row, true], [...row, false]]) },
  groupNumber: { params: ["str"], result: "num", rows: dates },
  groupTemplate: { params: ["str"], result: "str", rows: dates },
  groupKind: { params: ["str"], result: "str", rows: dates },
  groupTest: { params: ["str"], result: "num", rows: dates },
  groupNegation: { params: ["str"], result: "bool", rows: dates },
  groupIsUndefined: { params: ["str"], result: "bool", rows: dates },
}

function num(v: number): string {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int (${v}))`
}

const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

function term(kind: Kind, v: unknown): string {
  switch (kind) {
    case "num":
      return num(v as number)
    case "bool":
      return String(v as boolean)
    case "str":
      return str(v as string)
    case "optStr":
      return v === undefined ? "none" : `(some ${str(v as string)})`
    case "numArr":
      return `([${(v as number[]).map(num).join(", ")}] : List TsLean.JsNum)`
    case "strArr":
      return `([${(v as string[]).map(str).join(", ")}] : List TsLean.JsString)`
    case "boxArr":
      return `([${(v as { a: number }[]).map((b) => `{ a := ${num(b.a)} }`).join(", ")}] : List Record_Box)`
    default:
      throw new Error(kind)
  }
}

type Fixture = Record<string, (...args: readonly unknown[]) => unknown>
const node = async (): Promise<Fixture> => (await import(pathToFileURL(join(REPO, REL)).href)) as Fixture

function guardFor(fn: string, args: readonly unknown[], answer: unknown): string {
  const { params, result } = FUNCTIONS[fn]!
  const call = `(${fn} (ε := Empty) ${args.map((arg, k) => term(params[k]!, arg)).join(" ")})`
  return `-- ${fn}(${args.map((arg) => (typeof arg === "number" ? String(arg) : JSON.stringify(arg))).join(", ")}) in Node: ${String(answer)}
#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(result, answer)}) | _ => false)`
}

async function extracted(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(TSCONFIG)
  for (const fn of Object.keys(FUNCTIONS)) expect(outcomes.find((o) => o.decl === `v:${REL}#${fn}`), fn).toMatchObject({ status: "extracted" })
  const whole = program.modules.find((m) => m.path === REL)!
  // No row: their parameter is a generated union or a map. Their emission is compiled with the others.
  const keep = new Set([...Object.keys(FUNCTIONS), "numberOfUnion", "recordTest", "recordNameTest", "unionTest", "isAbsent", "same"].map((name) => `v:${REL}#${name}`))
  return { ...whole, functions: whole.functions.filter((f) => keep.has(f.id)), externals: [] }
}

async function run(guards: readonly string[], name: string): Promise<{ readonly status: number | null; readonly output: string }> {
  const mod = await extracted()
  return lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name })
}

describe("index reads at uses that take `undefined` agree with Node in the real Lean compiler (T-P6-88)", () => {
  it("the rows reach an out-of-range read and a capture group that did not participate", async () => {
    const fixture = await node()
    expect(fixture.numberOfString!(["1"], 1)).toBeNaN()
    expect(fixture.template!(["1"], 1)).toBe("<undefined>")
    expect([fixture.switchKindDefault!([4], 0), fixture.switchKindDefault!([4], 9)]).toEqual([1, 2])
    expect(fixture.groupIsUndefined!("2024-02")).toBe(true)
    expect(fixture.iso8601!("2024-02")).toBe(true)
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const fixture = await node()
    const guards = Object.entries(FUNCTIONS).flatMap(([fn, { rows }]) => rows.map((args) => guardFor(fn, args, fixture[fn]!(...args))))
    const result = await run(guards, "UncheckedIndexUsesProbe")
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a wrong answer for an absent element is rejected", { timeout: 600000 }, async () => {
    const result = await run([guardFor("numberOfString", [["1"], 1], 0)], "UncheckedIndexUsesControl")
    expectRejected(result, FALSE_GUARD)
    expect(result.output.match(/error/g)).toHaveLength(1)
    expect(result.output).toContain("did not evaluate to `true`")
  })
})
