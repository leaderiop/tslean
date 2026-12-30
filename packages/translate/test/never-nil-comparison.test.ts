import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm, stringTerm } from "./support/scalar-terms.ts"
import { resultGuard, throwGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-183: a comparison of a function, a `Date` or another object with `undefined` or `null` is decided by its type, its
 * operand still evaluated; `-x` of a string, a boolean or a string enum negates its ToNumber, and of any other value that
 * is no number is refused. Every row runs the fixture function in Node and becomes a `#guard` on the emitted Lean. */

const DIR = "packages/translate/test/fixtures/never-nil-comparison"

/** A Node value beside the Lean term that stands for it. */
interface Value { readonly js: unknown; readonly lean: string }

/** A number; either zero is the model's `int 0`. */
const num = (n: number): Value => ({ js: n, lean: numberTerm(n) })
const str = (s: string): Value => ({ js: s, lean: stringTerm(s) })
const bool = (b: boolean): Value => ({ js: b, lean: String(b) })
const list = (...xs: readonly Value[]): Value => ({ js: xs.map((x) => x.js), lean: `[${xs.map((x) => x.lean).join(", ")}]` })
const some = (x: Value): Value => ({ js: x.js, lean: `(some ${x.lean})` })
const UNDEF: Value = { js: undefined, lean: "none" }
const NULL: Value = { js: null, lean: "none" }
const INC: Value = { js: (n: number) => n + 1, lean: "(fun n => TsLean.JsNum.add n (TsLean.JsNum.int 1))" }
const DEC: Value = { js: (n: number) => n - 1, lean: "(fun n => TsLean.JsNum.sub n (TsLean.JsNum.int 1))" }
const THREE: Value = { js: () => 3, lean: "(fun _ => pure (TsLean.JsNum.int 3))" }
const DAY: Value = { js: new Date(86400000), lean: "(TsLean.JsDate.cellOfInt 86400000)" }
const EPOCH: Value = { js: new Date(0), lean: "(TsLean.JsDate.cellOfInt 0)" }
const INVALID: Value = { js: new Date(NaN), lean: "TsLean.JsDate.nanCell" }
const HANDLERS: Value = { js: { run: INC.js, at: DAY.js }, lean: `{ run := ${INC.lean}, «at» := ${DAY.lean} }` }

type Rows = Readonly<Record<string, readonly (readonly Value[])[]>>
const DATES = [[DAY], [EPOCH], [INVALID]]
const TEXTS = ["", " ", "12", " -7 ", "0", "-0", "0x1F", "1.5", "abc", "Infinity", "-Infinity"].map(str)

const ROWS: Rows = {
  fnParam: [[INC]], fnNull: [[INC]], fnNot: [[INC]], fnNotNull: [[INC]], fnLeft: [[INC]], fnLeftNull: [[INC]],
  fnNoParam: [[THREE]],
  fnLocal: [[num(4)]],
  fnUnused: [[]],
  fnLambda: [[]],
  fnField: [[HANDLERS]],
  fnCoalesce: [[INC, DEC, num(4)]],
  fnElement: [[list(INC), num(0)], [list(INC), num(1)]],
  fnOption: [[UNDEF, num(4)], [some(INC), num(4)]],
  called: [[num(1)], [num(-1)]],
  calledNot: [[num(1)], [num(-1)]],
  dateParam: DATES, dateNot: DATES, dateNull: DATES, dateNotNull: DATES, dateLeft: DATES, dateLeftNull: DATES,
  dateField: [[HANDLERS]],
  dateNew: [[num(0)], [num(NaN)]],
  dateCoalesce: [[DAY, EPOCH]],
  dateOption: [[NULL], [some(DAY)]],
  regExp: [[{ js: /a/, lean: "default" }]],
  error: [[str("m")]],
  object: [[{ js: {}, lean: "(TsLean.TslValue.recV [])" }]],
  negString: TEXTS.map((s) => [s]),
  negLiteral: [[]],
  negBoolean: [[bool(true)], [bool(false)]],
  negTrue: [[]],
  negEnum: [[str("1")], [str("x")]],
  negUnion: [[str("1")], [str("2")]],
  negTwice: TEXTS.map((s) => [s]),
  negBoth: [[bool(true), str("3")], [bool(false), str("")]],
  negNumber: [[num(3)], [num(0)], [num(-0)], [num(NaN)]],
  negNumberLiteral: [[num(5)]],
  negDate: DATES,
}

const UNCHECKED: Rows = {
  fnAt: [[list(INC), num(0)], [list(INC), num(1)]],
  fnHeld: [[list(INC), num(0)], [list(INC), num(1)]],
  dateAt: [[list(DAY), num(0)], [list(DAY), num(1)]],
  dateHeld: [[list(DAY), num(0)], [list(DAY), num(1)]],
  dateNullAt: [[list(DAY), num(0)], [list(DAY), num(1)]],
  dateCoalesceAt: [[list(DAY), num(0), EPOCH], [list(DAY), num(1), EPOCH]],
}

async function fixture(name: string, config: string): Promise<{ readonly mod: TsirModule; readonly text: string }> {
  const { program, outcomes } = await recorded(`${DIR}/${config}`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  const mod = program.modules.find((m) => m.path === `${DIR}/${name}`) as TsirModule
  return { mod, text: moduleText(mod).join("\n") }
}

type Exports = Readonly<Record<string, (...args: readonly unknown[]) => unknown>>
const nodeModule = async (name: string): Promise<Exports> => (await import(pathToFileURL(join(REPO, DIR, name)).href)) as Exports

type Outcome = { readonly value: number | boolean } | { readonly thrown: unknown }

/** The guard of one row: the emitted function answers, or throws, what Node does. */
function guard(mod: TsirModule, fn: string, args: readonly Value[], node: Outcome): string {
  const { result, throws } = mod.functions.find((f) => f.name === fn)!
  const call = `(${[fn, ...args.map((a) => a.lean)].join(" ")} : TsLean.JsResult TsLean.TslValue _)`
  return "thrown" in node ? throwGuard(call, node.thrown, throws, mod) : resultGuard(call, node.value, result, mod)
}

function answer(fn: (...args: readonly unknown[]) => unknown, args: readonly Value[]): Outcome {
  try {
    return { value: fn(...args.map((a) => a.js)) as number | boolean }
  } catch (thrown) {
    return { thrown }
  }
}

const probe = (file: string, mod: TsirModule, text: string, guards: readonly string[]): string =>
  [HEADER([mod]), text, `open ${namespacePrefix(`${DIR}/${file}`, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

describe("a nil comparison and a negation at types that have none (T-P6-183)", () => {
  it.each([
    ["input.ts", "tsconfig.json", ROWS],
    ["unchecked.ts", "tsconfig.unchecked.json", UNCHECKED],
  ] as const)("every row of %s agrees with Node in the real Lean compiler, and every exported function has a row", { timeout: 900000 }, async (file, config, rows: Rows) => {
    const { mod, text } = await fixture(file, config)
    const exports = await nodeModule(file)
    expect(new Set(Object.keys(rows))).toEqual(new Set(Object.keys(exports).filter((k) => typeof exports[k] === "function")))
    const guards = Object.entries(rows).flatMap(([fn, all]) => all.map((args) => guard(mod, fn, args, answer(exports[fn]!, args))))
    const outcome = await lean(probe(file, mod, text, guards), { name: "NeverNilProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("the operand of a decided comparison throws in Node: the rows that expect a throw are not vacuous", async () => {
    const exports = await nodeModule("input.ts")
    expect(["called", "calledNot"].map((fn) => [answer(exports[fn]!, [num(1)]), answer(exports[fn]!, [num(-1)])])).toEqual([[{ value: false }, { thrown: expect.any(Error) }], [{ value: true }, { thrown: expect.any(Error) }]])
  })

  it("control: a wrong answer and a wrong throw are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture("input.ts", "tsconfig.json")
    const wrong = [guard(mod, "fnParam", [INC], { value: 1 }), guard(mod, "dateNull", [DAY], { value: true }), guard(mod, "negString", [str("12")], { value: 12 }), guard(mod, "called", [num(1)], { thrown: new Error("negative") }), guard(mod, "called", [num(-1)], { value: false })]
    const outcome = await lean(probe("input.ts", mod, text, wrong), { name: "NeverNilControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })
})

describe("unary `-` of an operand the model does not convert", async () => {
  const { program } = await recorded(`${DIR}/tsconfig.refused.json`)
  const OBJECT = "its ToPrimitive calls its `valueOf` / `toString`, which the model does not run"
  it("each is refused at the `-`, with its code and the kind of the operand", () => {
    expect(program.diagnostics.map((d) => [d.span.line, d.code, d.message.slice(d.message.indexOf(": ") + 2)])).toEqual([
      [5, "TSL-E214", `unary \`-\` on an array: ${OBJECT}`],
      [6, "TSL-E214", `unary \`-\` on a tuple: ${OBJECT}`],
      [7, "TSL-E214", `unary \`-\` on a record: ${OBJECT}`],
      [8, "TSL-E214", `unary \`-\` on a Map: ${OBJECT}`],
      [9, "TSL-E214", `unary \`-\` on a Set: ${OBJECT}`],
      [10, "TSL-E214", `unary \`-\` on a function: ${OBJECT}`],
      [11, "TSL-E214", `unary \`-\` on an object the model cannot see into: ${OBJECT}`],
      [12, "TSL-E214", "unary `-` on a bigint (the model negates numbers only)"],
      [13, "TSL-E212", "arithmetic on a union of primitive members: narrow it to one kind with `typeof` first"],
    ])
  })
})
