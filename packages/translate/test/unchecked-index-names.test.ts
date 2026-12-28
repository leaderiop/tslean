import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm as num, stringTerm as str } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-90, ADR-EL-006 clause (e): with `noUncheckedIndexedAccess` off, a name bound to an index read agrees with Node at
 * every admitted use, on out-of-range reads and on a capture group that did not participate, and so does a use of the
 * element that a test of the program guards. Each row runs the fixture function in Node and becomes a `#guard` on the
 * emitted Lean. */

const REL = "packages/front/test/fixtures/unchecked-index-names/input.ts"
/** The functions that hand on what they read under a key nobody knows: a program of their own (T-P6-461). */
const ANY_CODE = "packages/front/test/fixtures/unchecked-index-names-any-code/input.ts"
const TSCONFIG = "packages/front/test/fixtures/unchecked-index-names/tsconfig.json"

type Kind = "num" | "bool" | "str" | "optNum" | "numArr" | "strArr" | "strArrArr" | "boxArr"

interface Signature {
  readonly params: readonly Kind[]
  readonly result: Kind
  readonly rows: readonly (readonly unknown[])[]
}

const INDEXES = [0, 1, 2, 3, 4, -1, 1.5, Number.NaN]
const NUMBERS = [[0, 7, Number.NaN, -3], []]
const STRINGS = [["", "12", "x", "y"], []]
const BOXES = [[{ a: 0 }], []]
const DATES = ["2024-02", "2024-02-31", "2024-02Z", "2024-02-03T04Z", "2024-02-03T04:05+01:30", "2024-02-03T04:05-0130", "2024-02-03T04:05-01:30:20", "2024-02+01:30:20"]
const OFFSETS = ["+01:30", "-0130", "-05:32:11", "+0000"]

const at = (values: readonly unknown[]): readonly (readonly unknown[])[] => values.flatMap((xs) => INDEXES.map((i) => [xs, i]))
const atWith = (values: readonly unknown[], last: readonly unknown[]): readonly (readonly unknown[])[] => at(values).flatMap((row) => last.map((v) => [...row, v]))
const each = (values: readonly unknown[]): readonly (readonly unknown[])[] => values.map((v) => [v])

const strings = (result: Kind): Signature => ({ params: ["strArr", "num"], result, rows: at(STRINGS) })
const numbers = (result: Kind): Signature => ({ params: ["numArr", "num"], result, rows: at(NUMBERS) })
const twoStrings: Signature = { params: ["strArr", "num", "num"], result: "num", rows: atWith(STRINGS, [1, 0, 9]) }

const FUNCTIONS: Readonly<Record<string, Signature>> = {
  fromISO: { params: ["str"], result: "str", rows: each(DATES) },
  offsetToSecs: { params: ["str"], result: "num", rows: each(OFFSETS) },
  unused: numbers("num"),
  number: strings("num"),
  template: numbers("str"),
  kind: numbers("str"),
  isUndefined: numbers("bool"),
  equals: { params: ["strArr", "num", "str"], result: "bool", rows: atWith(STRINGS, ["", "x"]) },
  equalsLiteral: strings("bool"),
  twoNames: { ...twoStrings, result: "bool" },
  nullish: numbers("num"),
  tested: strings("num"),
  testedBox: { params: ["boxArr", "num", "bool"], result: "num", rows: atWith(BOXES, [true, false]) },
  negated: { params: ["boxArr", "num"], result: "bool", rows: at(BOXES) },
  returned: numbers("optNum"),
  argument: numbers("num"),
  group: { params: ["str"], result: "str", rows: each([...DATES, "", "x"]) },
  annotated: numbers("bool"),
  annotatedOption: numbers("bool"),
  letName: numbers("bool"),
  letShadowed: { params: ["numArr", "num", "numArr"], result: "bool", rows: atWith(NUMBERS, [[1, 2]]) },
  letPattern: { params: ["numArr"], result: "str", rows: each([[], [1], [1, 2]]) },
  forName: { params: ["numArr"], result: "num", rows: each([[], [1]]) },
  alias: numbers("str"),
  parameterPattern: { params: ["strArr"], result: "str", rows: each([[], ["a"], ["a", "b"]]) },
  callback: { params: ["strArrArr"], result: "strArr", rows: each([[[], ["a"], ["a", "b"]]]) },
  inThen: strings("num"),
  inElse: strings("num"),
  afterReturn: strings("num"),
  afterElse: strings("num"),
  afterBothReturn: { params: ["strArr", "num", "bool"], result: "num", rows: atWith(STRINGS, [true, false]) },
  afterContinue: { params: ["strArr"], result: "num", rows: each([[], ["ab"], ["ab", "", "c"], ["a", "b", "c", "d", "e"]]) },
  afterBreak: { params: ["strArr"], result: "num", rows: each([[], ["ab"], ["ab", "", "c"], ["a", "b", "c", "d", "e"]]) },
  inSwitch: { params: ["strArr", "num", "str"], result: "num", rows: atWith(STRINGS, ["a", "b"]) },
  conditional: strings("num"),
  conditionalElse: strings("num"),
  rightOfAnd: strings("bool"),
  rightOfOr: strings("bool"),
  whileBody: strings("num"),
  forBody: strings("num"),
  literalTest: strings("num"),
  typeofTest: strings("num"),
  typeofUndefined: strings("num"),
  andTest: twoStrings,
  orTest: twoStrings,
  bothTest: strings("num"),
  closure: { params: ["strArr", "num", "strArr"], result: "strArr", rows: atWith(STRINGS, [["p", "q"]]) },
  present: strings("strArr"),
  afterLongBlock: strings("num"),
  templateTest: strings("num"),
  numberTest: numbers("num"),
  provenTest: { params: ["strArr", "num", "bool"], result: "num", rows: atWith(STRINGS, [true, false]) },
  oneValueConstant: { params: ["strArr", "num"], result: "bool", rows: at([["a"], []]) },
  oneValueUndefined: { params: ["strArr", "num"], result: "bool", rows: at([["a"], []]) },
}

/** Compiled with the others, without a row: a parameter or a result with no term here, a run that throws, or an assumption (`x!`). */
const COMPILED = ["fromISODate", "property", "shared", "afterThrow", "asserted", "orZero"]

function term(kind: Kind, v: unknown): string {
  switch (kind) {
    case "num":
      return num(v as number)
    case "bool":
      return String(v as boolean)
    case "str":
      return str(v as string)
    case "optNum":
      return v === undefined ? "none" : `(some ${num(v as number)})`
    case "numArr":
      return `([${(v as number[]).map(num).join(", ")}] : List TsLean.JsNum)`
    case "strArr":
      return `([${(v as string[]).map(str).join(", ")}] : List TsLean.JsString)`
    case "strArrArr":
      return `([${(v as string[][]).map((xs) => term("strArr", xs)).join(", ")}] : List (List TsLean.JsString))`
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
  const compiled = [...Object.keys(FUNCTIONS), ...COMPILED]
  for (const fn of compiled) expect(outcomes.find((o) => o.decl === `v:${REL}#${fn}`), fn).toMatchObject({ status: "extracted" })
  const whole = program.modules.find((m) => m.path === REL)!
  const keep = new Set(compiled.map((name) => `v:${REL}#${name}`))
  return { ...whole, functions: whole.functions.filter((f) => keep.has(f.id)), externals: [] }
}

async function run(guards: readonly string[], name: string): Promise<{ readonly status: number | null; readonly output: string }> {
  const mod = await extracted()
  return lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name })
}

describe("names bound to an index read agree with Node in the real Lean compiler (T-P6-90)", () => {
  it("the rows reach an out-of-range read, a capture group that did not participate and both sides of a guard", async () => {
    const fixture = await node()
    expect(fixture.number!(["1"], 1)).toBeNaN()
    expect(fixture.template!([], 0)).toBe("<undefined>")
    expect(fixture.group!("2024-02")).toBe("2024/undefined")
    expect(fixture.returned!([], 0)).toBeUndefined()
    expect([fixture.afterReturn!(["ab"], 0), fixture.afterReturn!(["ab"], 1)]).toEqual([2, -1])
    expect(DATES.map((date) => fixture.fromISO!(date))).toEqual([
      "2024-02-01T00:00|0",
      "2024-02-31T00:00|0",
      "2024-02-01T00:00Z|0",
      "2024-02-03T04:00Z|0",
      "2024-02-03T04:05+01:30|0",
      "2024-02-03T04:05-01:30|0",
      "2024-02-03T04:05Z|-5420",
      "2024-02-01T00:00Z|5420",
    ])
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const fixture = await node()
    const guards = Object.entries(FUNCTIONS).flatMap(([fn, { rows }]) => rows.map((args) => guardFor(fn, args, fixture[fn]!(...args))))
    const result = await run(guards, "UncheckedIndexNamesProbe")
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("a callee read under the index and tested compiles", { timeout: 600000 }, async () => {
    const { program } = await recorded("packages/front/test/fixtures/unchecked-index-names-any-code/tsconfig.json")
    const whole = program.modules.find((m) => m.path === ANY_CODE)!
    const mod = { ...whole, functions: whole.functions.filter((f) => f.name === "called"), externals: [] }
    expect(mod.functions).toHaveLength(1)
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\n`, { name: "UncheckedIndexNamesCalled" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a wrong answer for an absent element is rejected", { timeout: 600000 }, async () => {
    const result = await run([guardFor("number", [["1"], 1], 0)], "UncheckedIndexNamesControl")
    expectRejected(result, FALSE_GUARD)
    expect(result.output.match(/error/g)).toHaveLength(1)
    expect(result.output).toContain("did not evaluate to `true`")
  })
})
