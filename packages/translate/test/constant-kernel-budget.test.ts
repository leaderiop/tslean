import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirConst, TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { COMPUTED_WEIGHT, CONTAINER_WEIGHT, literalWeight } from "../src/literal-size.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import {
  ARGUMENT_COST, ARGUMENT_DEPTH, BIND_COST, BLOCK_DEPTH, BRANCH_DEPTH, BUILD_DEPTH, DEFER_DEPTH, DEPTH_BUDGET, DIGIT_COST, ELEMENT_COST, ENTRY_COST, FIELD_DEPTH, FRAME_DEPTH,
  INDEX_DEPTH, KEEP_DEPTH, KEY_COST, KIND_DEPTH, LENGTH_DEPTH, NODE_COST, NUMBER_KEY_COST, PARSE_COST, READ_DEPTH, SEED_DEPTH, SLICE_DEPTH, SORT_NUMBER_COST, SORT_PAIR_COST, SORT_TEXT_COST, SORT_UNIT_COST, SORTED_KEY_COST, SORTED_NUMBER_COST, SORTED_UNIT_COST, TERM_BIND_COST, TERM_COST, TEST_DEPTH, TEXT_KEY_COST, WORK_BUDGET, unfolding, REFERENCE, reference, runConstant,
} from "../src/model-run.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import {
  BOOL, NUM, PATH, STR, add, arrayOf, arrayT, at, call, cond, constOf, eqOf, field, fnOf, forOf, global, index, lambda, letOf, libCall, lit, local, logic, not, num, objectOf, option, records, ret, spreadItems, stmt, typeTest, undef,
} from "./fixtures/mutation-model-run/harness.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { moduleOf } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { scalarTerm } from "./support/scalar-terms.ts"

const recorded = recordings(import.meta.url)

/** T-P6-227: how far Lean's kernel goes in the proof of a module constant, and what the reference run counts to stay below it.
 * Lean rejects a proof for its heartbeats (`WORK_BUDGET`) or for its depth (`DEPTH_BUDGET`), whatever the machine. The two
 * fixtures are one program at two sizes of its lists, written by `source`: each form is Node's value in Lean at the first and a
 * located refusal at the second. The elements are distinct and in no order: the kernel evaluates equal terms once, so a list with a
 * period hides what a form costs. */

const DIR = "packages/translate/test/fixtures/constant-kernel-budget"
const file = (name: string): string => `${DIR}/${name}.ts`

/** The first `n` of the 3000 numbers: of the first 1000 alone when that is enough, since the lists it goes through cost the constant too. */
const nums = (n: number): string => `${n <= 1000 ? "PART0" : "NUMS"}.slice(0, ${n})`
const words = (n: number): string => `WORDS.slice(0, ${n})`
const entries = (n: number): string => `PAIRS.slice(0, ${n})`
/** A list of `n` numbers, however long. */
const many = (n: number): string => `[${Array.from({ length: Math.ceil(n / 3000) }, (_, i) => `...NUMS.slice(0, ${Math.min(3000, n - 3000 * i)})`).join(", ")}]`

/** A function that does one operation for each element, on what it answered for the one before, and reads the last answer: `t`, first
 * `init`, is `next`, and `done` is returned. No iteration reads `t`, so each nests on the last. */
const LOOPS: readonly { readonly name: string; readonly type: string; readonly init: string; readonly next: string; readonly done: string }[] = [
  { name: "maxed", type: "number", init: "0", next: "Math.max(t, x)", done: "t + 1" },
  { name: "maxedOfThree", type: "number", init: "0", next: "Math.max(t, 1, x)", done: "t + 1" },
  { name: "maxedByCall", type: "number", init: "0", next: "larger(t, x)", done: "t + 1" },
  { name: "chosenLarger", type: "number", init: "0", next: "x > t ? x : t", done: "t + 1" },
  { name: "magnitude", type: "number", init: "3", next: "Math.abs(t)", done: "t + 1" },
  { name: "signed", type: "number", init: "3", next: "Math.sign(t)", done: "t + 1" },
  { name: "negated", type: "number", init: "3", next: "-t", done: "t + 1" },
  { name: "remainder", type: "number", init: "3", next: "t % 7", done: "t + 1" },
  { name: "flooredMagnitude", type: "number", init: "3", next: "Math.floor(Math.abs(t))", done: "t + 1" },
  { name: "integral", type: "boolean", init: "true", next: "Number.isInteger(Number(t))", done: "t ? 1 + 1 : 2 + 2" },
  { name: "trimmed", type: "string", init: '"a"', next: "t.trim()", done: "t.length + 1" },
  { name: "toggled", type: "string", init: '"a"', next: 't === "a" ? "b" : "a"', done: "t.length + 1" },
  { name: "ordered", type: "string", init: '"a"', next: 't < "b" ? "c" : "a"', done: "t.length + 1" },
  { name: "measured", type: "string", init: '"a"', next: 't.length === 1 ? "bb" : "a"', done: "t.length + 1" },
  { name: "defaulted", type: "string", init: '"a"', next: 't || "b"', done: "t.length + 1" },
  { name: "firstUnit", type: "string", init: '"a"', next: 't[0] ?? ""', done: "t.length + 1" },
  { name: "firstPiece", type: "string", init: '"a"', next: 't.split(",")[0] ?? ""', done: "t.length + 1" },
  { name: "encoded", type: "string", init: '"a"', next: 'JSON.stringify([t])[2] ?? ""', done: "t.length + 1" },
  { name: "truth", type: "boolean", init: "true", next: 'String(!t) === "true"', done: "t ? 1 + 1 : 2 + 2" },
  { name: "sliced", type: "ReadonlyArray<number>", init: "[1]", next: "t.slice(0, 1)", done: "t.length + 1" },
  { name: "filled", type: "ReadonlyArray<number>", init: "[1]", next: "t.length > 0 ? t : [x]", done: "t.length + 1" },
  { name: "reset", type: "ReadonlySet<string>", init: 'new Set(["a"])', next: "new Set([...t])", done: "t.size + 1" },
  { name: "held", type: "boolean", init: "true", next: "new Set([t]).has(true)", done: "t ? 1 + 1 : 2 + 2" },
  { name: "rebuilt", type: "Readonly<Record<string, number>>", init: 'Object.fromEntries([["a", 1] as const])', next: "Object.fromEntries(Object.entries(t))", done: '(t["a"] ?? 0) + 1' },
]

/** The largest size of each loop of {@link LOOPS} that is emitted. */
const EDGE: Readonly<Record<string, number>> = {
  maxed: 694,
  maxedOfThree: 347,
  maxedByCall: 693,
  chosenLarger: 694,
  magnitude: 797,
  signed: 797,
  negated: 2792,
  remainder: 2792,
  flooredMagnitude: 698,
  integral: 465,
  trimmed: 309,
  toggled: 242,
  ordered: 242,
  measured: 214,
  defaulted: 242,
  firstUnit: 242,
  firstPiece: 150,
  encoded: 135,
  truth: 146,
  sliced: 186,
  filled: 310,
  reset: 252,
  held: 265,
  rebuilt: 179,
}

/** The same loops from a value they are given, which is a constant: `t` is first `t0`. */
const READERS: readonly { readonly name: string; readonly type: string; readonly next: string; readonly done: string }[] = [
  { name: "trims", type: "string", next: "t.trim()", done: "t.length + 1" },
  { name: "appends", type: "string", next: 't + "a"', done: "t.length + 1" },
  { name: "magnitudes", type: "number", next: "Math.abs(t)", done: "t + 1" },
  { name: "negations", type: "number", next: "-t", done: "t + 1" },
]

/** Constants, each within the budget, for others to read: a number a deep run answers, and its text; a constant over that one; a list a
 * callback builds; a text that a search of such a list ends without. */
const READ: readonly string[] = [
  `const DEEP: number = trims(${nums(150)}, "a")`,
  "const DEEP_TEXT: string = String(DEEP)",
  `const DEEPER: string = String(trims(${nums(50)}, DEEP_TEXT))`,
  "function deepText(): string {",
  "  return DEEP_TEXT",
  "}",
  `const BUILT: ReadonlyArray<number> = ${nums(300)}.map((x) => x + 1)`,
  `const FOUND: string = ${nums(200)}.map((x): string => (x < 0 ? "a" : "b")).find((y) => y === "zz") ?? "a"`,
]

/** Each form over `n` elements: the size that is emitted, one that is refused, and the budget it is refused for. A size with `edge`
 * is the largest one emitted, and the refused one is the next. */
const FORMS: readonly { readonly name: string; readonly expr: (n: number) => string; readonly within: number; readonly past: number; readonly budget: "steps" | "deep"; readonly edge?: true }[] = [
  { name: "looped", expr: (n) => `sum(${many(n)})`, within: 1500, past: 4500, budget: "steps" },
  { name: "reduced", expr: (n) => `${many(n)}.reduce((a, b) => a + b, 0)`, within: 1000, past: 3500, budget: "steps" },
  { name: "mapped", expr: (n) => `${nums(n)}.map((x) => x + 1).length + 1`, within: 700, past: 2700, budget: "steps" },
  { name: "nested", expr: (n) => `pairs(${nums(n)})`, within: 30, past: 70, budget: "steps" },
  { name: "numberSet", expr: (n) => `new Set(${nums(n)}).size + 1`, within: 900, past: 1500, budget: "steps" },
  { name: "textSet", expr: (n) => `new Set(${words(n)}).size + 1`, within: 300, past: 500, budget: "deep" },
  { name: "mapRead", expr: (n) => `(new Map(${entries(n)}).get("k0") ?? 0) + 1`, within: 300, past: 600, budget: "deep" },
  { name: "objectRead", expr: (n) => `(Object.fromEntries(${entries(n)})["k0"] ?? 0) + 1`, within: 300, past: 600, budget: "deep" },
  { name: "sortedNumbers", expr: (n) => `(${nums(n)}.toSorted()[2] ?? 0) + 1`, within: 60, past: 160, budget: "steps" },
  { name: "sortedTexts", expr: (n) => `(${words(n)}.toSorted()[1] ?? "").length + 1`, within: 200, past: 500, budget: "steps" },
  { name: "sortedBy", expr: (n) => `(${nums(n)}.toSorted((a, b) => b - a)[0] ?? 0) + 1`, within: 12, past: 30, budget: "steps" },
  { name: "appended", expr: (n) => `doubled(${nums(n)})`, within: 120, past: 320, budget: "steps" },
  { name: "flipped", expr: (n) => `flips(${nums(n)})`, within: 2792, past: 2793, budget: "deep", edge: true },
  { name: "picked", expr: (n) => `picks(${nums(n)})`, within: 1117, past: 1118, budget: "deep", edge: true },
  { name: "reducedMax", expr: (n) => `${nums(n)}.reduce((a, b) => Math.max(a, b), 0) + 1`, within: 695, past: 696, budget: "deep", edge: true },
  { name: "reducedMin", expr: (n) => `${nums(n)}.reduce((a, b) => Math.min(a, b), 9) + 1`, within: 695, past: 696, budget: "deep", edge: true },
  // Every element has one key: what nests is the list, not the keys.
  { name: "oneKeyMap", expr: (n) => `new Map(${nums(n)}.map((x) => [text("a"), x] as const)).size + 1`, within: 462, past: 463, budget: "deep", edge: true },
  { name: "oneKeyRead", expr: (n) => `(new Map(${nums(n)}.map((x) => [text("a"), x] as const)).get("a") ?? 0) + 1`, within: 461, past: 462, budget: "deep", edge: true },
  { name: "threeKeyMap", expr: (n) => `new Map(${nums(n)}.map((x) => [String(x % 3), x] as const)).size + 1`, within: 462, past: 463, budget: "deep", edge: true },
  { name: "flagSet", expr: (n) => `new Set(${nums(n)}.map((x) => x < 5)).size + 1`, within: 462, past: 463, budget: "deep", edge: true },
  { name: "oneKeyObject", expr: (n) => `(Object.fromEntries(${nums(n)}.map((x) => [text("a"), x] as const))["a"] ?? 0) + 1`, within: 461, past: 462, budget: "deep", edge: true },
  { name: "oneKeyEntries", expr: (n) => `Object.entries(Object.fromEntries(${nums(n)}.map((x) => [text("a"), x] as const))).length + 1`, within: 461, past: 462, budget: "deep", edge: true },
  { name: "counted", expr: (n) => `${many(n)}.length + 1`, within: 1200, past: 12000, budget: "steps" },
  // A constant is evaluated where it is read: below what is put off on it, unless the operation looks at it.
  { name: "constantTrimmed", expr: (n) => `trims(${nums(n)}, DEEP_TEXT)`, within: 158, past: 159, budget: "deep", edge: true },
  { name: "constantAppended", expr: (n) => `appends(${nums(n)}, DEEP_TEXT)`, within: 150, past: 400, budget: "steps" },
  { name: "threeConstants", expr: (n) => `trims(${nums(n)}, DEEPER)`, within: 106, past: 107, budget: "deep", edge: true },
  { name: "constantOfCall", expr: (n) => `trims(${nums(n)}, deepText())`, within: 158, past: 159, budget: "deep", edge: true },
  { name: "constantSearched", expr: (n) => `trims(${nums(n)}, FOUND)`, within: 284, past: 285, budget: "deep", edge: true },
  { name: "constantNegated", expr: (n) => `negations(${nums(n)}, DEEP)`, within: 1428, past: 1429, budget: "deep", edge: true },
  { name: "constantLookedAt", expr: (n) => `magnitudes(${nums(n)}, DEEP)`, within: 797, past: 798, budget: "deep", edge: true },
  { name: "constantGoneThrough", expr: (n) => `magnitudes(${nums(n)}, BUILT.reduce((a, b) => b, 0))`, within: 792, past: 793, budget: "deep", edge: true },
  ...LOOPS.map(({ name }) => ({ name, expr: (n: number) => `${name}By(${nums(n)})`, within: EDGE[name]!, past: EDGE[name]! + 1, budget: "deep", edge: true }) as const),
]

/** `n` numbers below `n`, each once, in no order. */
const spread = (n: number): number[] => Array.from({ length: n }, (_, i) => (i * 377) % n)

function source(size: "within" | "past", more: readonly string[]): string {
  const block = (k: number): string => `const PART${k}: ReadonlyArray<number> = [${spread(1000).map((x) => 1000 * k + x).join(", ")}]`
  return `${[
    "// Generated by constant-kernel-budget.test.ts (source): forms whose cost grows with a list.",
    ...[0, 1, 2].map(block),
    "const NUMS: ReadonlyArray<number> = [...PART0, ...PART1, ...PART2]",
    `const WORDS4: ReadonlyArray<string> = [${spread(400).map((x) => `"k${x}"`).join(", ")}]`,
    size === "within" ? "const WORDS: ReadonlyArray<string> = WORDS4" : `const WORDS: ReadonlyArray<string> = [${Array(8).fill("...WORDS4").join(", ")}]`,
    `const PAIRS: ReadonlyArray<readonly [string, number]> = [${spread(size === "within" ? 400 : 600).map((x) => `["k${x}", ${x + 7}]`).join(", ")}]`,
    "export function sum(xs: ReadonlyArray<number>): number {",
    "  let t = 0",
    "  for (const x of xs) {",
    "    t = t + x",
    "  }",
    "  return t",
    "}",
    "export function pairs(xs: ReadonlyArray<number>): number {",
    "  let n = 0",
    "  for (const x of xs) {",
    "    for (const y of xs) {",
    "      n = n + 1",
    "    }",
    "  }",
    "  return n",
    "}",
    "export function doubled(xs: ReadonlyArray<number>): number {",
    "  let out: ReadonlyArray<number> = []",
    "  for (const x of xs) {",
    "    out = [...out, x * 2]",
    "  }",
    "  return out.length + 1",
    "}",
    "export function flips(xs: ReadonlyArray<number>): number {",
    "  let t = false",
    "  for (const x of xs) {",
    "    t = !t",
    "  }",
    "  return t ? 1 + 1 : 2 + 2",
    "}",
    "export function picks(xs: ReadonlyArray<number>): number {",
    "  let t = false",
    "  for (const x of xs) {",
    "    t = t ? false : true",
    "  }",
    "  return t ? 1 + 1 : 2 + 2",
    "}",
    "function larger(a: number, b: number): number {",
    "  return Math.max(a, b)",
    "}",
    "function text(s: string): string {",
    "  return s",
    "}",
    ...LOOPS.flatMap((l) => [
      `function ${l.name}By(xs: ReadonlyArray<number>): number {`,
      `  let t: ${l.type} = ${l.init}`,
      "  for (const x of xs) {",
      `    t = ${l.next}`,
      "  }",
      `  return ${l.done}`,
      "}",
    ]),
    ...READERS.flatMap((l) => [
      `function ${l.name}(xs: ReadonlyArray<number>, t0: ${l.type}): number {`,
      `  let t: ${l.type} = t0`,
      "  for (const x of xs) {",
      `    t = ${l.next}`,
      "  }",
      `  return ${l.done}`,
      "}",
    ]),
    ...READ,
    ...FORMS.map((f) => `export const ${f.name}: number = ${f.expr(f[size])}`),
    ...more,
  ].join("\n")}\n`
}

const listOf = (n: number, item: (i: number) => string = String): string => `[${Array.from({ length: n }, (_, i) => item(i)).join(", ")}]`
/** `[[…], [i, i], …].length + 1`, whose literals weigh `weight`: pairs of numbers, the first list taking what is left. */
const weighing = (weight: number): string => {
  const left = weight - CONTAINER_WEIGHT - 3
  const lists = Math.floor(left / (CONTAINER_WEIGHT + 2))
  return `${listOf(lists, (i) => listOf(i === 0 ? 2 + (left % (CONTAINER_WEIGHT + 2)) : 2, () => String(i)))}.length + 1`
}
/** `1 + 2 + … + n`: `n - 1` operations in one block. */
const chain = (n: number): string => Array.from({ length: n }, (_, i) => i + 1).join(" + ")
const INPUT = source("within", [
  // The largest literals, a long chain of operations, and a comparator that fails its check on a tie.
  `export const literal: number = ${listOf(1400)}.reduce((a, b) => a + b, 0)`,
  `export const literalPairs: number = ${weighing(COMPUTED_WEIGHT)}`,
  `export const chained: number = ${chain(200)}`,
  "export const ranked: ReadonlyArray<number> = [12, 3, 22, 1, 2].toSorted((a, b) => (a % 10) - (b % 10))",
  'export const byUnits: ReadonlyArray<string> = ["～", "😀", "b", "", "ab", "a"].toSorted()',
  "export const byDigits: ReadonlyArray<number> = [10, 9, -1, 100, 9007199254740991, 0].toSorted()",
])
const REFUSED: string = source("past", [
  `export const literalPairs: number = ${weighing(COMPUTED_WEIGHT + 1)}`,
  `export const chained: number = ${chain(210)}`,
  "export const unordered: ReadonlyArray<number> = [1, 2].toSorted((a, b) => a + b)",
  // Lean's own limits, for the control below.
  `export const mappedFar: number = ${many(4500)}.map((x) => x + 1).length + 1`,
  `export const flippedFar: number = flips(${many(5000)})`,
  `export const maxedFar: number = maxedBy(${nums(2000)})`,
  `export const trimmedFar: number = trimmedBy(${nums(1000)})`,
  `export const slicedFar: number = slicedBy(${nums(600)})`,
  // Two constants of half the depth Lean has.
  `export const constantFar: number = trims(${nums(300)}, DEEP_TEXT)`,
  `export const oneKeyFar: number = new Map(${nums(1500)}.map((x) => [text("a"), x] as const)).size + 1`,
])

/** The line of `unordered` in the second fixture. */
const LINE = REFUSED.split("\n").findIndex((l) => l.includes(" unordered:")) + 1

async function extracted(name: string): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === file(name))!
}

const text = (mod: TsirModule, guards: readonly string[] = []): string => [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
const refusals = (mod: TsirModule): Record<string, string> =>
  Object.fromEntries([...translate([mod]).declarations.values()].flatMap((o) => (o.status === "refused" ? [[o.id.replace(/^.*#/, ""), `${o.code}: ${o.detail}`]] : [])))

const MODEL = "TSL-E502: has an initialiser that leaves the verified model when the module loads: "
const OVER = {
  steps: "TSL-E502: has an initialiser that is too dear to check: Lean's kernel would take longer to compute it than the translator allows for one constant. This says nothing against its value; write the value, or compute it in a function",
  deep: `${MODEL}its evaluation nests more than ${DEPTH_BUDGET} steps deep, the most the translator leaves to Lean's kernel`,
}

describe("how far Lean's kernel goes (T-P6-227)", () => {
  it("the fixtures are the ones this file writes", () => {
    expect(readFileSync(join(REPO, file("input")), "utf8")).toBe(INPUT)
    expect(readFileSync(join(REPO, file("refused")), "utf8")).toBe(REFUSED)
    for (const f of FORMS) if (f.edge === true) expect(f.past, f.name).toBe(f.within + 1)
  })

  it("each form within the budget is Node's value in Lean", { timeout: 1800000 }, async () => {
    const mod = await extracted("input")
    expect(refusals(mod)).toEqual({})
    const exports = (await import(pathToFileURL(join(REPO, file("input"))).href)) as Record<string, unknown>
    // Facts of Node.
    expect(["looped", "nested", "numberSet", "mapRead", "sortedBy", "flipped", "chained"].map((n) => exports[n])).toEqual([1249250, 900, 901, 8, 1 + Math.max(...spread(1000).slice(0, 12)), 4, 20100])
    expect([exports["ranked"], exports["byUnits"], exports["byDigits"]]).toEqual([[1, 12, 22, 2, 3], ["", "a", "ab", "b", "😀", "～"], [-1, 0, 10, 100, 9, 9007199254740991]])
    const term = (v: unknown): string => (Array.isArray(v) ? `[${v.map(term).join(", ")}]` : scalarTerm(v))
    const guards = mod.constants.filter((c) => c.name in exports).map((c) => `#guard ${c.name} == ${term(exports[c.name])}`)
    expect(guards).toHaveLength(FORMS.length + 6)
    const outcome = await lean(text(mod, guards), { name: "ConstantKernelBudget", runTimeoutMs: 1500000 })
    expect(outcome.output.split("\n").filter((l) => l.includes("error")).join("\n").slice(0, 2000)).toBe("")
    expect(outcome.status).toBe(0)
  })

  it("each form past the budget is refused at the constant", async () => {
    const elaborates = (why: string): string => `TSL-E502: has an initialiser too deep for Lean to elaborate: ${why}`
    const literals = (why: string): string => `TSL-E502: has an initialiser with literals too large for Lean to compile: ${why}; give a part of them a constant of its own`
    expect(refusals(await extracted("refused"))).toEqual({
      ...Object.fromEntries(FORMS.map((f) => [f.name, OVER[f.budget]])),
      literalPairs: literals(`they weigh ${COMPUTED_WEIGHT + 1} (4 for a list or an object, 1 for any other value, more for a long text), over the limit of ${COMPUTED_WEIGHT}`),
      chained: elaborates("its `do` block nests 419 elaboration steps deep, over the budget of 400 (Lean's `maxRecDepth`); split it into functions or constants"),
      unordered: `${MODEL}\`toSorted(compare)\` at ${LINE}:49, whose comparator is no consistent order of the elements leaves the verified model: an operation the model does not support`,
      ...Object.fromEntries(["mappedFar", "oneKeyFar"].map((name) => [name, OVER.steps])),
      ...Object.fromEntries(["flippedFar", "maxedFar", "trimmedFar", "slicedFar", "constantFar"].map((name) => [name, OVER.deep])),
    })
  })

  it("control: Lean rejects what is far past the depth when it is emitted unchecked", { timeout: 900000 }, async () => {
    const mod = await extracted("refused")
    const deep = ["mappedFar", "flippedFar", "maxedFar", "trimmedFar", "slicedFar", "constantFar", "oneKeyFar"]
    const far = [...deep, "unordered"]
    reference.enabled = false
    try {
      const kept = mod.constants.filter((c) => !c.exported || far.includes(c.name))
      const outcome = await lean(text({ ...mod, constants: kept }), { name: "ConstantKernelBudgetUnchecked", runTimeoutMs: 800000 })
      expect(outcome.output.match(/\(kernel\) deep recursion detected/g)).toHaveLength(deep.length)
      expect(outcome.output.match(/: error: /g)).toHaveLength(far.length)
    } finally {
      reference.enabled = true
    }
  })
})

/* ------------------------------------------------------------------ *
 * What the run counts
 * ------------------------------------------------------------------ */

const [N, B, E] = [NODE_COST, BIND_COST, ELEMENT_COST]
const L = (...xs: readonly number[]): TsirExpr => arrayOf(...xs.map((x) => lit(x)))
/** The steps of evaluating a list of `n` literals. */
const list = (n: number): number => (n + 1) * N
const inc = lambda(["x"], add(local("x"), lit(1)))
const x = local("x")

interface Parts {
  readonly constants?: readonly TsirConst[]
  readonly functions?: readonly ReturnType<typeof fnOf>[]
}

/** The tests share nodes; a program holds each once. */
const tree = <T>(shared: T): T => JSON.parse(JSON.stringify(shared)) as T

/** The run of a constant `R` that reads the constant `value`: what `R` takes beside the value is one node, evaluated and written. */
function run(value: TsirExpr, parts: Parts = {}): { readonly work: number; readonly depth: number } | string {
  const [held, target] = [constOf("V", tree(value)), constOf("R", global("V", value.type))]
  const program = indexProgram([moduleOf(PATH, { types: records(), constants: [...tree(parts.constants ?? []), held, target], functions: [...tree(parts.functions ?? [])] })])
  const { verdict } = runConstant(target, program)
  if (verdict.k !== "completes") return `${verdict.k}: ${verdict.why}`
  const own = runConstant(held, program).verdict
  return { work: verdict.work - N - TERM_COST, depth: own.k === "completes" ? own.depth : NaN }
}
const work = (value: TsirExpr, parts?: Parts): number | string => {
  const r = run(value, parts)
  return typeof r === "string" ? r : r.work
}
const depth = (value: TsirExpr, parts?: Parts): number | string => {
  const r = run(value, parts)
  return typeof r === "string" ? r : r.depth
}
const inBody = (stmts: Parameters<typeof fnOf>[1], result: TsirType = NUM): readonly [TsirExpr, Parts] => [{ ...call("f"), type: result } as TsirExpr, { functions: [fnOf("f", stmts, {}, result)] }]

const MAP = { k: "map", key: STR, value: NUM } as TsirType
const PLAIN = { ...MAP, plain: true } as TsirType
const pairs = (...keys: readonly (string | number)[]): TsirExpr => arrayOf(...keys.map((k, i) => arrayOf(lit(k), lit(i))))
/** The steps of evaluating `n` pairs. */
const pairList = (n: number): number => (3 * n + 1) * N

describe("the steps a run counts", () => {
  it.each([
    ["an operation", add(lit(1), lit(2)), 3 * N + B],
    ["a length", field(L(1, 2, 3), "length"), N + list(3) + 3 * E],
    ["an index: the length, and the elements up to it", index(L(1, 2, 3), lit(1)), 2 * N + list(3) + 3 * E + 2 * E],
    ["an index past the end", index(L(1, 2, 3), lit(5), option(NUM)), 2 * N + list(3) + 3 * E],
    ["at", libCall("Array.at", L(1, 2, 3), lit(0)), 2 * N + B + list(3) + 6 * E],
    ["slice: the length, and the elements up to its end", libCall("Array.slice", L(1, 2, 3), lit(0), lit(2)), 3 * N + B + list(3) + 3 * E + 2 * E],
    ["slice that ends before it starts: the elements up to its start", libCall("Array.slice", L(1, 2, 3), lit(2), lit(1)), 3 * N + B + list(3) + 3 * E + 2 * E],
    ["[1, 2]", L(1, 2), list(2)],
    ["a cast, and the value it takes", at({ k: "assumeCast", arg: lit(1), to: NUM, assumption: "assume.1" }), 2 * N],
    ["[...a, x]: a copy of `a`", spreadItems({ spread: L(1, 2) }, lit(3)), 2 * N + list(2) + 2 * E],
    ["[x, ...a]: a copy of what is before", spreadItems(lit(3), { spread: L(1, 2) }), 2 * N + list(2) + E],
    ["[...a, x, y]: one segment", spreadItems({ spread: L(1, 2) }, lit(3), lit(4)), 3 * N + list(2) + 2 * E],
    ["concat", libCall("Array.concat", L(1, 2), L(3), L(4)), N + B + list(2) + 2 * list(1) + 2 * E + 3 * E],
    ["flat", libCall("Array.flat", arrayOf(L(1, 2), L(3))), 2 * N + B + list(2) + list(1) + 2 * E],
    ["includes: up to the hit", libCall("Array.includes:num", L(1, 2, 3), lit(2)), 2 * N + B + list(3) + 2 * NUMBER_KEY_COST],
    ["Math.max", libCall("Math.max", null, lit(1), lit(2)), 3 * N + B + 2 * ARGUMENT_COST],
    ["Math.min", libCall("Math.min", null, lit(1)), 2 * N + B + ARGUMENT_COST],
    ["String(n)", libCall("globalThis.String", null, lit(-12)), 2 * N + B + 3 * DIGIT_COST],
    ["a number in a template", at({ k: "strConcat", parts: [lit(123)] }, STR), 2 * N + B + 3 * DIGIT_COST],
    ["JSON.stringify", libCall("JSON.stringify", null, L(12, 3)), N + B + list(2) + 3 * B + 3 * DIGIT_COST],
    ["Number(text)", libCall("globalThis.Number", null, lit("12")), 2 * N + B + unfolding(2) + 2 * PARSE_COST],
    ["parseFloat", libCall("globalThis.parseFloat", null, lit("12")), 2 * N + B + unfolding(2) + 2 * PARSE_COST],
    ["parseInt", libCall("globalThis.parseInt", null, lit("12")), 2 * N + B + unfolding(2) + 2 * PARSE_COST],
    ["a text read as a number by `<`", at({ k: "rel", op: "lt", l: lit("12"), r: lit(3) }, BOOL), 3 * N + B + unfolding(2) + 2 * PARSE_COST],
    ["map", libCall("Array.map", L(1, 2), inc), 2 * N + B + list(2) + 2 * (5 * N + 2 * B)],
    ["a set of whole numbers: sorted once", libCall("Set.new:array", null, L(1, 2, 3)), N + B + list(3) + 5 * SORTED_NUMBER_COST],
    ["a set with a fraction: each compared with those before it, and nothing sorted", libCall("Set.new:array", null, L(1, 2, 0.5)), N + B + list(3) + 3 * NUMBER_KEY_COST],
    ["a set of numbers with a duplicate: sorted up to it, and then each up to its first", libCall("Set.new:array", null, L(1, 2, 1)), N + B + list(3) + 3 * SORTED_NUMBER_COST + 2 * NUMBER_KEY_COST],
    ["Set#has of a number: every element", libCall("Set.has", libCall("Set.new:array", null, L(1, 2)), lit(1)), 3 * N + 2 * B + list(2) + 2 * SORTED_NUMBER_COST + 2 * NUMBER_KEY_COST],
    ["a map of numbers", libCall("Map.new:entries", null, pairs(1, 2, 3)), N + B + pairList(3) + 5 * SORTED_NUMBER_COST],
    ["a map whose first key comes back: found, then every key once more", libCall("Map.new:entries", null, pairs(1, 2, 1)), N + B + pairList(3) + 3 * SORTED_NUMBER_COST + 2 * NUMBER_KEY_COST + 2 * NUMBER_KEY_COST],
    ["Map#get of a number", libCall("Map.get", libCall("Map.new:entries", null, pairs(1, 2)), lit(2)), 3 * N + 2 * B + pairList(2) + 2 * SORTED_NUMBER_COST + 2 * NUMBER_KEY_COST],
    ["a map of texts nobody reads", libCall("Map.new:entries", null, pairs("a", "b")), N + B + pairList(2)],
    ["sort() of one", libCall("Array.sort:default", L(1)), N + B + list(1) + E],
    ["sort() of numbers in order", libCall("Array.sort:default", L(1, 23)), N + B + list(2) + 2 * E + SORT_NUMBER_COST + 3 * DIGIT_COST],
    ["sort() of numbers out of order: compared both ways", libCall("Array.sort:default", L(23, 1)), N + B + list(2) + 2 * E + 2 * (SORT_NUMBER_COST + 3 * DIGIT_COST)],
    ["sort() of three: the shorter half first", libCall("Array.sort:default", L(2, 3, 1)), N + B + list(3) + 3 * E + 5 * (SORT_NUMBER_COST + 2 * DIGIT_COST)],
    ["sort() of equal numbers: compared once", libCall("Array.sort:default", L(1, 1)), N + B + list(2) + 2 * E + SORT_NUMBER_COST + 2 * DIGIT_COST],
    ["sort() of texts", libCall("Array.sort:default", arrayOf(lit("ab"), lit("aa"))), N + B + list(2) + 2 * E + 2 * unfolding(2) + SORT_TEXT_COST + SORT_UNIT_COST],
    ["sort(compare): every ordered pair", libCall("Array.sort:cmp", L(1, 2), lambda(["a", "b"], num("sub", local("a"), local("b")))), 2 * N + B + list(2) + 4 * (SORT_PAIR_COST + 2 + 4 * N + 2 * B)],
  ] as const)("%s", (_name, value, expected) => {
    expect(work(value)).toBe(expected)
  })

  it("the size of a map of texts: its keys, sorted once, and compared with those before only where one comes back", () => {
    const size = (...keys: readonly string[]): TsirExpr => field({ ...libCall("Map.new:entries", null, pairs(...keys)), type: MAP } as TsirExpr, "size")
    const built = (n: number): number => 2 * N + B + pairList(n)
    expect(work(size("ab", "ac", "b"))).toBe(built(3) + 3 * E + 2 * unfolding(2) + unfolding(1) + 5 * SORTED_KEY_COST + 2 * SORTED_UNIT_COST)
    // The sort ends where the two stand side by side.
    expect(work(size("ab", "c", "ab"))).toBe(built(3) + 2 * E + 2 * unfolding(2) + unfolding(1) + 3 * SORTED_KEY_COST + 4 * SORTED_UNIT_COST + 4 * TEXT_KEY_COST + 2 * KEY_COST)
  })
  it("[...m] and [...s]: the keys of the collection, which is built whole", () => {
    const [map, set] = [libCall("Map.new:entries", null, pairs("ab", "ac", "b")), libCall("Set.new:array", null, arrayOf(lit("ab"), lit("ac"), lit("b")))]
    const keys = 2 * unfolding(2) + unfolding(1) + 5 * SORTED_KEY_COST + 2 * SORTED_UNIT_COST
    expect(work(spreadItems({ spread: map }))).toBe(2 * N + B + pairList(3) + keys)
    expect(work(spreadItems({ spread: set }))).toBe(2 * N + B + list(3) + keys)
  })
  it("an object: a key told from an index, two where it is one, and more where it is out of place", () => {
    const made = (...keys: readonly string[]): TsirExpr => ({ ...libCall("Object.fromEntries:record", null, pairs(...keys)), type: PLAIN }) as TsirExpr
    const built = (n: number): number => N + B + pairList(n)
    expect(work(made("a", "b"))).toBe(built(2) + 2 * ENTRY_COST)
    expect(work(made("1", "a"))).toBe(built(2) + 4 * ENTRY_COST)
    expect(work(made("2", "1", "0"))).toBe(built(3) + (3 + 2 * (3 + 3)) * ENTRY_COST)
    expect(work(made("0", "1", "2"))).toBe(built(3) + (3 + 2 * 3) * ENTRY_COST)
    // The keys and the values are made from the entries: each pair is gone through once more (T-P6-786).
    for (const form of ["Object.keys:record", "Object.values:record"] as const) expect(work(libCall(form, null, made("a", "b"))), form).toBe((work(libCall("Object.entries:record", null, made("a", "b"))) as number) + 2 * ELEMENT_COST)
    expect(work(index(made("a"), lit("b"), option(NUM)))).toBe(2 * N + B + built(1) + ENTRY_COST + TEXT_KEY_COST + 2 * unfolding(1))
  })
  it("a loop, a call and a statement", () => {
    expect(work(...inBody([forOf("x", L(1, 2), []), ret(lit(0))]))).toBe(2 * N + N + list(2) + B + 2 * N + 2 * N + B)
    expect(work(...inBody([letOf("a", lit(1)), ret(local("a"))]))).toBe(2 * N + 4 * N + B)
  })
  it("the length of one list is counted once, that of two lists twice", () => {
    const twice = (a: string, b: string): readonly [TsirExpr, Parts] =>
      inBody([letOf("p", L(1, 2, 3)), letOf("q", L(4, 5, 6)), ret(arrayOf(field(local(a, arrayT()), "length"), field(local(b, arrayT()), "length")))], arrayT())
    expect((work(...twice("p", "q")) as number) - (work(...twice("p", "p")) as number)).toBe(3 * E)
  })
  it("a constant another one reads is counted again, once, without the elaboration of its term", () => {
    const K = constOf("K", add(lit(1), lit(2)))
    expect(work(global("K"), { constants: [K] })).toBe(N + 3 * N + B)
    expect(work(arrayOf(global("K"), global("K")), { constants: [K] })).toBe(3 * N + 3 * N + B)
  })
  it("the term: each node, and the square of its operations", () => {
    const total = (value: TsirExpr): number => {
      const { verdict } = runConstant(constOf("C", value), indexProgram([moduleOf(PATH, { constants: [constOf("C", value)] })]))
      return verdict.k === "completes" ? verdict.work : NaN
    }
    expect(total(lit(1))).toBe(N + TERM_COST)
    const sum = add(add(lit(1), lit(2)), lit(3))
    expect(total(sum) - (work(sum) as number)).toBe(5 * TERM_COST + 4 * TERM_BIND_COST)
    const fold = libCall("Array.map", L(1), inc)
    expect(total(fold) - (work(fold) as number)).toBe(7 * TERM_COST + 4 * TERM_BIND_COST)
  })
  it("the budget itself completes, one step more is too dear", () => {
    const before = reference.workBudget
    try {
      const value = add(lit(1), lit(2))
      const all = 3 * N + B + 3 * TERM_COST + TERM_BIND_COST
      const verdict = (): string => runConstant(constOf("C", value), indexProgram([moduleOf(PATH, { constants: [constOf("C", value)] })])).verdict.k
      reference.workBudget = all
      expect(verdict()).toBe("completes")
      reference.workBudget = all - 1
      expect(verdict()).toBe("dear")
    } finally {
      reference.workBudget = before
    }
  })
})

describe("the depth a run counts", () => {
  it("nests an element of a built list behind the others, and a call and a block in what holds them", () => {
    const called = FRAME_DEPTH
    expect(depth(add(lit(1), lit(2)))).toBe(0)
    expect(depth(libCall("Array.map", L(1, 2, 3), inc))).toBe(3 * BUILD_DEPTH + called)
    expect(depth(libCall("Array.filter", L(1, 2, 3), lambda(["x"], num("lt", x, lit(9)), BOOL)))).toBe(3 * BUILD_DEPTH + called + 3)
    expect(depth(libCall("Array.reduce", L(1, 2, 3), lambda(["a", "x"], add(local("a"), x)), lit(0)))).toBe(called)
    expect(depth(libCall("Array.some", L(1, 2, 3), lambda(["x"], num("lt", x, lit(0)), BOOL)))).toBe(called + 3)
    expect(depth(libCall("Array.sort:default", L(...Array.from({ length: 20 }, (_, i) => 20 - i))))).toBe(20 * BUILD_DEPTH)
    expect(depth(libCall("JSON.stringify", null, arrayOf(L(...Array.from({ length: 20 }, (_, i) => i)), lit(1))))).toBe(20 * BUILD_DEPTH + BUILD_DEPTH)
    expect(depth(...inBody([forOf("x", L(1, 2, 3), [ret(lit(1))]), ret(lit(0))]))).toBe(called + BLOCK_DEPTH)
  })

  /** `let t = first; for (const x of [0, …, n - 1]) t = next; return done`, the depth beside that of one iteration less. */
  const perStep = (first: TsirExpr, next: (t: TsirExpr) => TsirExpr, done: (t: TsirExpr) => TsirExpr = (t) => t): number => {
    const t = local("t", first.type)
    const after = (n: number): number => {
      const [value, parts] = inBody([letOf("t", first), forOf("x", L(...Array.from({ length: n }, (_, i) => i)), [stmt({ k: "assign", target: { k: "local", local: "l:t" }, value: next(t) })]), ret(done(t))], done(t).type)
      return depth(value, parts) as number
    }
    return after(40) - after(39)
  }
  const yes = lit(true)
  const minus = lambda(["a", "b"], [ret(num("sub", local("a"), local("b")))])
  const list0 = L(0)
  const always = lambda(["y"], yes, BOOL)
  const numberOf = (e: TsirExpr): TsirExpr => libCall("globalThis.Number", null, e)
  const textOf = (e: TsirExpr): TsirExpr => ({ ...libCall("globalThis.String", null, e), type: STR }) as TsirExpr
  const absent = { ...undef(), type: option(NUM) } as TsirExpr
  const setOf = (e: TsirExpr): TsirExpr => ({ ...libCall("Set.new:array", null, arrayOf(e)), type: { k: "set", elem: e.type } }) as unknown as TsirExpr
  it.each([
    ["`!t`", perStep(yes, not), 2],
    // A number: an operation that checks what it is given and its answer puts off nothing.
    ...(["add", "sub", "mul", "div", "floorDiv"] as const).map((op) => [`\`${op}\``, perStep(lit(1), (t) => num(op, t, lit(1))), 0] as const),
    ["`Math.pow(t, 1)`", perStep(lit(1), (t) => libCall("Math.pow", null, t, lit(1))), 0],
    ["`t % 7`", perStep(lit(1), (t) => num("mod", t, lit(7))), 2],
    ["`-t`", perStep(lit(1), (t) => num("neg", t)), 2],
    ...(["lt", "le", "gt", "ge", "eq"] as const).map((op) => [`\`${op}\``, perStep(yes, (t) => num(op, numberOf(t), lit(1))), BRANCH_DEPTH + 3] as const),
    ["`Number(t) !== 1`", perStep(yes, (t) => num("ne", numberOf(t), lit(1))), BRANCH_DEPTH + 5],
    ...(["Math.abs", "Math.sign"] as const).map((form) => [`\`${form}(t)\``, perStep(lit(1), (t) => libCall(form, null, t)), KIND_DEPTH] as const),
    ...(["Math.floor", "Math.ceil", "Math.trunc", "Math.round", "globalThis.Number"] as const).map((form) => [`\`${form}(t)\``, perStep(lit(1), (t) => libCall(form, null, t)), KEEP_DEPTH] as const),
    ...(["Number.isInteger", "Number.isFinite", "Number.isNaN", "globalThis.isNaN", "globalThis.isFinite", "globalThis.Boolean"] as const).map((form) => [`\`${form}(Number(t))\``, perStep(yes, (t) => ({ ...libCall(form, null, numberOf(t)), type: BOOL }) as TsirExpr), BRANCH_DEPTH + KIND_DEPTH] as const),
    ["`Math.max(t)`", perStep(lit(0), (t) => libCall("Math.max", null, t)), 0],
    ["`Math.max(t, x)`", perStep(lit(0), (t) => libCall("Math.max", null, t, x)), ARGUMENT_DEPTH],
    ["`Math.min(1, t, x)`", perStep(lit(0), (t) => libCall("Math.min", null, lit(1), t, x)), 2 * ARGUMENT_DEPTH],
    ["`Number(String(t))`", perStep(lit(1), (t) => numberOf({ ...libCall("globalThis.String", null, t), type: STR } as TsirExpr)), 0],
    ["`parseInt(`${t}`)`", perStep(lit(1), (t) => libCall("globalThis.parseInt", null, at({ k: "strConcat", parts: [t] }, STR))), 0],
    ["`parseFloat(String(t))`", perStep(lit(1), (t) => libCall("globalThis.parseFloat", null, { ...libCall("globalThis.String", null, t), type: STR } as TsirExpr)), 0],
    ["`[t].at(0)`", perStep(lit(0), (t) => libCall("Array.at", arrayOf(t), lit(0))), INDEX_DEPTH],
    ["`[t][0]`", perStep(lit(0), (t) => index(arrayOf(t), lit(0))), INDEX_DEPTH],
    ["`[1].indexOf(-t)`", perStep(lit(0), (t) => libCall("Array.indexOf:num", L(1), num("neg", t))), 0],
    ["`String(-t) === \"1\" ? 1 : 2`", perStep(lit(1), (t) => cond(eqOf(textOf(num("neg", t)), lit("1")), lit(1), lit(2))), 0],
    // A text.
    ["`t + \"a\"`", perStep(lit(""), (t) => at({ k: "strConcat", parts: [t, lit("a")] }, STR)), DEFER_DEPTH],
    // Each level of a concatenation is put off on the one below: 15 of 16 parts, and 16 and one of 33, which are two halves.
    ["a template of 16 parts", perStep(lit(""), (t) => at({ k: "strConcat", parts: [t, ...Array.from({ length: 15 }, () => lit("a"))] }, STR)), 15 * DEFER_DEPTH],
    ["a template of 33 parts", perStep(lit(""), (t) => at({ k: "strConcat", parts: [t, ...Array.from({ length: 32 }, () => lit("a"))] }, STR)), 17 * DEFER_DEPTH],
    ["`String(t)`", perStep(lit("a"), (t) => ({ ...libCall("globalThis.String", null, t), type: STR }) as TsirExpr), KEEP_DEPTH],
    ...(["trim", "trimStart", "trimEnd"] as const).map((member) => [`\`t.${member}()\``, perStep(lit("a"), (t) => ({ ...libCall(`String.${member}`, t), type: STR }) as TsirExpr), READ_DEPTH] as const),
    ["`t === \"a\" ? \"b\" : \"a\"`", perStep(lit("a"), (t) => cond(eqOf(t, lit("a")), lit("b"), lit("a"))), READ_DEPTH + BRANCH_DEPTH],
    ["`t < \"b\" ? \"c\" : \"a\"`", perStep(lit("a"), (t) => cond(at({ k: "rel", op: "lt", l: t, r: lit("b") }, BOOL), lit("c"), lit("a"))), READ_DEPTH + BRANCH_DEPTH],
    ["`t || \"b\"`", perStep(lit(""), (t) => logic("or", t, lit("b"))), READ_DEPTH + BRANCH_DEPTH],
    ["`t.length === 1 ? \"b\" : \"a\"`, whose test is an operation", perStep(lit("a"), (t) => cond(num("eq", field(t, "length"), lit(1)), lit("b"), lit("a"))), READ_DEPTH + 3 + BRANCH_DEPTH],
    ["`t[0]`", perStep(lit("a"), (t) => index(t, lit(0), STR)), READ_DEPTH],
    ["`t.at(0)`", perStep(lit("a"), (t) => ({ ...libCall("String.at", t, lit(0)), type: STR }) as TsirExpr), READ_DEPTH],
    ["`t.split(\",\")[0]`", perStep(lit("a"), (t) => index({ ...libCall("String.split", t, lit(",")), type: arrayT(STR) } as TsirExpr, lit(0), STR)), READ_DEPTH + INDEX_DEPTH],
    ["`JSON.stringify([t])`", perStep(lit("a"), (t) => index({ ...libCall("JSON.stringify", null, arrayOf(t)), type: STR } as TsirExpr, lit(2), STR)), 2 * READ_DEPTH],
    ["`typeof` of what `typeof` answered", perStep(lit("a"), (t) => at({ k: "typeTest", op: "typeof", arg: t, value: null }, STR)), READ_DEPTH],
    ["`Number.isInteger(Number(t.trim())) ? \"1\" : \"2\"`", perStep(lit("1"), (t) => cond({ ...libCall("Number.isInteger", null, numberOf({ ...libCall("String.trim", t), type: STR } as TsirExpr)), type: BOOL } as TsirExpr, lit("1"), lit("2"))), 0],
    ["`String(t) === \"true\"`, the text of a boolean", perStep(yes, (t) => eqOf(textOf(t), lit("true"))), 2 * READ_DEPTH],
    ["`${t}` === \"true\"", perStep(yes, (t) => eqOf(at({ k: "strConcat", parts: [t] }, STR), lit("true"))), DEFER_DEPTH + 2 * READ_DEPTH],
    ["`{ _tag: t._tag === \"A\" ? \"A\" : \"B\" }`", perStep(objectOf({ _tag: lit("A") }), (t) => objectOf({ _tag: cond(typeTest("tagEq", t, "A"), lit("A"), lit("B")) })), READ_DEPTH + BRANCH_DEPTH + 1],
    // A list, a set, an object.
    ["`[...t, x]`", perStep(list0, (t) => spreadItems({ spread: t }, x)), DEFER_DEPTH],
    ["`t.concat([x])`", perStep(list0, (t) => ({ ...libCall("Array.concat", t, arrayOf(x)), type: arrayT() }) as TsirExpr), DEFER_DEPTH],
    ["`t.slice(0, 1)`", perStep(list0, (t) => ({ ...libCall("Array.slice", t, lit(0), lit(1)), type: arrayT() }) as TsirExpr), SLICE_DEPTH],
    ...(["sort", "toSorted"] as const).flatMap((member) => [
      [`\`t.${member}()\``, perStep(L(2, 1), (t) => ({ ...libCall(`Array.${member}:default`, t), type: arrayT() }) as TsirExpr), READ_DEPTH] as const,
      [`\`t.${member}(compare)\``, perStep(L(2, 1), (t) => ({ ...libCall(`Array.${member}:cmp`, t, minus), type: arrayT() }) as TsirExpr), DEFER_DEPTH] as const,
    ]),
    ["`new Set(t)`", perStep(setOf(lit("a")), (t) => ({ ...libCall("Set.new:copy", null, t), type: t.type }) as TsirExpr, (t) => field(t, "size")), KEEP_DEPTH],
    ["`new Map(t)`", perStep({ ...libCall("Map.new:entries", null, pairs("a")), type: MAP } as TsirExpr, (t) => ({ ...libCall("Map.new:copy", null, t), type: MAP }) as TsirExpr, (t) => field(t, "size")), KEEP_DEPTH],
    ...(["map", "map:idx"] as const).map((form) => [`\`t.${form}((y) => y)\``, perStep(list0, (t) => ({ ...libCall(`Array.${form}`, t, lambda(["y"], local("y"))), type: arrayT() }) as TsirExpr), DEFER_DEPTH] as const),
    ...(["filter", "filter:idx"] as const).map((form) => [`\`t.${form}(() => true)\``, perStep(list0, (t) => ({ ...libCall(`Array.${form}`, t, always), type: arrayT() }) as TsirExpr), DEFER_DEPTH] as const),
    ...(["find", "find:idx"] as const).map((form) => [`\`[t].${form}(() => true)\``, perStep(lit(0), (t) => libCall(`Array.${form}`, arrayOf(t), always)), DEFER_DEPTH] as const),
    ...(["reduce", "reduce:idx"] as const).map((form) => [`\`[t].${form}((a, y) => y, 0)\``, perStep(lit(0), (t) => libCall(`Array.${form}`, arrayOf(t), lambda(["a", "y"], local("y")), lit(0))), DEFER_DEPTH] as const),
    ["`[t].flat()`", perStep(list0, (t) => ({ ...libCall("Array.flat", { ...arrayOf(t), type: arrayT(arrayT()) } as TsirExpr), type: arrayT() }) as TsirExpr), DEFER_DEPTH],
    ["`Object.entries(Object.fromEntries(t))`", perStep(pairs("a"), (t) => ({ ...libCall("Object.entries:record", null, { ...libCall("Object.fromEntries:record", null, t), type: PLAIN } as TsirExpr), type: t.type }) as TsirExpr), SEED_DEPTH + INDEX_DEPTH + DEFER_DEPTH],
    ["`Object.keys({ [t[0]]: 1 })` (T-P6-786)", perStep(arrayOf(lit("a")), (t) => ({ ...libCall("Object.keys:record", null, { ...libCall("Object.fromEntries:record", null, arrayOf(arrayOf(index(t, lit(0), STR), lit(1)))), type: PLAIN } as TsirExpr), type: t.type }) as TsirExpr), SEED_DEPTH + 2 * INDEX_DEPTH + 2 * DEFER_DEPTH],
    ["`Object.values({ a: t[0] })` (T-P6-786)", perStep(list0, (t) => ({ ...libCall("Object.values:record", null, { ...libCall("Object.fromEntries:record", null, arrayOf(arrayOf(lit("a"), index(t, lit(0))))), type: PLAIN } as TsirExpr), type: t.type }) as TsirExpr), SEED_DEPTH + 2 * INDEX_DEPTH + 2 * DEFER_DEPTH],
    ["`Object.hasOwn({ a: 1 }, t ? \"a\" : \"b\")` (T-P6-786)", perStep(yes, (t) => ({ ...libCall("Object.hasOwn:record", null, { ...libCall("Object.fromEntries:record", null, pairs("a")), type: PLAIN } as TsirExpr, cond(t, lit("a"), lit("b"))), type: BOOL }) as TsirExpr), READ_DEPTH + BRANCH_DEPTH],
    ["`[t.length]`", perStep(list0, (t) => arrayOf(field(t, "length"))), LENGTH_DEPTH],
    ["`t.length > 0 ? t : [x]`, whose test is an operation", perStep(list0, (t) => cond(num("gt", field(t, "length"), lit(0)), t, arrayOf(x))), LENGTH_DEPTH + 3 + BRANCH_DEPTH],
    ["`[t].includes(1)`", perStep(yes, (t) => ({ ...libCall("Array.includes:num", arrayOf(numberOf(t)), lit(1)), type: BOOL }) as TsirExpr), 0],
    ...(["some", "some:idx", "every", "every:idx"] as const).map((form) => [`\`[!t].${form}((y) => y)\``, perStep(yes, (t) => ({ ...libCall(`Array.${form}`, arrayOf(not(t)), lambda(["x"], local("x", BOOL), BOOL)), type: BOOL }) as TsirExpr), 0] as const),
    ["`new Set([t]).has(true)`", perStep(yes, (t) => ({ ...libCall("Set.has", setOf(t), yes), type: BOOL }) as TsirExpr), SEED_DEPTH + DEFER_DEPTH + TEST_DEPTH],
    ["`new Set([t]).has(\"a\") ? \"a\" : \"b\"`", perStep(lit("a"), (t) => cond({ ...libCall("Set.has", setOf(t), lit("a")), type: BOOL } as TsirExpr, lit("a"), lit("b"))), SEED_DEPTH + DEFER_DEPTH + READ_DEPTH + BRANCH_DEPTH],
    ["`new Set([Number(t)]).has(1)`", perStep(yes, (t) => ({ ...libCall("Set.has", setOf(numberOf(t)), lit(1)), type: BOOL }) as TsirExpr), 0],
    ["`new Set([t]).size`", perStep(lit(0), (t) => field(setOf(t), "size")), DEFER_DEPTH + FIELD_DEPTH + LENGTH_DEPTH],
    ["`new Map([[\"a\", t]]).get(\"a\")`", perStep(lit(0), (t) => libCall("Map.get", { ...libCall("Map.new:entries", null, arrayOf(arrayOf(lit("a"), t))), type: MAP } as TsirExpr, lit("a"))), SEED_DEPTH + 2 * DEFER_DEPTH + READ_DEPTH],
    ["`new Map([[1, t]]).get(1)`", perStep(lit(0), (t) => libCall("Map.get", libCall("Map.new:entries", null, arrayOf(arrayOf(lit(1), t))), lit(1))), 2 * DEFER_DEPTH],
    ["`{ a: t }[\"a\"]`, a plain object", perStep(lit(0), (t) => index({ ...libCall("Object.fromEntries:record", null, arrayOf(arrayOf(lit("a"), t))), type: PLAIN } as TsirExpr, lit("a"))), SEED_DEPTH + INDEX_DEPTH + DEFER_DEPTH],
    ["`{ b: !t.b }`", perStep(objectOf({ b: yes }), (t) => objectOf({ b: not(field(t, "b", BOOL)) })), FIELD_DEPTH + 3],
    ["`{ ...t, b: true }`", perStep(objectOf({ a: yes, b: yes }), (t) => at({ k: "spreadUpdate", base: t, fields: [{ name: "b", value: yes }] }, t.type), (t) => field(t, "a", BOOL)), 1],
    ["`{ ...t, ...{} }`", perStep(objectOf({ a: yes }), (t) => at({ k: "spreadMerge", sources: [{ k: "spread", value: t }, { k: "props", fields: [] }] }, t.type), (t) => field(t, "a", BOOL)), DEFER_DEPTH],
    // A choice. The kernel tests to go on where a branch is an operation, taken or not; a call may be of a pure function.
    ["`t ? false : true`", perStep(yes, (t) => cond(t, lit(false), yes)), BRANCH_DEPTH],
    ["`flag ? t : false`", perStep(yes, (t) => cond(yes, t, lit(false))), BRANCH_DEPTH],
    ["`t && true`", perStep(yes, (t) => logic("and", t, yes)), BRANCH_DEPTH],
    ["`t || true`, which stops at `t`", perStep(yes, (t) => logic("or", t, yes)), BRANCH_DEPTH],
    ["`t === false`", perStep(yes, (t) => eqOf(t, lit(false))), TEST_DEPTH],
    ["`(t ?? 1) === undefined ? 1 : undefined`", perStep(lit(1, option(NUM)), (t) => cond(typeTest("isUndef", t), t, t)), TEST_DEPTH + BRANCH_DEPTH],
    ["`true ? t : () => x + 1`, a function that is not called", perStep(yes, (t) => cond(yes, t, lambda([], add(x, lit(1))))), BRANCH_DEPTH],
    ["`x < 99 ? t : 0`", perStep(lit(0), (t) => cond(num("lt", x, lit(99)), t, lit(0))), BRANCH_DEPTH],
    ["`t && x < 99`", perStep(yes, (t) => logic("and", t, num("lt", x, lit(99)))), 0],
    ["`t ? t : t`, an option", perStep(absent, (t) => cond(t, t, t)), TEST_DEPTH + BRANCH_DEPTH],
    ["`x < 99 && t`", perStep(yes, (t) => logic("and", num("lt", x, lit(99)), t)), BRANCH_DEPTH],
    ["`(true ? t : 0) + x`", perStep(lit(0), (t) => add(cond(yes, t, lit(0)), x)), 0],
    ["`true ? t : x + 1`", perStep(lit(0), (t) => cond(yes, t, add(x, lit(1)))), 0],
    ["`false ? x + 1 : t`", perStep(lit(0), (t) => cond(lit(false), add(x, lit(1)), t)), 0],
    ["`t || x < 9`, which stops at `t`", perStep(yes, (t) => logic("or", t, num("lt", x, lit(9)))), 0],
    ["`t`", perStep(yes, (t) => t), 0],
  ] as const)("%s adds the depth of one operation put off", (_name, got, expected) => {
    expect(got).toBe(expected)
  })
  it("a `reduce` puts off on what it answered; the other forms on what they are given", () => {
    const over = (form: string, n: number, fn: TsirExpr, ...rest: readonly TsirExpr[]): number => depth(libCall(form, L(...Array.from({ length: n }, (_, i) => i)), fn, ...rest)) as number
    const flip = lambda(["a", "x"], not(local("a", BOOL)), BOOL)
    expect(over("Array.reduce", 40, flip, yes) - over("Array.reduce", 39, flip, yes)).toBe(2)
    const pick = lambda(["a", "x"], cond(yes, local("a"), lit(0)))
    expect(over("Array.reduce", 40, pick, lit(0)) - over("Array.reduce", 39, pick, lit(0))).toBe(BRANCH_DEPTH)
    const kept = lambda(["x"], not(yes), BOOL)
    expect(over("Array.some", 40, kept)).toBe(over("Array.some", 39, kept))
  })
  it("the deepest element counts for its list, and the list for its elements", () => {
    const nots = (n: number): TsirExpr => Array.from({ length: n }).reduce<TsirExpr>((e) => not(e), yes)
    const first = libCall("Array.map", L(0, 1), lambda(["x"], [ret(cond(num("lt", x, lit(1)), nots(30), yes))], BOOL))
    const grown = (from: TsirExpr): TsirExpr => Array.from({ length: 20 }).reduce<TsirExpr>((e) => spreadItems({ spread: e }, yes), from)
    expect(depth(grown(first))).toBe(60 + BRANCH_DEPTH + DEFER_DEPTH + 20 * DEFER_DEPTH)
    expect(depth(...inBody([forOf("x", grown(arrayOf(yes)), [ret(not(x))]), ret(yes)], BOOL))).toBe(FRAME_DEPTH + BLOCK_DEPTH + 20 * DEFER_DEPTH + 2)
  })
  it("a length, a search and the index of a callback nest no deeper over a longer list", () => {
    const zeros = (n: number): TsirExpr => L(...Array.from({ length: n }, () => 0))
    for (const over of [
      (n: number) => field(zeros(n), "length"),
      (n: number) => libCall("Array.at", zeros(n), lit(0)),
      (n: number) => libCall("Array.indexOf:num", zeros(n), lit(1)),
      (n: number) => libCall("Array.reduce:idx", zeros(n), lambda(["a", "x", "i"], local("i")), lit(0)),
    ]) expect(depth(over(90))).toBe(depth(over(80)))
  })
  it("nothing is put off on the number a text is, on the position of no element, or on the `Math.max()` of nothing", () => {
    for (const settled of [libCall("Array.indexOf:num", L(1), lit(2)), libCall("Math.max", null), libCall("globalThis.parseInt", null, lit("1")), libCall("globalThis.parseFloat", null, lit("1")), numberOf(lit("1"))]) {
      expect(depth(libCall("Math.abs", null, settled))).toBe(KIND_DEPTH)
    }
  })
  it("a map or a set of texts or booleans nests with each element of its list, a key that is there already included", () => {
    const more = (key: (i: number) => string | number | boolean): readonly number[] => {
      const keys = (n: number): TsirExpr[] => Array.from({ length: n }, (_, i) => lit(key(i)))
      const by = (over: (n: number) => TsirExpr): number => (depth(over(60)) as number) - (depth(over(50)) as number)
      const entries = (n: number): TsirExpr => arrayOf(...keys(n).map((k) => arrayOf(k, lit(1))))
      return [by((n) => libCall("Set.new:array", null, arrayOf(...keys(n)))), by((n) => libCall("Map.new:entries", null, entries(n)))]
    }
    expect(more(() => "a")).toEqual([10 * SEED_DEPTH, 10 * SEED_DEPTH])
    expect(more((i) => i % 2 === 0)).toEqual([10 * SEED_DEPTH, 10 * SEED_DEPTH])
    expect(more((i) => i % 2)).toEqual([0, 0])
  })
  it("what is put off on the value thrown is put off on the name that catches it", () => {
    const thrower = stmt({ k: "throw", value: not(not(not(yes))) })
    const caught = stmt({ k: "try", body: [thrower], catchBinding: "l:e", handler: [ret(not(local("e", BOOL)))], finalizer: null })
    expect(depth(...inBody([caught, ret(yes)], BOOL))).toBe(FRAME_DEPTH + BLOCK_DEPTH + 8)
  })
  it("a comparator gets what is put off on the elements", () => {
    const deep = cond(Array.from({ length: 30 }).reduce<TsirExpr>((e) => not(e), yes), lit(1), lit(2))
    expect(depth(libCall("Array.toSorted:cmp", arrayOf(deep, lit(0)), minus))).toBe(FRAME_DEPTH + 60 + BRANCH_DEPTH)
  })
  it("a call in a branch leaves the choice put off, as the emission of a pure function does", () => {
    const f = fnOf("g", [ret(local("a", BOOL))], { a: BOOL }, BOOL)
    const chain = (n: number): TsirExpr => Array.from({ length: n }).reduce<TsirExpr>((e) => cond(e, { ...call("g", yes), type: BOOL } as TsirExpr, yes), yes)
    const of = (n: number): number => depth(chain(n), { functions: [f] }) as number
    expect(of(40) - of(39)).toBe(BRANCH_DEPTH)
  })
  it("a field written keeps what is put off on the others", () => {
    const written = (n: number): number => {
      const o = objectOf({ a: yes, b: yes })
      const t = local("t", o.type)
      const target = { k: "field", base: { k: "local", local: "l:t" }, name: "b" }
      return depth(...inBody([letOf("t", o), ...Array.from({ length: n }, () => stmt({ k: "assign", target, value: yes })), ret(field(t, "a", BOOL))], BOOL)) as number
    }
    expect(written(40) - written(39)).toBe(1)
    // What is put off on the value it is given stays as well.
    const o = objectOf({ b: yes })
    const target = { k: "field", base: { k: "local", local: "l:t" }, name: "b" }
    const given = inBody([letOf("t", o), stmt({ k: "assign", target, value: not(not(not(yes))) }), ret(field(local("t", o.type), "b", BOOL))], BOOL)
    expect(depth(...given)).toBe(FRAME_DEPTH + 6 + 1 + FIELD_DEPTH)
  })
  it("what is put off on a value stays put off on its name and on the parameter it is passed to", () => {
    const [t, flipped] = [local("t", BOOL), not(not(not(yes)))]
    expect(depth(...inBody([letOf("t", flipped), ret(not(t))], BOOL))).toBe(FRAME_DEPTH + 8)
    const f = fnOf("f", [ret(not(t))], { t: BOOL }, BOOL)
    expect(depth({ ...call("f", flipped), type: BOOL } as TsirExpr, { functions: [f] })).toBe(FRAME_DEPTH + 8)
  })
  it("what is put off on a constant is put off on its reader", () => {
    const K = constOf("K", not(not(not(yes))))
    expect(depth(not(global("K", BOOL)), { constants: [K] })).toBe(8)
  })

  // What is put off on each constant is small, and its run is deep.
  const minuses = (n: number, e: TsirExpr): TsirExpr => Array.from({ length: n }).reduce<TsirExpr>((t) => num("neg", t), e)
  const deepNumber = libCall("Array.indexOf:num", L(-7, 1), minuses(30, lit(1)))
  const deepList = libCall("Array.map", L(...Array.from({ length: 40 }, (_, i) => i)), inc)
  const deepFlag = { ...libCall("Array.some", arrayOf(Array.from({ length: 30 }).reduce<TsirExpr>((e) => not(e), yes)), lambda(["x"], local("x", BOOL), BOOL)), type: BOOL } as TsirExpr
  const read = (of: (k: TsirExpr) => TsirExpr, value: TsirExpr): number | string => depth(of(global("K", value.type)), { constants: [constOf("K", value)] })
  const deepRun = (value: TsirExpr): number => depth(value) as number
  /** `then`, in a function whose loop is over `list`. */
  const loops = (list: TsirExpr, then: TsirExpr): readonly [TsirExpr, Parts] => inBody([letOf("t", lit(0)), forOf("x", list, [stmt({ k: "assign", target: { k: "local", local: "l:t" }, value: x })]), ret(then)])
  it("a constant is evaluated below what its reader puts off on it", () => {
    const p = deepRun(deepFlag)
    expect(p).toBe(FRAME_DEPTH + 60)
    expect(deepRun(not(deepFlag))).toBe(p)
    expect(read((k) => not(not(k)), deepFlag)).toBe(p + 4)
    expect(read((k) => field(objectOf({ a: k }), "a", BOOL), deepFlag)).toBe(p + 1 + FIELD_DEPTH)
    expect(read((k) => not(cond(yes, k, yes)), deepFlag)).toBe(p + BRANCH_DEPTH + 2)
    expect(read((k) => minuses(3, k), deepNumber)).toBe(deepRun(deepNumber) + 6)
    expect(read((k) => minuses(3, index(arrayOf(k), lit(0))), deepNumber)).toBe(deepRun(deepNumber) + INDEX_DEPTH + 6)
  })
  it("through a name, a parameter, a result, a field written, a value thrown and another constant too", () => {
    const p = deepRun(deepFlag)
    const [t, K] = [local("t", BOOL), global("K", BOOL)]
    const constants = [constOf("K", deepFlag)]
    const inside = (stmts: Parameters<typeof fnOf>[1], result: TsirType = BOOL): number | string => {
      const [value, parts] = inBody(stmts, result)
      return depth(value, { ...parts, constants })
    }
    expect(inside([letOf("t", K), ret(not(t))])).toBe(FRAME_DEPTH + p + 2)
    expect(inside([letOf("t", yes), stmt({ k: "assign", target: { k: "local", local: "l:t" }, value: K }), ret(not(t))])).toBe(FRAME_DEPTH + p + 2)
    const o = objectOf({ b: yes })
    expect(inside([letOf("t", o), stmt({ k: "assign", target: { k: "field", base: { k: "local", local: "l:t" }, name: "b" }, value: K }), ret(not(field(local("t", o.type), "b", BOOL)))])).toBe(FRAME_DEPTH + p + 1 + FIELD_DEPTH + 2)
    expect(inside([stmt({ k: "try", body: [stmt({ k: "throw", value: K })], catchBinding: "l:e", handler: [ret(not(local("e", BOOL)))], finalizer: null }), ret(yes)])).toBe(FRAME_DEPTH + BLOCK_DEPTH + p + 2)
    const g = fnOf("g", [ret(K)], {}, BOOL)
    expect(depth(Array.from({ length: 10 }).reduce<TsirExpr>((e) => not(e), { ...call("g"), type: BOOL } as TsirExpr), { constants, functions: [g] })).toBe(p + 20)
    const f = fnOf("f", [ret(not(t))], { t: BOOL }, BOOL)
    expect(depth({ ...call("f", K), type: BOOL } as TsirExpr, { constants, functions: [f] })).toBe(FRAME_DEPTH + p + 2)
    expect(depth(not(not(global("J", BOOL))), { constants: [...constants, constOf("J", not(K))] })).toBe(p + 6)
    expect(depth(not(not(global("J", BOOL))), { constants: [...constants, constOf("J", K)] })).toBe(p + 4)
  })
  it.each([
    ...(["mod", "lt", "le", "gt", "ge", "eq", "ne"] as const).map((op) => [`\`${op}\``, (k: TsirExpr) => num(op, k, lit(3))] as const),
    ...(["Math.max", "Math.min", "Math.floor", "Math.ceil", "Math.trunc", "Math.round", "Math.abs", "Math.sign"] as const).map((form) => [`\`${form}\``, (k: TsirExpr) => libCall(form, null, k)] as const),
  ])("%s looks at a constant, which is evaluated there and not below it", (_name, form) => {
    const looked = form(deepNumber)
    const after = (e: TsirExpr): TsirExpr => (looked.type.k === "bool" ? Array.from({ length: 60 }).reduce<TsirExpr>((t) => not(t), e) : minuses(60, e))
    expect(read((k) => after(form(k)), deepNumber)).toBe(deepRun(after(looked)))
    expect(read(form, deepNumber)).toBe(deepRun(deepNumber))
  })
  it.each([
    ...(["Array.map", "Array.map:idx"] as const).map((form) => [form, (k: TsirExpr) => index(libCall(form, k, inc), lit(0))] as const),
    ...(["Array.filter", "Array.filter:idx"] as const).map((form) => [form, (k: TsirExpr) => index(libCall(form, k, always), lit(0))] as const),
    ...(["Array.find", "Array.find:idx"] as const).map((form) => [form, (k: TsirExpr) => libCall(form, k, always)] as const),
    ...(["Array.reduce", "Array.reduce:idx"] as const).map((form) => [form, (k: TsirExpr) => libCall(form, k, lambda(["a", "y"], local("y")), lit(0))] as const),
  ])("%s goes through a constant list, which is evaluated there", (_name, form) => {
    expect(read((k) => minuses(60, form(k)), deepList)).toBe(deepRun(minuses(60, form(deepList))))
  })
  it("no other form looks: a constant it is given stays put off", () => {
    const looks = Object.entries(REFERENCE).flatMap(([form, row]) => ("looks" in row ? [`${form} ${row.looks}`] : []))
    const lists = ["map", "filter", "find", "some", "every", "reduce"].flatMap((name) => [`Array.${name} receiver`, `Array.${name}:idx receiver`])
    expect(looks).toEqual([...lists, ...["max", "min", "floor", "ceil", "trunc", "round", "abs", "sign"].map((name) => `Math.${name} arguments`)])
    const p = deepRun(deepList)
    expect(read((k) => index(libCall("Array.slice", k, lit(0)), lit(0)), deepList)).toBe(p + SLICE_DEPTH + INDEX_DEPTH)
    expect(read((k) => libCall("Array.at", k, lit(0)), deepList)).toBe(p + INDEX_DEPTH)
    const flags = libCall("Set.new:array", null, arrayOf(yes))
    expect(read((k) => ({ ...libCall("Set.has", flags, k), type: BOOL }) as TsirExpr, deepFlag)).toBe(deepRun(deepFlag) + TEST_DEPTH)
  })
  it("so does a loop; the first value of a `reduce` is put off, and so is a list only passed on", () => {
    const after = minuses(60, local("t"))
    const [value, parts] = loops(global("K", arrayT()), after)
    expect(depth(value, { ...parts, constants: [constOf("K", deepList)] })).toBe(depth(...loops(deepList, after)))
    const p = deepRun(deepNumber)
    expect(read((k) => minuses(10, libCall("Array.reduce", L(1), lambda(["a", "y"], [ret(num("neg", local("a")))]), k)), deepNumber)).toBe(p + 2 + DEFER_DEPTH + 20)
    expect(read((k) => field(k, "length"), deepList)).toBe(deepRun(deepList) + LENGTH_DEPTH)
    const signed = lambda(["y"], num("lt", minuses(60, local("y")), lit(99)), BOOL)
    for (const form of ["some", "some:idx", "every", "every:idx"] as const) {
      const searched = (k: TsirExpr): TsirExpr => ({ ...libCall(`Array.${form}`, k, signed), type: BOOL }) as TsirExpr
      expect(read(searched, deepList)).toBe(deepRun(searched(deepList)))
    }
  })
  it("a form that looks at what holds a constant does not look at the constant", () => {
    const p = deepRun(deepNumber)
    expect(read((k) => minuses(10, libCall("Array.find", arrayOf(k), always)), deepNumber)).toBe(p + DEFER_DEPTH + 20)
    const [value, parts] = loops(arrayOf(global("K")), minuses(10, local("t")))
    expect(depth(value, { ...parts, constants: [constOf("K", deepNumber)] })).toBe(FRAME_DEPTH + p + 20)
    // What the callback of a `reduce` answers for one element is put off on for the next.
    const next = lambda(["a", "y"], [stmt({ k: "if", cond: num("lt", local("y"), lit(1)), then: [ret(global("K"))], else: [] }), ret(num("neg", local("a")))])
    expect(read(() => minuses(10, libCall("Array.reduce", L(0, 1, 2), next, lit(0))), deepNumber)).toBe(p + 4 + DEFER_DEPTH + 20)
    const record = objectOf({ a: deepFlag, b: yes })
    const t = local("t", record.type)
    const [written, body] = inBody([letOf("t", global("K", record.type)), stmt({ k: "assign", target: { k: "field", base: { k: "local", local: "l:t" }, name: "b" }, value: yes }), ret(not(field(t, "a", BOOL)))], BOOL)
    expect(depth(written, { ...body, constants: [constOf("K", record)] })).toBe(FRAME_DEPTH + deepRun(record) + 1 + FIELD_DEPTH + 2)
  })
  it("an operation that settles a constant leaves nothing of it, and `K ?? b` holds an absent `K` in its choice", () => {
    for (const settled of [(k: TsirExpr) => libCall("Math.pow", null, k, lit(1)), (k: TsirExpr) => libCall("Array.indexOf:num", L(0), k), (k: TsirExpr) => add(k, lit(1))]) {
      expect(read((k) => minuses(60, settled(k)), deepNumber)).toBe(120)
    }
    const none = { ...libCall("Array.find", deepList, lambda(["y"], lit(false), BOOL)), type: option(NUM) } as TsirExpr
    expect(read((k) => minuses(10, logic("nullish", k, lit(1))), none)).toBe(deepRun(none) + BRANCH_DEPTH + 20)
  })
  it("a constant is its own run, counted from none, in whatever order it is run", () => {
    const deep = minuses(100, lit(1))
    // The reader is run first, and meets the constant in its run.
    const beside = (value: TsirExpr): unknown => {
      const reader = constOf("R", arrayOf(libCall("Array.indexOf:num", L(1), deep), minuses(3, global("K"))))
      return runConstant(tree(reader), indexProgram([moduleOf(PATH, { types: records(), constants: tree([constOf("K", value), reader]), functions: [] })])).verdict
    }
    expect([beside(deepNumber), beside(lit(1))]).toMatchObject([{ depth: 200 }, { depth: 200 }])
    const [K, R] = [constOf("K", deepNumber), constOf("R", minuses(3, global("K")))]
    const program = indexProgram([moduleOf(PATH, { types: records(), constants: tree([K, R]), functions: [] })])
    expect([K, R].map((c) => runConstant(tree(c), program).verdict)).toMatchObject([{ depth: deepRun(deepNumber) }, { depth: deepRun(deepNumber) + 6 }])
  })
})

describe("the literals of a computed constant", () => {
  it("a list and an object weigh more than another value", () => {
    expect(literalWeight(L(1, 2))).toBe(CONTAINER_WEIGHT + 2)
    expect(literalWeight(objectOf({ a: lit(1), b: L() }))).toBe(2 * CONTAINER_WEIGHT + 1)
    expect(literalWeight(add(lit(1), lit(2)))).toBe(3)
  })
})
