import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt } from "@ts-lean/tsir"
import { FLAT_CHAIN_MIN, flatChains, writesLocal } from "../src/expr.ts"
import { elaboration, elaborationDepth } from "../src/funs.ts"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome, Translation } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { BOOL, C, COUNTER, NUM, REL, TYPES, call, counterOf, e, field, fn, let_, lit, local, num, ret, strictEq, when } from "./support/backward-module.ts"
import { moduleOf } from "./support/translate-one.ts"
import { ProjectErrors, recordings } from "./support/recorded-tsir.ts"
import { numberTerm, scalarTerm } from "./support/scalar-terms.ts"
import { ENDS, thrownTest } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-OUT-23 (C10.20, D-05): a long `else if` ladder, or a long `||` / `&&` / `??` chain, failed the whole module in Lean
 * with `maximum recursion depth has been reached` at its function: the nested emission put each rung's test and `if` in
 * the `else` of the one before (one `do` level per rung: about 65 rungs), and each operand of a chain in a left-nested
 * term or bind (about 200 pure operands, 250 fallible ones). T-OUT-21's depth check then refused the long ones
 * (`TSL-E500`), except the pure chains, a single line it does not see into, which still reached Lean.
 *
 * From {@link FLAT_CHAIN_MIN} rungs or operands the translator now emits them flat: the tests (or operands) are thunks in
 * a list literal run left to right by a core combinator that stops at the first decisive one (`List.findSomeM?`,
 * `List.anyM`, `List.allM`), and a ladder's blocks are the arms of one `match` on the index it found; a chain of pure
 * operands is one term over a list (`List.or`, `List.and`, `List.findSome?`). Lean elaborates a list literal as a
 * balanced tree, so the depth no longer grows with the rungs. Proved here against real Lean and Node:
 *
 *  - every emitted function of the fixture elaborates, and returns Node's value (or throws where Node throws) on every
 *    branch: one input per rung or operand, plus the inputs that make a later operand throw after an earlier one decided,
 *    which only a short circuit survives;
 *  - the control (`flatChains.enabled = false`, the nested emission before this task, with the depth check off) fails in
 *    real Lean with `maximum recursion depth` at every long row, so the rows do exercise the limit;
 *  - what is still too deep is refused located: a chain whose operands are themselves deep is `TSL-E500` at its function
 *    (T-OUT-21's estimate, which reads the list items side by side), and a chain past the loader's nesting bound is
 *    `TSL-E006` at its line and column, before translation. */

const FIXTURE = "packages/translate/test/fixtures/expression-chain-depth"
const LOADER_FIXTURE = `${FIXTURE}/loader`

/* ------------------------------------------------------------------ *
 * The fixture, generated
 * ------------------------------------------------------------------ */

const range = (n: number, from = 0): number[] => Array.from({ length: n }, (_, i) => from + i)
const each = (n: number, f: (i: number) => string): string => range(n).map(f).join("")
const joined = (n: number, sep: string, f: (i: number) => string): string => range(n).map(f).join(sep)

/** An `if … else if …` ladder of `rungs` tests (`test(k)`, block `then(k)`), then `last` as the final `else` (or none). */
const ladder = (pad: string, rungs: number, test: (k: number) => string, then: (k: number) => string, last: string | null): string =>
  `${pad}${joined(rungs, " else ", (k) => `if (${test(k)}) {\n${pad}  ${then(k)}\n${pad}}`)}${last === null ? "" : ` else {\n${pad}  ${last}\n${pad}}`}\n`

/** T-OUT-26: a `switch (subject)` of `cases` cases (case `k` has the labels `labels(k)` and the statements `body(k)`), then
 * `last` as the `default` (or none). */
const switchOf = (pad: string, subject: string, cases: number, labels: (k: number) => readonly number[], body: (k: number) => string, last: string | null): string =>
  `${pad}switch (${subject}) {\n${each(cases, (k) => `${labels(k).map((l) => `${pad}  case ${l}:\n`).join("")}${pad}    ${body(k)}\n`)}${last === null ? "" : `${pad}  default:\n${pad}    ${last}\n`}${pad}}\n`
const own = (k: number): readonly number[] => [k]

/** Five `if` blocks around `body` (the pitfall: a chain at the bottom of a nested block gets fewer levels). */
const nested5 = (body: string): string => `  if (x > -10) { if (x > -9) { if (x > -8) { if (x > -7) { if (x > -6) {\n${body}  } } } } }\n`

type Result = "num" | "bool"
type Shape = "flat" | "nested" | "refused"

interface Row {
  readonly name: string
  readonly result: Result
  /** The body, inside `export function <name>(x: number): <result> { … }`. */
  readonly body: string
  /** The inputs Node and Lean are compared on: every branch, and the short-circuit cases. */
  readonly inputs: readonly number[]
  /** What the translator emits: `flat` (the new form), `nested` (the form before this task), `refused` (`TSL-E500`). */
  readonly shape: Shape
  /** The row's nested emission (the control) fails in Lean on depth. */
  readonly deepWhenNested: boolean
}

/** The inputs of a row over the probing helpers `hit`/`at`: every operand `k` decides at `x = k`, throws at `1000 + k`
 * and decides at `1001 + k`, where operand `k + 1` would throw if it ran. */
const hitInputs = (n: number): number[] => [-1, ...range(n + 1), ...range(n + 2, 1000)]

const ROWS: readonly Row[] = [
  // `else if` ladders (acceptance: 120 branches, `return` form)
  { name: "ladder120", result: "num", body: ladder("  ", 119, (k) => `x === ${k}`, (k) => `return ${k}`, "return -1"), inputs: range(122, -1), shape: "flat", deepWhenNested: true },
  { name: "assign120", result: "num", body: `  let r = 0\n${ladder("  ", 119, (k) => `x === ${k}`, (k) => `r = ${k * 2}`, "r = -1")}  return r\n`, inputs: range(122, -1), shape: "flat", deepWhenNested: true },
  { name: "noElse60", result: "num", body: `  let r = -1\n${ladder("  ", 60, (k) => `x === ${k}`, (k) => `r = ${k}`, null)}  return r\n`, inputs: range(62, -1), shape: "flat", deepWhenNested: false },
  // the tests are fallible calls that throw: each runs only after every earlier one was false
  { name: "hitLadder40", result: "num", body: ladder("  ", 40, (k) => `hit(x, ${k})`, (k) => `return ${k}`, "return -1"), inputs: hitInputs(40), shape: "flat", deepWhenNested: false },
  { name: "nestedLadder100", result: "num", body: nested5(ladder("  ", 99, (k) => `x === ${k}`, (k) => `return ${k}`, "return -1")) + "  return -2\n", inputs: range(102, -11), shape: "flat", deepWhenNested: true },
  // jumps out of the arms: `continue`, `break`, `return` in a `for…of` and in a `while`
  {
    name: "forLadder30",
    result: "num",
    body: `  let s = 0\n  for (const y of [x, x + 1, x + 2]) {\n${ladder("    ", 30, (k) => `y === ${k}`, (k) => (k === 0 ? "continue" : k === 2 ? "break" : k === 4 ? "return -5" : `s = s + ${k}`), "s = s + 1000")}  }\n  return s\n`,
    inputs: range(35, -3),
    shape: "flat",
    deepWhenNested: false,
  },
  {
    name: "whileLadder30",
    result: "num",
    body: `  let s = 0\n  let i = 0\n  while (i < 3) {\n    const y = x + i\n    i = i + 1\n${ladder("    ", 30, (k) => `y === ${k}`, (k) => (k === 0 ? "continue" : k === 2 ? "break" : k === 4 ? "return -5" : `s = s + ${k}`), "s = s + 1000")}  }\n  return s\n`,
    inputs: range(35, -3),
    shape: "flat",
    deepWhenNested: false,
  },
  // a test read for its truthiness (a number), then equalities
  { name: "truthyLadder10", result: "num", body: ladder("  ", 10, (k) => (k === 0 ? "x % 2" : `x === ${k * 2}`), (k) => `return ${k}`, "return -1"), inputs: range(25, -3), shape: "flat", deepWhenNested: false },
  // the bound: FLAT_CHAIN_MIN - 1 rungs keep the nested emission, FLAT_CHAIN_MIN rungs are flat
  { name: "ladder7", result: "num", body: ladder("  ", 7, (k) => `x === ${k}`, (k) => `return ${k}`, "return -1"), inputs: range(10, -1), shape: "nested", deepWhenNested: false },
  { name: "ladder8", result: "num", body: ladder("  ", 8, (k) => `x === ${k}`, (k) => `return ${k}`, "return -1"), inputs: range(11, -1), shape: "flat", deepWhenNested: false },
  // multi-statement blocks: every rung's block and the final `else` keep all their statements (two each here)
  {
    name: "armsLadder8",
    result: "num",
    body: `  let r = 0\n${ladder("  ", 8, (k) => `x === ${k}`, (k) => `r = ${k + 1}; r = r * 2`, "r = 99; r = r + 100")}  return r\n`,
    inputs: range(11, -1),
    shape: "flat",
    deepWhenNested: false,
  },
  // the ladder's boundary: an `else` that holds an `if` ladder followed by another statement is a final `else` block, not
  // more rungs (4 + 5 rungs: joined they would reach the bound, be emitted flat and drop the `r = r + 100` after the inner one)
  {
    name: "tailAfterIf",
    result: "num",
    body: `  let r = 0\n${ladder("  ", 4, (k) => `x === ${k}`, (k) => `r = ${k + 1}`, `${ladder("    ", 5, (k) => `x === ${k + 4}`, (k) => `r = ${k + 5}`, "r = 99").trim()}\n    r = r + 100`)}  return r\n`,
    inputs: range(12, -1),
    shape: "nested",
    deepWhenNested: false,
  },
  // a ladder in a carrying `try` keeps the nested emission (its `else` blocks re-declare the carried locals' instance)
  {
    name: "tryLadder9",
    result: "num",
    body: `  let r = 0\n  try {\n${ladder("    ", 9, (k) => `x === ${k}`, (k) => `r = ${10 + k}`, "r = -1")}    if (x === 50) {\n      throw "boom"\n    }\n  } catch (e) {\n    r = -2\n  }\n  return r\n`,
    inputs: [...range(11, -1), 50],
    shape: "nested",
    deepWhenNested: false,
  },
  // T-OUT-26 (C10.23): a `switch` of FLAT_CHAIN_MIN cases or more is the flat ladder (each case a rung, the `default` the
  // final `else`): every case and the default, at the bound and past the nested emission's limits (67: over the depth
  // budget; 83 and 250: Lean fails on the nested chain)
  { name: "switch7", result: "num", body: switchOf("  ", "x", 7, own, (k) => `return ${k}`, "return -1"), inputs: range(9, -1), shape: "nested", deepWhenNested: false },
  { name: "switch8", result: "num", body: switchOf("  ", "x", 8, own, (k) => `return ${k}`, "return -1"), inputs: range(10, -1), shape: "flat", deepWhenNested: false },
  { name: "switch67", result: "num", body: switchOf("  ", "x", 67, own, (k) => `return ${k}`, "return -1"), inputs: range(69, -1), shape: "flat", deepWhenNested: false },
  { name: "switch83", result: "num", body: switchOf("  ", "x", 83, own, (k) => `return ${k}`, "return -1"), inputs: range(85, -1), shape: "flat", deepWhenNested: true },
  { name: "switch250", result: "num", body: switchOf("  ", "x", 250, own, (k) => `return ${k}`, "return -1"), inputs: range(252, -1), shape: "flat", deepWhenNested: true },
  // cases that assign a local and `break` to the statement after the switch; a switch without a `default`
  {
    name: "breakSwitch10",
    result: "num",
    body: `  let r = 0\n${switchOf("  ", "x", 10, own, (k) => `r = ${k * 3}\n      break`, "r = -1")}  r = r + 1\n  return r\n`,
    inputs: range(12, -1),
    shape: "flat",
    deepWhenNested: false,
  },
  { name: "noDefaultSwitch8", result: "num", body: `  let r = -1\n${switchOf("  ", "x", 8, own, (k) => `r = ${k + 1}\n      break`, null)}  return r\n`, inputs: range(10, -1), shape: "flat", deepWhenNested: false },
  // grouped labels (`case 2k: case 2k+1:`): the rung's test is their disjunction
  { name: "groupSwitch10", result: "num", body: switchOf("  ", "x", 10, (k) => [2 * k, 2 * k + 1], (k) => `return ${k}`, "return -1"), inputs: range(22, -1), shape: "flat", deepWhenNested: false },
  // a label repeated by a later case: the first case that matches is taken (the cases run in order)
  { name: "dupSwitch9", result: "num", body: switchOf("  ", "x", 9, (k) => [k === 8 ? 3 : k], (k) => `return ${k === 8 ? 99 : k}`, "return -1"), inputs: range(10, -1), shape: "flat", deepWhenNested: false },
  // an optional-number scrutinee: each test binds (`JsNum.strictEq`) and runs in its own thunk, only when reached
  {
    name: "optSwitch10",
    result: "num",
    body: `  const u: number | undefined = x > 100 ? undefined : x\n${switchOf("  ", "u", 10, own, (k) => `return ${k}`, "return -1")}`,
    inputs: [...range(12, -1), 150],
    shape: "flat",
    deepWhenNested: false,
  },
  // a scrutinee that is not a local: evaluated once, before the tests, which read its value
  { name: "exprSwitch10", result: "num", body: switchOf("  ", "x * 2 + 1", 10, own, (k) => `return ${k}`, "return -1"), inputs: range(12, -2), shape: "flat", deepWhenNested: false },
  // a switch in a carrying `try` keeps the nested emission, as a ladder does
  {
    name: "trySwitch9",
    result: "num",
    body: `  let r = 0\n  try {\n${switchOf("    ", "x", 9, own, (k) => `r = ${10 + k}\n        break`, "r = -1")}    if (x === 50) {\n      throw "boom"\n    }\n  } catch (e) {\n    r = -2\n  }\n  return r\n`,
    inputs: [...range(11, -1), 50],
    shape: "nested",
    deepWhenNested: false,
  },
  // `||` / `&&` chains (acceptance: 250 operands, `return` form)
  { name: "or250", result: "bool", body: `  return ${joined(250, " || ", (k) => `x === ${k}`)}\n`, inputs: range(252, -1), shape: "flat", deepWhenNested: true },
  { name: "and250", result: "bool", body: `  return ${joined(250, " && ", (k) => `x !== ${k}`)}\n`, inputs: range(252, -1), shape: "flat", deepWhenNested: true },
  { name: "hitOr120", result: "bool", body: `  return ${joined(120, " || ", (k) => `hit(x, ${k})`)}\n`, inputs: hitInputs(120), shape: "flat", deepWhenNested: false },
  { name: "hitAnd120", result: "bool", body: `  return ${joined(120, " && ", (k) => `!hit(x, ${k})`)}\n`, inputs: hitInputs(120), shape: "flat", deepWhenNested: false },
  // pure operands: one term over a list
  { name: "pureOr250", result: "bool", body: `  const b = x > 3\n  const c = x > 1\n  return ${joined(250, " || ", (k) => (k % 2 === 0 ? "c" : "b"))}\n`, inputs: range(6), shape: "flat", deepWhenNested: true },
  { name: "pureAnd250", result: "bool", body: `  const b = x > 3\n  const c = x > 1\n  return ${joined(250, " && ", (k) => (k % 2 === 0 ? "c" : "b"))}\n`, inputs: range(6), shape: "flat", deepWhenNested: true },
  { name: "nestedOr240", result: "bool", body: nested5(`  return ${joined(240, " || ", (k) => `x === ${k}`)}\n`) + "  return false\n", inputs: range(245, -11), shape: "flat", deepWhenNested: true },
  // a right-nested chain (parenthesised) is the same chain; a first operand with bindings before pure ones runs them first
  { name: "rightOr10", result: "bool", body: `  return ${range(10).map((k) => `x === ${k}`).reduceRight((acc, t) => `${t} || (${acc})`)}\n`, inputs: range(12, -1), shape: "flat", deepWhenNested: false },
  { name: "firstBindsOr10", result: "bool", body: `  const b = x > 3\n  const c = x === 1\n  return x === 2 || ${joined(9, " || ", (k) => (k % 2 === 0 ? "b" : "c"))}\n`, inputs: range(6), shape: "flat", deepWhenNested: false },
  // only the second operand has bindings, the rest are pure: the operands are thunks (the pure term would lose them)
  { name: "secondBindsOr10", result: "bool", body: `  const b = x > 3\n  const c = x === 1\n  return b || x === 2 || ${joined(8, " || ", (k) => (k % 2 === 0 ? "c" : "b"))}\n`, inputs: range(6), shape: "flat", deepWhenNested: false },
  { name: "or7", result: "bool", body: `  return ${joined(7, " || ", (k) => `x === ${k}`)}\n`, inputs: range(9, -1), shape: "nested", deepWhenNested: false },
  { name: "or8", result: "bool", body: `  return ${joined(8, " || ", (k) => `x === ${k}`)}\n`, inputs: range(10, -1), shape: "flat", deepWhenNested: false },
  // `??` chains: pure options, and fallible operands that throw
  { name: "nullish250", result: "num", body: `  const u: number | undefined = x > 1000 ? x : undefined\n  return ${each(249, () => "u ?? ")}x\n`, inputs: [0, 7, 1000, 1001, 5000], shape: "flat", deepWhenNested: true },
  // pure options present from different inputs with different values: the first present one, in source order, is the value
  {
    name: "pureNullish8",
    result: "num",
    body: `${each(8, (k) => `  const o${k}: number | undefined = x >= ${k + 1} ? ${10 * (k + 1)} : undefined\n`)}  return ${each(8, (k) => `o${7 - k} ?? `)}-1\n`,
    inputs: range(11, -1),
    shape: "flat",
    deepWhenNested: false,
  },
  { name: "hitNullish120", result: "num", body: `  return ${each(120, (k) => `at(x, ${k}) ?? `)}-1\n`, inputs: hitInputs(120), shape: "flat", deepWhenNested: false },
  // still too deep: an operand is a conditional nested 60 deep in the value of another (each with its own bindings; T-P6-234 flattens those after the `:`), refused located by the depth check
  { name: "deepOperands", result: "bool", body: `  return ${each(9, (k) => `x === ${k} || `)}${deepCond(60)}\n`, inputs: [], shape: "refused", deepWhenNested: true },
]

function deepCond(m: number): string {
  return m === 0 ? "x === 99" : `(x > ${m} ? ${deepCond(m - 1)} : x !== ${m + 1})`
}

const HELPERS = `function hit(x: number, k: number): boolean {
  if (x === 1000 + k) {
    throw "boom"
  }
  return x === k || x === 1001 + k
}

function at(x: number, k: number): number | undefined {
  if (x === 1000 + k) {
    throw "boom"
  }
  return x === k || x === 1001 + k ? k * 10 : undefined
}
`

/** The fixture's text: the probing helpers, then one function per row. */
export function fixtureSource(): string {
  const parts = ["// Generated by expression-chain-depth.test.ts (fixtureSource): the probing helpers, then one function per row of ROWS.\n", HELPERS]
  for (const row of ROWS) parts.push(`export function ${row.name}(x: number): ${row.result === "num" ? "number" : "boolean"} {\n${row.body}}\n`)
  return parts.join("\n")
}

/** A chain past the loader's nesting bound (T-CHK-16, 256 levels): 500 operands. */
export function loaderFixtureSource(): string {
  return `// Generated by expression-chain-depth.test.ts (loaderFixtureSource): a chain past the loader's nesting bound.\n\nexport function or500(x: number): boolean {\n  return ${joined(500, " || ", (k) => `x === ${k}`)}\n}\n`
}

/* ------------------------------------------------------------------ *
 * Translation, Node and Lean
 * ------------------------------------------------------------------ */

/** The fixture's module, read once for the file (T-P6-126). It is frozen, so a test that changed it would throw rather than
 * reach the next. */
let mod: TsirModule

beforeAll(async () => {
  const { program } = await recorded(`${FIXTURE}/tsconfig.json`)
  mod = deepFreeze(program.modules.find((m) => m.path === `${FIXTURE}/input.ts`) as TsirModule)
}, 180_000)

function deepFreeze<T>(value: T): T {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value
  Object.freeze(value)
  for (const child of Object.values(value)) deepFreeze(child)
  return value
}

/** The module's translation: `flat` the emission of this task (off: the nested one before it), `checked` T-OUT-21's
 * depth check. */
function translated(mods: readonly TsirModule[], flat: boolean, checked: boolean): Translation {
  const before = { flat: flatChains.enabled, checked: elaboration.enabled }
  flatChains.enabled = flat
  elaboration.enabled = checked
  try {
    return translate(mods)
  } finally {
    flatChains.enabled = before.flat
    elaboration.enabled = before.checked
  }
}

const outcomeOf = (translation: Translation, mod: TsirModule, name: string): DeclarationOutcome => {
  const fn = mod.functions.find((f) => f.name === name)
  expect(fn, name).toBeDefined()
  return translation.declarations.get(fn!.id as string)!
}

/** The module's Lean file, from its first `namespace` on. */
const fileOf = (mod: TsirModule, translation: Translation): string[] => {
  const file = translation.files[translation.modules.get(mod.path)!.file]!.split("\n")
  return file.slice(file.findIndex((l) => l.startsWith("namespace ")))
}

/** The emitted text of one function: its `def` line up to the next `def` or `end`. */
function defText(mod: TsirModule, translation: Translation, name: string): string {
  const lines = fileOf(mod, translation)
  const start = lines.findIndex((l) => new RegExp(`^def \\S*\\b${name} `).test(l))
  expect(start, name).toBeGreaterThanOrEqual(0)
  const end = lines.findIndex((l, i) => i > start && (l.startsWith("def ") || l.startsWith("end ")))
  return lines.slice(start, end).join("\n")
}

/** Lean's errors in `text`, by the function they are in (the last `def` at or above the error). */
async function errorsByOwner(text: string, name: string, limit = false): Promise<{ readonly output: string; readonly byOwner: ReadonlyMap<string, readonly string[]> }> {
  const run = await lean(text, { name, limit, runTimeoutMs: 900000 })
  const lines = text.split("\n")
  const owner = (line: number): string => {
    for (let i = line - 1; i >= 0; i--) {
      const def = /^def (?:\S*\.)?(\w+)/.exec(lines[i]!)
      if (def !== null) return def[1]!
      const guard = /^#guard .* -- (\w+)$/.exec(lines[i]!)
      if (guard !== null && i === line - 1) return `guard:${guard[1]}`
    }
    return "?"
  }
  const byOwner = new Map<string, string[]>()
  for (const line of run.output.split("\n")) {
    const m = /:(\d+):\d+: error: (.*)/.exec(line)
    if (m === null) continue
    const who = owner(Number(m[1]))
    byOwner.set(who, [...(byOwner.get(who) ?? []), m[2]!])
  }
  return { output: run.output, byOwner }
}

/** What Node does for `f(x)`: it returns a value or throws one. */
function nodeOutcome(f: (x: number) => number | boolean, x: number): { readonly value: number | boolean } | { readonly thrown: unknown } {
  try {
    return { value: f(x) }
  } catch (thrown) {
    return { thrown }
  }
}


/** One `#guard` per function: Lean's outcome on every input equals Node's (the value, or a throw). */
function guardOf(row: Row, outcome: Extract<DeclarationOutcome, { readonly status: "emitted" }>, f: (x: number) => number | boolean): string {
  const generic = outcome.errorType === "generic" ? " (ε := TsLean.TslValue)" : ""
  const cases = row.inputs.map((x) => {
    const node = nodeOutcome(f, x)
    const expected = "value" in node ? node.value : undefined
    if (typeof expected === "number") expect(Number.isSafeInteger(expected), `${row.name}(${x})`).toBe(true)
    const call = `(${outcome.lean}${generic} ${numberTerm(x)}).run`
    return "thrown" in node ? `(match ${call} with | ${ENDS.throws(thrownTest(node.thrown, mod.functions.find((f) => f.name === row.name)!.throws, mod))} | _ => false)` : `(match ${call} with | some (.ok r) => decide (r = ${scalarTerm(node.value)}) | _ => false)`
  })
  return `#guard [${cases.join(",\n  ")}].all id -- ${row.name}`
}

const LONG = ROWS.filter((row) => row.deepWhenNested && row.shape !== "refused")

/* ------------------------------------------------------------------ *
 * The tests
 * ------------------------------------------------------------------ */

describe("the fixtures are the generated ones", () => {
  it("input.ts", () => {
    expect(readFileSync(join(REPO, FIXTURE, "input.ts"), "utf8")).toBe(fixtureSource())
  })
  it("loader/input.ts", () => {
    expect(readFileSync(join(REPO, LOADER_FIXTURE, "input.ts"), "utf8")).toBe(loaderFixtureSource())
  })
})

describe("the flat form: which chains, and what is emitted", () => {
  it("the bound is 8 rungs or operands", () => {
    expect(FLAT_CHAIN_MIN).toBe(8)
    expect(flatChains).toEqual({ enabled: true })
  })

  it("each row is emitted flat, nested or refused as the row says", () => {
    const checked = translated([mod], true, true)
    for (const row of ROWS) {
      const outcome = outcomeOf(checked, mod, row.name)
      if (row.shape === "refused") {
        expect(outcome.status, row.name).toBe("refused")
        continue
      }
      expect(outcome.status, row.name).toBe("emitted")
      const text = defText(mod, checked, row.name)
      const flat = /_root_\.List\.(findSomeM\?|anyM|allM|or|and|findSome\?) /.test(text)
      expect(flat, `${row.name}:\n${text}`).toBe(row.shape === "flat")
    }
  })

  it("a ladder is the tests as thunks run by `List.findSomeM?`, then one `match` on the index", () => {
    const text = defText(mod, translated([mod], true, true), "ladder8")
    const lines = text.split("\n")
    const head = lines.findIndex((l) => /^ {4}let sel_\d+ ← _root_\.List\.findSomeM\? \(fun x => x \(\)\) \[$/.test(l))
    expect(head, text).toBe(2)
    expect(lines.filter((l) => l === "        fun (_ : Unit) => do")).toHaveLength(8)
    // each thunk's last line is its test as an index, then a separator (the last closes the list)
    expect(lines.filter((l) => /^ {10}pure \(if eq_\d+ then some \d+ else none\)[,\]]$/.test(l)).map((l) => /some (\d+)/.exec(l)![1])).toEqual(["0", "1", "2", "3", "4", "5", "6", "7"])
    expect(lines.filter((l) => l.endsWith("]"))).toHaveLength(1)
    expect(lines.filter((l) => /^ {4}\| /.test(l))).toEqual([...range(8).map((k) => `    | some ${k} =>`), "    | _ =>"])
    expect(text).not.toMatch(/^\s+else$/m)
  })

  it("a ladder's tests and blocks are emitted in the nested emission's order (test 0, block 0, test 1, …)", () => {
    const text = defText(mod, translated([mod], true, true), "forLadder30")
    // the tests bind `eq_N` in the thunks, the blocks `s = s + k` bind `add_N` in the arms: by number, they alternate
    const tests = [...text.matchAll(/let eq_(\d+) ←/g)].map((m) => Number(m[1]))
    const blocks = [...text.matchAll(/\| some (\d+) =>\n\s+let add_(\d+) ←/g)].map((m) => [Number(m[1]), Number(m[2])] as const)
    expect(tests).toHaveLength(30)
    expect(blocks.length).toBeGreaterThan(20)
    for (const [k, add] of blocks) {
      expect(add, `block ${k}`).toBeGreaterThan(tests[k]!)
      if (k + 1 < tests.length) expect(add, `block ${k}`).toBeLessThan(tests[k + 1]!)
    }
  })

  it("a fallible chain is one binding over thunks (`anyM` / `allM` / `findSomeM?`); a pure one is a term over a list", () => {
    const checked = translated([mod], true, true)
    expect(defText(mod, checked, "or8")).toMatch(/^ {4}let or_\d+ ← _root_\.List\.anyM \(fun x => x \(\)\) \[$/m)
    expect(defText(mod, checked, "hitAnd120")).toMatch(/^ {4}let and_\d+ ← _root_\.List\.allM \(fun x => x \(\)\) \[$/m)
    expect(defText(mod, checked, "hitNullish120")).toMatch(/_root_\.List\.findSomeM\? \(fun x => x \(\)\) \[$/m)
    expect(defText(mod, checked, "pureOr250")).toMatch(/return \(_root_\.List\.or \[c, b, c, b, /)
    expect(defText(mod, checked, "pureAnd250")).toMatch(/return \(_root_\.List\.and \[c, b, c, b, /)
    // the first operand's bindings run before the pure term; a right-nested chain is the same flat chain
    expect(defText(mod, checked, "firstBindsOr10")).toMatch(/let eq_\d+ ← TsLean\.JsNum\.strictEq x \(TsLean\.JsNum\.int 2\)\n {4}return \(_root_\.List\.or \[eq_\d+, b, c, /)
    expect(defText(mod, checked, "rightOr10").match(/fun \(_ : Unit\) => do/g)).toHaveLength(10)
    expect(defText(mod, checked, "nullish250")).toMatch(/\(_root_\.List\.findSome\? \(fun o => o\) \[u, /)
  })

  it("under the bound, and with the flat form off, the emission is the nested one", () => {
    const on = translated([mod], true, false)
    const off = translated([mod], false, false)
    // the same text up to the fresh names' numbers (the flat rows before them use other names)
    const renumbered = (text: string): string => text.replaceAll(/(?<=_)\d+/g, "N")
    for (const name of ["ladder7", "or7", "tryLadder9", "tailAfterIf", "switch7", "trySwitch9"]) expect(renumbered(defText(mod, on, name)), name).toBe(renumbered(defText(mod, off, name)))
    for (const row of ROWS.filter((r) => r.shape === "flat")) expect(defText(mod, off, row.name), row.name).not.toMatch(/_root_\.List\./)
  })
})

describe("a switch of FLAT_CHAIN_MIN cases or more is the flat ladder (T-OUT-26)", () => {
  /** The function's text with its fresh names' numbers replaced by `N`. */
  const renumbered = (text: string): string => text.replaceAll(/(?<=_)\d+/g, "N")
  /** The test of `case k`. `switch (-0)` takes `case 0`: -0 is a value of its own, and `===` holds it equal to 0 (T-P6-683). */
  const isCase = (value: string, k: number): string => (k === 0 ? `(${value} == (TsLean.JsNum.int 0) || ${value} == TsLean.JsNum.negZero)` : `(${value} == (TsLean.JsNum.int ${k}))`)
  const thunkTests = (text: string): string[] => [...text.matchAll(/^ {10}pure \(if (.*) then some (\d+) else none\)[,\]]$/gm)].map((m) => `${m[2]}: ${m[1]}`)

  it("a switch of fewer than 8 cases is the nested chain, byte for byte as before (up to the fresh names' numbers)", () => {
    const cases = range(7).flatMap((k) => [`    ${k === 0 ? "if" : "else if"} ${isCase("x", k)} then`, `      return (TsLean.JsNum.int ${k})`])
    const expected = [
      "def switch7 {ε : Type} (x : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=",
      "  do",
      ...cases,
      "    else",
      "      let neg_N ← TsLean.JsNum.neg (TsLean.JsNum.int 1)",
      "      return neg_N",
      "    TsLean.failModel TsLean.ModelError.unsupported",
    ]
    expect(renumbered(defText(mod, translated([mod], true, true), "switch7"))).toBe(expected.join("\n"))
  })

  it("the cases are the rungs, in order (test k selects k), and the default is the last arm", () => {
    const checked = translated([mod], true, true)
    const text = defText(mod, checked, "switch8")
    expect(text).toMatch(/^ {4}let sel_\d+ ← _root_\.List\.findSomeM\? \(fun x => x \(\)\) \[$/m)
    expect(thunkTests(text)).toEqual(range(8).map((k) => `${k}: ${isCase("x", k)}`))
    const arms = text.split("\n").filter((l) => /^ {4}\| /.test(l))
    expect(arms).toEqual([...range(8).map((k) => `    | some ${k} =>`), "    | _ =>"])
    expect(renumbered(text.slice(text.indexOf("    | _ =>")))).toBe("    | _ =>\n        let neg_N ← TsLean.JsNum.neg (TsLean.JsNum.int 1)\n        return neg_N\n    TsLean.failModel TsLean.ModelError.unsupported")
    expect(text).not.toMatch(/^\s+else\b/m)
    // a repeated label: the later case keeps its place (index 8), after the first case with that label
    const dup = defText(mod, checked, "dupSwitch9")
    expect(thunkTests(dup)).toEqual([...range(8).map((k) => `${k}: ${isCase("x", k)}`), "8: (x == (TsLean.JsNum.int 3))"])
    expect(dup).toMatch(/\| some 8 =>\n {8}return \(TsLean\.JsNum\.int 99\)/)
    // grouped labels: the rung's test is their disjunction; no default: the last arm does nothing
    expect(thunkTests(defText(mod, checked, "groupSwitch10"))).toEqual(range(10).map((k) => `${k}: ${isCase("x", 2 * k)} || ${isCase("x", 2 * k + 1)}`))
    expect(defText(mod, checked, "noDefaultSwitch8")).toMatch(/\n {4}\| _ =>\n {8}pure \(\)\n {4}return r$/)
  })

  it("the scrutinee is evaluated once, before the tests, which read its value", () => {
    const text = defText(mod, translated([mod], true, true), "exprSwitch10")
    expect(text.match(/TsLean\.JsNum\.mul /g)).toHaveLength(1)
    expect(text.match(/TsLean\.JsNum\.add /g)).toHaveLength(1)
    const value = /let (add_\d+) ← TsLean\.JsNum\.add /.exec(text)![1]!
    expect(text.indexOf(value)).toBeLessThan(text.indexOf("_root_.List.findSomeM?"))
    expect(thunkTests(text)).toEqual(range(10).map((k) => `${k}: ${isCase(value, k)}`))
  })

  it("a test that binds (an optional number) is bound in its own thunk, so it runs only when every earlier case was false", () => {
    const lines = defText(mod, translated([mod], true, true), "optSwitch10").split("\n")
    const binds = lines.flatMap((l, i) => (/^ {10}let eq_\d+ ← match u, \(some \(TsLean\.JsNum\.int \d+\)\) with$/.test(l) ? [i] : []))
    expect(binds).toHaveLength(10)
    for (const i of binds) expect(lines[i - 1], lines[i]).toBe("        fun (_ : Unit) => do")
    expect(lines.filter((l) => l.includes("TsLean.JsNum.strictEq"))).toHaveLength(10)
  })
})

describe("a test or operand that writes a local keeps the nested emission", () => {
  it("writesLocal: an assignment or write-back line, not a `let`, an arm or a record field", () => {
    expect(writesLocal(["c := { c with n := post_1 }"])).toBe(true)
    expect(writesLocal(["let out ← f x", "  r := v"])).toBe(true)
    expect(writesLocal(["let x := 1\n  s := x"])).toBe(true)
    expect(writesLocal(["let x := 1", "let mut y := 2", "let z ← f (a := 1)", "  | some v => pure v", "  ({ o with n := 1 } : T)"])).toBe(false)
  })

  // Hand-built TSIR (the front does not produce a backward call from source yet): `bump(c)` writes `c` back.
  const bumpTest = (k: number): TsirExpr => num("gt", call("bump", [local("c", COUNTER)], NUM), lit(100 + k))
  const x = local("x", NUM)
  const ladderBody = (rungs: number): TsirStmt[] => {
    let rest: TsirStmt[] = [ret(field(local("c", COUNTER), "n", NUM))]
    for (let k = rungs - 1; k >= 0; k--) rest = [when(k === 0 ? strictEq(x, lit(0)) : bumpTest(k), [ret(lit(k === 0 ? 100 : k))], rest)]
    return [let_("c", COUNTER, counterOf(0)), ...rest]
  }
  const orChain = (operands: number): TsirExpr =>
    range(operands - 1).reduce((acc: TsirExpr, k) => e("logic", BOOL, { op: "or", l: acc, r: bumpTest(k) }), strictEq(x, lit(0)))
  // only the second operand writes back (the check reads every operand after the first, not from the third on)
  const secondBumpsOr = (operands: number): TsirExpr =>
    range(operands - 2).reduce((acc: TsirExpr, k) => e("logic", BOOL, { op: "or", l: acc, r: strictEq(x, lit(k + 2)) }), e("logic", BOOL, { op: "or", l: strictEq(x, lit(0)), r: bumpTest(0) }))
  const MOD = moduleOf(REL, {
    types: TYPES,
    functions: [
      fn("bump", C, NUM, [{ k: "assign", target: { k: "field", base: { k: "local", local: "l:c" }, name: "n" }, value: num("add", field(local("c", COUNTER), "n", NUM), lit(1)) } as TsirStmt, ret(field(local("c", COUNTER), "n", NUM))], { mutates: ["c"] }),
      fn("bumpLadder", [["x", NUM]], NUM, ladderBody(9)),
      fn("bumpOr", [["x", NUM]], NUM, [let_("c", COUNTER, counterOf(0)), let_("b", BOOL, orChain(9)), ret(num("add", field(local("c", COUNTER), "n", NUM), lit(0)))]),
      fn("bumpSecondOr", [["x", NUM]], NUM, [let_("c", COUNTER, counterOf(0)), let_("b", BOOL, secondBumpsOr(9)), ret(num("add", field(local("c", COUNTER), "n", NUM), lit(0)))]),
    ],
  })

  it("the ladder and the chain are nested, and Lean computes the write-backs in order", { timeout: 600000 }, async () => {
    const text = moduleText(MOD).join("\n")
    const ladderText = text.slice(text.indexOf("bumpLadder "), text.indexOf("bumpOr "))
    expect(ladderText).not.toMatch(/_root_\.List\./)
    expect(ladderText).toMatch(/^\s+else$/m)
    expect(text.slice(text.indexOf("bumpOr "), text.indexOf("bumpSecondOr "))).not.toMatch(/_root_\.List\./)
    expect(text.slice(text.indexOf("bumpSecondOr "))).not.toMatch(/_root_\.List\./)
    const name = (n: string): string => `${moduleText(MOD).find((l) => l.startsWith("namespace "))!.slice("namespace ".length)}.${n}`
    const guards = [
      // x = 0: the first test decides, no bump; otherwise the eight bump tests run (all false) and `c.n` is 8
      `#guard match (${name("bumpLadder")} (ε := TsLean.TslValue) (TsLean.JsNum.int 0)).run with | some (.ok r) => decide (r = TsLean.JsNum.int 100) | _ => false`,
      `#guard match (${name("bumpLadder")} (ε := TsLean.TslValue) (TsLean.JsNum.int 5)).run with | some (.ok r) => decide (r = TsLean.JsNum.int 8) | _ => false`,
      `#guard match (${name("bumpOr")} (ε := TsLean.TslValue) (TsLean.JsNum.int 0)).run with | some (.ok r) => decide (r = TsLean.JsNum.int 0) | _ => false`,
      `#guard match (${name("bumpOr")} (ε := TsLean.TslValue) (TsLean.JsNum.int 5)).run with | some (.ok r) => decide (r = TsLean.JsNum.int 8) | _ => false`,
      // x = 0: the first operand decides, no bump; otherwise the second operand bumps once, then `x === k` runs
      `#guard match (${name("bumpSecondOr")} (ε := TsLean.TslValue) (TsLean.JsNum.int 0)).run with | some (.ok r) => decide (r = TsLean.JsNum.int 0) | _ => false`,
      `#guard match (${name("bumpSecondOr")} (ε := TsLean.TslValue) (TsLean.JsNum.int 5)).run with | some (.ok r) => decide (r = TsLean.JsNum.int 1) | _ => false`,
      `#guard match (${name("bumpSecondOr")} (ε := TsLean.TslValue) (TsLean.JsNum.int 50)).run with | some (.ok r) => decide (r = TsLean.JsNum.int 1) | _ => false`,
    ]
    const run = await lean(`${HEADER([MOD])}\n${text}\n${guards.join("\n")}\n`, { name: "ChainWriteBack" })
    expect(run.output).not.toContain(": error:")
    expect(run.status).toBe(0)
  })
})

describe("the depth estimate reads a list literal's items side by side", () => {
  const thunk = (body: readonly string[], last: string): string[] => ["    fun (_ : Unit) => do", ...body.map((l) => `      ${l}`), `      ${last}`]
  it("each item starts at the list's base, not after the items before it", () => {
    // the bind costs 2 and its block starts 5 below: every item's `fun` sits at 7, its body at 13
    const items = range(50).flatMap((k) => thunk(["let a ← f x"], `pure a${k === 49 ? "]" : ","}`))
    expect(elaborationDepth(["let r ← _root_.List.anyM (fun x => x ()) [", ...items, "pure r"])).toBe(16)
  })
  it("the deepest item counts", () => {
    const items = [...thunk(["let a ← f x"], "pure a,"), ...thunk(range(10).map(() => "let a ← f x"), "pure a]")]
    expect(elaborationDepth(["let r ← _root_.List.anyM (fun x => x ()) [", ...items, "pure r"])).toBe(13 + 20 + 1)
  })
  it("a block not opened by `[` still sums", () => {
    expect(elaborationDepth(["let r ← (do", ...range(50).map(() => "    let a ← f x"), "  )", "pure r"])).toBe(7 + 100)
  })
})

describe("long ladders and chains elaborate in Lean with Node's values; what is still too deep is refused located", () => {
  it("the checked module elaborates whole and agrees with Node on every branch; the nested control fails on depth", { timeout: 1800000 }, async () => {
    const checked = translated([mod], true, true)
    const node = (await import(pathToFileURL(join(REPO, FIXTURE, "input.ts")).href)) as Record<string, (x: number) => number | boolean>

    // 1. the translation: a #guard per emitted row, over every input
    const guards: string[] = []
    for (const row of ROWS) {
      const outcome = outcomeOf(checked, mod, row.name)
      if (row.shape === "refused" || outcome.status !== "emitted") continue
      guards.push(guardOf(row, outcome, node[row.name]!))
    }
    expect(guards).toHaveLength(ROWS.filter((r) => r.shape !== "refused").length)
    const whole = await errorsByOwner([HEADER([mod]), ...fileOf(mod, checked), ...guards].join("\n"), "ChainDepthChecked")
    expect([...whole.byOwner.entries()], whole.output).toEqual([])

    // 2. the control: the nested emission (no depth check) fails on depth at exactly the long rows, and elaborates the rest
    const control = await errorsByOwner([HEADER([mod]), ...fileOf(mod, translated([mod], false, false))].join("\n"), "ChainDepthNested", true)
    for (const row of ROWS) {
      const errors = control.byOwner.get(row.name) ?? []
      if (row.deepWhenNested) expect(errors.some((m) => m.includes("maximum recursion depth has been reached")), `${row.name}: Lean rejects the nested emission\n${errors.join("\n")}`).toBe(true)
      else expect(errors, `${row.name}: Lean accepts the nested emission`).toEqual([])
    }
    expect(LONG.map((r) => r.name)).toEqual(["ladder120", "assign120", "nestedLadder100", "switch83", "switch250", "or250", "and250", "pureOr250", "pureAnd250", "nestedOr240", "nullish250"])
  })

  it("a chain whose operands are too deep is refused TSL-E500 at its function, and Lean rejects its unchecked emission", { timeout: 1800000 }, async () => {
    const checked = translated([mod], true, true)
    const outcome = outcomeOf(checked, mod, "deepOperands")
    expect(outcome.status).toBe("refused")
    if (outcome.status !== "refused") return
    expect(outcome.code).toBe("TSL-E500")
    expect(outcome.detail).toMatch(/^has a body too deep for Lean to elaborate: its `do` block nests \d+ elaboration steps deep, over the budget of 400/)
    const fn = mod.functions.find((f) => f.name === "deepOperands")!
    expect(outcome.span).toEqual(fn.span)
    expect(fileOf(mod, checked).join("\n").split("\n")).toContain(`-- TSL-E500: function deepOperands: ${outcome.detail}`)
    // without the check, the flat emission of the row is still too deep for Lean (the refusal is needed)
    const single: TsirModule = { ...mod, functions: mod.functions.filter((f) => f.name === "deepOperands") }
    const unchecked = translated([single], true, false)
    const run = await errorsByOwner([HEADER([single]), ...fileOf(single, unchecked)].join("\n"), "ChainDepthDeep", true)
    expect((run.byOwner.get("deepOperands") ?? []).some((m) => m.includes("maximum recursion depth has been reached")), run.output).toBe(true)
  })

  it("a chain past the loader's nesting bound is refused TSL-E006 at its line and column, before translation", async () => {
    const refused = await recorded(`${LOADER_FIXTURE}/tsconfig.json`).then(
      () => undefined,
      (error: unknown) => error,
    )
    expect(refused).toBeInstanceOf(ProjectErrors)
    const errors = (refused as ProjectErrors).errors
    expect(errors.map((d) => d.code)).toEqual(["TSL-E006"])
    expect(errors[0]!.span.file).toBe(`${LOADER_FIXTURE}/input.ts`)
    expect(errors[0]!.span.line).toBe(4)
    expect(errors[0]!.span.column).toBeGreaterThan(1)
  })
})
