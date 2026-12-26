import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { ELABORATION_BUDGET, LADDER_COMPILE_BUDGET, elaboration, elaborationDepth, flatLadderCost, flatLadderFits } from "../src/funs.ts"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome, Translation } from "../src/translation.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-OUT-21 (C10.18, D-05): a function whose `do` block is long enough fails to elaborate in Lean with `maximum recursion
 * depth has been reached` (`maxRecDepth`, 512 by default), at its own `def`, and the error fails the whole module. Lean's
 * `do` elaborator nests every element of a block inside the elaboration of the elements before it, and a nested block
 * inside the element that holds it, so the depth is a sum along the block and its nesting, not the function's length.
 *
 * The translator now estimates that depth from the emitted `do` block (`elaborationDepth` in `funs.ts`) and refuses the
 * function, located, with `TSL-E500`, when it is over {@link ELABORATION_BUDGET}; its callers are `TSL-E507`, and the rest of
 * the module elaborates. The judgement is proved here against real Lean and Node, in both directions:
 *
 *  - every function the translator emits elaborates in real Lean and returns Node's own value (a `#guard` per function);
 *  - every function it refuses for depth, except the rows of the margin, is one whose UNCHECKED emission (the control:
 *    `elaboration.enabled = false`, the emission before this task) fails in real Lean with `maximum recursion depth`, at
 *    that function;
 *  - the margin rows (over the budget, under Lean's limit) are refused although Lean would accept them: the cost of the
 *    margin, pinned so that a change of the budget is seen.
 *
 * T-OUT-26 adds the second budget a long `switch` or `else if` ladder meets: its flat form (one `match` on the index of the
 * rung taken) is emitted only within Lean's compile budget (`flatLadderFits`), and is otherwise kept nested, which is then
 * too deep and refused as above. Its `refused` rows are those whose unchecked flat emission times out Lean's compiler
 * (`maximum number of heartbeats`) at that function, and its margin rows those whose flat form Lean still compiles.
 *
 * A disagreement in the first direction would be the regression back to a module that does not elaborate; in the second, a
 * refusal Lean did not need beyond the margin. */

const FIXTURE = "packages/translate/test/fixtures/long-function-body"

/* ------------------------------------------------------------------ *
 * The fixture, generated
 * ------------------------------------------------------------------ */

const repeat = (n: number, line: (i: number) => string): string => Array.from({ length: n }, (_, i) => line(i)).join("")

/** One function per row: a family (the shape of one statement) at a length. Every function takes `x: number` and returns a
 * number, so Node and Lean are compared on the same call, `f(3)`. */
const FAMILIES: Readonly<Record<string, (n: number) => string>> = {
  // a straight line of `s = s + 1`: one bind and one assignment each (the task's headline shape)
  line: (n) => `  let s = x\n${repeat(n, () => "  s = s + 1\n")}  return s\n`,
  // `const aK = aJ + 1`: one bind and one `let` each
  lets: (n) => `${repeat(n, (i) => `  const a${i + 1} = ${i === 0 ? "x" : `a${i}`} + 1\n`)}  return a${n}\n`,
  // `if` without `else`, its block binding
  ifs: (n) => `  let s = x + 100\n${repeat(n, () => "  if (s > 3) { s = s - 1 }\n")}  return s\n`,
  // `if … else …`
  ifelse: (n) => `  let s = x\n${repeat(n, (i) => `  if (s > ${i}) { s = s - 1 } else { s = s + 2 }\n`)}  return s\n`,
  // `while` (`TsLean.Loop.run`, bound through a tuple pattern)
  whiles: (n) => `  let s = x\n${repeat(n, (i) => `  while (s < ${i}) {\n    s = s + 1\n  }\n`)}  return s\n`,
  // an early `return` under `if`, then a step
  returns: (n) => `  let s = x\n${repeat(n, () => "  if (s > 1000) { return s }\n  s = s + 1\n")}  return s\n`,
  // `if` blocks nested `n` deep
  nested: (n) => `  let s = x + 100\n${repeat(n, (i) => `${"  ".repeat(i + 1)}if (s > 3) {\n`)}${"  ".repeat(n + 1)}s = s - 1\n${repeat(n, (i) => `${"  ".repeat(n - i)}}\n`)}  return s\n`,
  // a numeric `switch` whose cases return: from 8 cases the flat ladder (T-OUT-26: the tests as thunks, then one `match` on
  // the index of the case taken) while it is within Lean's compile budget (`flatLadderFits`); under 8 cases, or over the
  // budget, a flat `if … / else if … / else` chain, each `else if` a rung deeper
  sw: (n) => `  switch (x) {\n${repeat(n, (i) => `    case ${i}: return ${i}\n`)}    default: return 0\n  }\n`,
  // T-OUT-26, the compile budget: a `switch` whose cases hold 13 lines (a step, an `if … else`, three nested `if`s, a
  // `return`; the family the T-OUT-26 review found timing out), …
  swf13: (n) => `  let s = x\n  switch (x) {\n${repeat(n, (i) => `    case ${i}:\n      s = s + ${i}\n      if (s > ${i}) { s = s - 1 } else { s = s + 2 }\n      if (s > 1) { if (s > 2) { if (s > 3) { s = s * 2 } } }\n      return s\n`)}    default:\n      return -1\n  }\n`,
  // … 4 lines (a step, an early `return` under `if`, `break`), …
  swf4: (n) => `  let s = x\n  switch (x) {\n${repeat(n, (i) => `    case ${i}:\n      s = s + ${i}\n      if (s > 100000) { return s }\n      break\n`)}    default:\n      s = 0\n  }\n  return s\n`,
  // … or `return k`, except two cases (the middle one and the one before the last) whose `return` sits under 34 nested `if`s
  swdeep: (n) => `  switch (x) {\n${repeat(n, (i) => (i === Math.floor(n / 2) || i === n - 2 ? `    case ${i}:\n      ${repeat(34, (j) => `if (x > -${j + 1}) { `)}return 1${" }".repeat(34)}\n      return -7\n` : `    case ${i}: return ${i}\n`))}    default: return -1\n  }\n`,
  // … and the same 13-line blocks as the rungs of an `else if` ladder (T-OUT-23's flat form, the same emitter)
  ladf13: (n) => `  let s = x\n  ${Array.from({ length: n }, (_, i) => `if (x === ${i}) {\n    s = s + ${i}\n    if (s > ${i}) { s = s - 1 } else { s = s + 2 }\n    if (s > 1) { if (s > 2) { if (s > 3) { s = s * 2 } } }\n    return s\n  }`).join(" else ")} else {\n    return -1\n  }\n`,
  // `ladf13` whose final `else` holds 7 statements: the final `else` is an arm of the `match` and is counted
  ladlast: (n) => FAMILIES.ladf13!(n).replace("else {\n    return -1\n  }", `else {\n${repeat(6, () => "    s = s + 1\n")}    return s\n  }`),
  // a 60-case `switch` statement, then a straight line of `s = s + 1`: the line sees the ladder's binding and `match`, not
  // its cases
  swpost: (n) => `  let s = x\n  switch (x) {\n${repeat(60, (i) => `    case ${i}:\n      s = s + ${i}\n      break\n`)}    default:\n      s = 0\n  }\n${repeat(n, () => "  s = s + 1\n")}  return s\n`,
  // the parameter itself reassigned: its `let mut x := x` copy is the block's first element
  param: (n) => `${repeat(n, () => "  x = x + 1\n")}  return x\n`,
  // `lets`, ending in a `switch` with only a `default`: the translator closes the block with its unreachable end
  tail: (n) => `${repeat(n, (i) => `  const a${i + 1} = ${i === 0 ? "x" : `a${i}`} + 1\n`)}  switch (x) {\n    default: return a${n}\n  }\n`,
  // `try … catch` whose body binds
  trys: (n) => `  let s = x\n${repeat(n, (i) => `  try {\n    const q${i} = s + 1\n    if (q${i} > 1000) { throw "big" }\n  } catch (e) {\n    const w${i} = 0\n  }\n`)}  return s\n`,
  // T-OUT-24 (C10.21): sequential loops, one `TsLean.Loop.run` each. Before T-OUT-24 every one was followed by a no-op
  // `pure ()`, and twelve of them in one block timed out Lean's heartbeats at the function.
  // `for (;;)` with an initialiser of its own, carrying `s`
  fors: (n) => `  let s = x\n${repeat(n, (i) => `  for (let j = 0; j < ${i % 3}; j++) {\n    s = s + 1\n  }\n`)}  return s\n`,
  // `do … while`, carrying `s`
  dowhiles: (n) => `  let s = x\n${repeat(n, (i) => `  do {\n    s = s + 1\n  } while (s < ${i})\n`)}  return s\n`,
  // `while` whose body may `return` (an escaping jump: the loop's outcome is dispatched after it)
  whileret: (n) => `  let s = x\n${repeat(n, (i) => `  while (s < ${i}) {\n    if (s > ${i + 50}) { return s }\n    s = s + 1\n  }\n`)}  return s\n`,
  // `while (true)` left by `break`
  whilebrk: (n) => `  let s = x\n${repeat(n, (i) => `  while (true) {\n    if (s >= ${i}) { break }\n    s = s + 1\n  }\n`)}  return s\n`,
  // a loop that carries nothing out and has no escape: nothing reads its outcome (a `discard` statement)
  nocarry: (n) => `  let s = x\n${repeat(n, (i) => `  for (let j = 0; j < 2; j++) {\n    const t${i} = j + s\n  }\n`)}  return s\n`,
  // a loop that carries nothing out but may `return`: its outcome is dispatched after it, so it is bound
  retnocarry: (n) => `  let s = x\n${repeat(n, (i) => `  for (let j = 0; j < 2; j++) {\n    if (j + s > ${40 - 2 * i}) { return j + 100 }\n  }\n`)}  return s\n`,
  // `nocarry` beside source locals spelled like the head of the `discard` statement: they cannot capture it
  shadow: (n) => `  const discard = x\n  const Functor = x + 1\n${repeat(n, (i) => `  for (let j = 0; j < 2; j++) {\n    const v${i} = j + discard + Functor\n  }\n`)}  return discard + Functor\n`,
  // a loop as the last statement of a block: the `if` blocks end with the loop's rebinding of `s`, or its `discard`
  lastloop: (n) => `  let s = x\n${repeat(n, (i) => `  if (s > ${i - 1}) {\n    while (s < ${i + 2}) {\n      s = s + 1\n    }\n  }\n  if (s > ${i + 1000}) {\n    for (let j = 0; j < 2; j++) {\n      const u${i} = j\n    }\n  }\n`)}  return s\n`,
}

/** What the translator decides for a row, and what real Lean says about its unchecked emission. */
type Expected = "emitted" | "refused" | "margin"

/** The Lean limit a `refused` row's unchecked emission fails on: `maxRecDepth` (the depth estimate's), or the compiler's
 * heartbeats (T-OUT-26: the flat ladder's compile budget). */
type Limit = "depth" | "heartbeats"

/** The rows: `emitted` (under the budget: Lean elaborates it), `refused` (over the budget, and Lean rejects its unchecked
 * emission, on depth unless the row says `heartbeats`), `margin` (over the budget, but Lean would accept it). */
const ROWS: readonly (readonly [family: string, n: number, expected: Expected, limit?: Limit])[] = [
  ["line", 50, "emitted"],
  ["line", 100, "emitted"],
  ["line", 132, "emitted"],
  ["line", 133, "margin"],
  ["line", 160, "margin"],
  ["line", 170, "refused"],
  ["line", 200, "refused"],
  ["lets", 100, "emitted"],
  // exactly at the budget (3 per statement and the closing `pure`: 400): admitted
  ["lets", 133, "emitted"],
  ["lets", 200, "refused"],
  ["ifs", 60, "emitted"],
  ["ifs", 150, "refused"],
  ["ifelse", 100, "emitted"],
  ["ifelse", 200, "refused"],
  ["whiles", 6, "emitted"],
  // T-OUT-24: without the no-op `pure ()` after each loop, sixty (estimated 496) are within Lean's limit, seventy are not
  ["whiles", 60, "margin"],
  ["whiles", 70, "refused"],
  ["returns", 50, "emitted"],
  ["returns", 80, "refused"],
  ["nested", 30, "emitted"],
  ["nested", 70, "refused"],
  ["trys", 100, "emitted"],
  // T-OUT-26: a long `switch` is the flat ladder; before it, 67 cases were over the budget and 83 failed in Lean. Now its
  // limit is Lean's compile budget for the flat ladder (`LADDER_COMPILE_BUDGET`): 329 cases (330 arms with the default)
  // cost 349800, 330 cases 351522 and are kept nested, too deep, and refused, though Lean accepts the flat form there and
  // at 695 cases; at 900 the flat form fails in Lean on depth (its `match`'s arms)
  ["sw", 60, "emitted"],
  ["sw", 70, "emitted"],
  ["sw", 90, "emitted"],
  ["sw", 150, "emitted"],
  ["sw", 329, "emitted"],
  ["sw", 330, "margin"],
  ["sw", 695, "margin"],
  ["sw", 900, "refused"],
  // T-OUT-26, the compile budget on longer arms: each family emitted flat under it, refused over it although Lean accepts
  // the flat form (the margin), and refused where the flat form times out Lean's compiler (`maximum number of heartbeats`)
  ["swf13", 40, "emitted"],
  // 51 cases cost 347760 (flat); 52 cost 355971: kept nested, which is still within the depth budget (emitted, and checked
  // by text below)
  ["swf13", 51, "emitted"],
  ["swf13", 52, "emitted"],
  ["swf13", 120, "margin"],
  ["swf13", 240, "refused", "heartbeats"],
  ["swf4", 100, "emitted"],
  ["swf4", 131, "emitted"],
  ["swf4", 132, "margin"],
  ["swf4", 400, "margin"],
  ["swf4", 690, "refused", "heartbeats"],
  ["swdeep", 100, "emitted"],
  ["swdeep", 400, "margin"],
  ["swdeep", 690, "refused", "heartbeats"],
  ["ladf13", 40, "emitted"],
  ["ladf13", 51, "emitted"],
  ["ladf13", 52, "margin"],
  ["ladf13", 120, "margin"],
  ["ladf13", 240, "refused", "heartbeats"],
  // 51 rungs and a final `else` of 13 lines: 252 × 1391 = 350532, over the budget by that `else` alone (51 rungs and
  // `return -1` are 347760)
  ["ladlast", 51, "margin"],
  ["swpost", 130, "emitted"],
  // T-OUT-26, re-measured: the line after the ladder starts one step lower than after the nested chain (131: 398; 132: 401)
  ["swpost", 132, "margin"],
  ["swpost", 170, "refused"],
  // the copy of the reassigned parameter is what takes these over the budget (132: 398; 133: 401)
  ["param", 132, "emitted"],
  ["param", 133, "margin"],
  // the closing unreachable end is what takes this one over the budget (lets133 is 400)
  ["tail", 133, "margin"],
  // T-OUT-24: twenty sequential loops of each form elaborate (all timed out Lean's heartbeats before), and forty of most
  ["whiles", 20, "emitted"],
  ["whiles", 40, "emitted"],
  ["fors", 20, "emitted"],
  ["dowhiles", 20, "emitted"],
  ["dowhiles", 40, "emitted"],
  ["whileret", 20, "emitted"],
  ["whileret", 40, "emitted"],
  ["whilebrk", 20, "emitted"],
  ["nocarry", 20, "emitted"],
  ["nocarry", 40, "emitted"],
  ["lastloop", 20, "emitted"],
  ["retnocarry", 20, "emitted"],
  ["shadow", 3, "emitted"],
]

const fnName = (family: string, n: number): string => `${family}${n}`

/** The fixture's text: one function per row, then a caller of a refused function (its refusal is `TSL-E507`). */
export function fixtureSource(): string {
  const parts = ["// Generated by long-function-body.test.ts (fixtureSource): one function per row of ROWS, then a caller of a refused one.\n"]
  for (const [family, n] of ROWS) parts.push(`export function ${fnName(family, n)}(x: number): number {\n${FAMILIES[family]!(n)}}\n`)
  parts.push("export function callsLine200(x: number): number {\n  return line200(x) + 1\n}\n")
  return parts.join("\n")
}

/* ------------------------------------------------------------------ *
 * Translation and Lean
 * ------------------------------------------------------------------ */

async function extracted(): Promise<TsirModule> {
  const { program } = await recorded(`${FIXTURE}/tsconfig.json`)
  return program.modules.find((m) => m.path === `${FIXTURE}/input.ts`) as TsirModule
}

/** The module's translation, with the depth check on (the translator) or off (the control: the emission before T-OUT-21). */
function translated(mod: TsirModule, checked: boolean): Translation {
  const before = elaboration.enabled
  elaboration.enabled = checked
  try {
    return translate([mod])
  } finally {
    elaboration.enabled = before
  }
}

const outcomeOf = (translation: Translation, mod: TsirModule, name: string): DeclarationOutcome => {
  const fn = mod.functions.find((f) => f.name === name)
  expect(fn, name).toBeDefined()
  return translation.declarations.get(fn!.id as string)!
}

/** The Lean program of the module: the import header, then its file from the first `namespace` on. */
function leanText(mod: TsirModule, translation: Translation): string {
  const file = translation.files[translation.modules.get(mod.path)!.file]!.split("\n")
  return [HEADER([mod]), ...file.slice(file.findIndex((l) => l.startsWith("namespace ")))].join("\n")
}

/** The function each line of `text` belongs to (the last `def` at or above it), or the `#guard` it is. */
function ownerOf(text: string): (line: number) => string | undefined {
  const lines = text.split("\n")
  return (line) => {
    for (let i = line - 1; i >= 0; i--) {
      const def = /^def (\w+)/.exec(lines[i]!)
      if (def !== null) return def[1]
      const guard = /^#guard match \(\S*\.(\w+) /.exec(lines[i]!)
      if (guard !== null && i === line - 1) return `guard:${guard[1]}`
    }
    return undefined
  }
}

/** Lean's errors in `text`, by the function (or guard) they are in. */
async function errorsByOwner(text: string, name: string): Promise<{ readonly output: string; readonly byOwner: ReadonlyMap<string, readonly string[]> }> {
  const run = await lean(text, { name, runTimeoutMs: 900000 })
  const owner = ownerOf(text)
  const byOwner = new Map<string, string[]>()
  for (const line of run.output.split("\n")) {
    const m = /:(\d+):\d+: error: (.*)/.exec(line)
    if (m === null) continue
    const who = owner(Number(m[1])) ?? "?"
    byOwner.set(who, [...(byOwner.get(who) ?? []), m[2]!])
  }
  return { output: run.output, byOwner }
}

/** Node's term for a number result, the way `Num.lean` writes an integer. */
const intTerm = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`

/* ------------------------------------------------------------------ *
 * The tests
 * ------------------------------------------------------------------ */

describe("the fixture is the generated one", () => {
  it("input.ts", () => {
    expect(readFileSync(join(REPO, FIXTURE, "input.ts"), "utf8")).toBe(fixtureSource())
  })
})

describe("the elaboration depth of a `do` block (the estimate, calibrated against real Lean)", () => {
  // Each row is the exact depth of a small block: one cost constant of the estimate per row, so a change to any is seen.
  const rows: readonly (readonly [what: string, lines: readonly string[], depth: number])[] = [
    ["an empty block", [], 0],
    ["a plain element costs 1", ["let a := x", "s := a", "pure s"], 3],
    ["a bind costs 2", ["let a ← f x", "pure a"], 3],
    ["a bind through a tuple pattern costs 7", ["let (c, st) ← g x", "pure st"], 8],
    // T-OUT-24: a loop nothing reads the outcome of is a statement of its own
    ["a `_root_.Functor.discard <|` statement costs 1", ["_root_.Functor.discard <| g x", "pure s"], 2],
    ["a tuple pattern without a bind costs 5", ["let (a, b) := p", "pure a"], 6],
    ["`if` without `else` costs 2", ["if b then", "  s := x", "pure s"], 8],
    ["`if … else` costs 1 and its `else` 0", ["if b then", "  s := x", "else", "  s := y", "pure s"], 7],
    // a flat chain: the `if` costs 2 before an `else if`; the k-th `else if` sits 6·k below the `if`, its block 6 below it,
    // and a final `else` one below the last rung, its block 5 below that
    ["an `else if` sits 6 below the chain's `if`, its block 6 below it", ["if b then", "  s := x", "else if c then", "  s := y", "else", "  s := z", "pure s"], 13],
    ["each further `else if` sits 6 deeper", ["if a then", "  s := x", "else if b then", "  s := y", "else if c then", "  s := z", "pure s"], 19],
    ["a final `else` after the rungs sits 1 below the last one", ["if a then", "  s := x", "else if b then", "  s := y", "else", "  s := z", "  s := z", "  s := z", "  s := z", "  s := z", "  s := z", "  s := z", "pure s"], 19],
    ["the rungs are counted from the chain's own `if`", ["s := a", "s := b", "if a then", "  s := x", "else if b then", "  s := y", "pure s"], 15],
    ["the elements after a chain see only its `if`'s cost of 2", ["if a then", "  s := x", "else if b then", "  s := y", ...Array.from({ length: 20 }, () => "s := s")], 22],
    ["`for` costs 1", ["for y in xs do", "  s := y", "pure s"], 7],
    ["a `match` arm costs 0", ["match c with", "| .ret r =>", "    return r", "| _ => pure ()", "pure s"], 7],
    // T-OUT-26: Lean recurses once per arm, so the k-th arm sits ⌈4k/7⌉ below the `match` (900 arms of `return k` fail on
    // depth; arms with more code reach the flat ladder's compile budget first, below)
    ["a `match`'s k-th arm sits ⌈4k/7⌉ below it", ["match c with", ...Array.from({ length: 14 }, (_, k) => `| some ${k} => pure ()`), "pure s"], 8],
    ["a `match` of 700 arms is at the budget", ["match c with", ...Array.from({ length: 700 }, (_, k) => `| some ${k} => pure ()`), "pure s"], 400],
    ["the arms of a `match` its element ends with count from that element's nested block", ["let a ← match c with", ...Array.from({ length: 14 }, (_, k) => `    | some ${k} => pure ${k}`), "pure a"], 15],
    ["a `match` of 701 arms is over the budget", ["match c with", ...Array.from({ length: 701 }, (_, k) => `| some ${k} => pure ()`), "pure s"], 401],
    ["a nested block starts 5 below its element, after the element's cost", ["let a ← (do", "    let b ← f x", "    pure b", "  )", "pure a"], 10],
    ["a nested block is not on the chain of the block that holds it", ["if b then", "  let a ← f x", "  let c ← f a", "  s := c", "pure s"], 12],
    ["nesting adds along the path", ["if b then", "  if c then", "    s := x", "pure s"], 15],
    ["a multi-line element is split into its physical lines", ["if b then\n  s := x", "pure s"], 8],
  ]
  for (const [what, lines, depth] of rows) {
    it(what, () => {
      expect(elaborationDepth(lines)).toBe(depth)
    })
  }

  it("the budget is the calibrated one", () => {
    // No probed function estimated under 503 failed on depth (`maxRecDepth` 512); 400 is about 0.8 of that.
    expect(ELABORATION_BUDGET).toBe(400)
    expect(elaboration).toEqual({ enabled: true, budget: ELABORATION_BUDGET })
  })
})

describe("the compile cost of a flat ladder (T-OUT-26, calibrated against real Lean's heartbeats)", () => {
  // (arms + 200) × Σ (1 + lines + 2 × if-lines): one row per term, so a change to any constant is seen
  const rows: readonly (readonly [what: string, arms: readonly (readonly string[])[], cost: number])[] = [
    ["an arm of one line weighs 2 (its `| …` line and the line)", [["return 1"]], 201 * 2],
    ["an empty arm weighs 1", [[]], 201 * 1],
    ["each arm adds 1 to the multiplier", [[], [], []], 203 * 3],
    ["an `if` or `else if` line weighs 3", [["let a ← f x", "if a then", "  s := 1", "else if b then", "  s := 2", "else", "  s := 3"]], 201 * (1 + 7 + 2 * 2)],
    ["a multi-line element is split into its physical lines, blank lines dropped", [["if a then\n  s := 1\n", ""]], 201 * (1 + 2 + 2)],
    ["a line that only mentions `if` is a plain line", [["let iffy := 1", "pure (if a then 1 else 2)"]], 201 * (1 + 2)],
  ]
  for (const [what, arms, cost] of rows) {
    it(what, () => {
      expect(flatLadderCost(arms)).toBe(cost)
    })
  }

  it("the budget is the calibrated one; a ladder at it is flat, one over it is not, and the depth check off admits any", () => {
    expect(LADDER_COMPILE_BUDGET).toBe(350000)
    // 329 arms of one line and an empty one: 530 × 659 = 349270; 330 of them: 531 × 661 = 350991
    const at = [...Array.from({ length: 329 }, () => ["return 1"]), []]
    const over = [...Array.from({ length: 330 }, () => ["return 1"]), []]
    expect(flatLadderCost(at)).toBe(349270)
    expect(flatLadderCost(over)).toBe(350991)
    expect(flatLadderFits(at)).toBe(true)
    expect(flatLadderFits(over)).toBe(false)
    // exactly at the budget: 150 arms weighing 1000 (100 of one line, 50 of fifteen), 350 × 1000
    const exactly = [...Array.from({ length: 100 }, () => ["return 1"]), ...Array.from({ length: 50 }, () => Array.from({ length: 15 }, () => "s := s"))]
    expect(flatLadderCost(exactly)).toBe(LADDER_COMPILE_BUDGET)
    expect(flatLadderFits(exactly)).toBe(true)
    const before = elaboration.enabled
    elaboration.enabled = false
    try {
      expect(flatLadderFits(over)).toBe(true)
    } finally {
      elaboration.enabled = before
    }
  })
})

describe("a function body too deep for Lean is a located refusal, and the rest of the module elaborates", () => {
  it("each row is emitted or refused TSL-E500 at the function, as the budget says; a caller of a refused one is TSL-E507", { timeout: 600000 }, async () => {
    const mod = await extracted()
    const checked = translated(mod, true)
    const text = checked.files[checked.modules.get(mod.path)!.file]!.split("\n")
    for (const [family, n, expected] of ROWS) {
      const name = fnName(family, n)
      const outcome = outcomeOf(checked, mod, name)
      if (expected === "emitted") {
        expect(outcome.status, name).toBe("emitted")
        continue
      }
      expect(outcome.status, name).toBe("refused")
      if (outcome.status !== "refused") continue
      expect(outcome.code, name).toBe("TSL-E500")
      expect(outcome.detail, name).toMatch(/^has a body too deep for Lean to elaborate: its `do` block nests \d+ elaboration steps deep, over the budget of 400 \(Lean's `maxRecDepth`\); split it into smaller functions$/)
      // located: the refusal line sits at the outcome's line, and the outcome carries the function's source span
      expect(text[outcome.leanLine - 1], name).toBe(`-- TSL-E500: function ${name}: ${outcome.detail}`)
      const fn = mod.functions.find((f) => f.name === name)!
      expect(outcome.span, name).toEqual(fn.span)
    }
    // the depth the refusal names, just over the budget (the `let mut`, 3 per statement, the closing `pure`)
    expect(outcomeOf(checked, mod, "line133")).toMatchObject({ status: "refused", detail: expect.stringContaining("nests 401 elaboration steps deep") })
    // the parameter's `let mut` copy and the block's closing unreachable end count: each is the step over the budget
    expect(outcomeOf(checked, mod, "param133")).toMatchObject({ status: "refused", detail: expect.stringContaining("nests 401 elaboration steps deep") })
    expect(outcomeOf(checked, mod, "tail133")).toMatchObject({ status: "refused", detail: expect.stringContaining("nests 401 elaboration steps deep") })
    const caller = outcomeOf(checked, mod, "callsLine200")
    expect(caller.status).toBe("refused")
    if (caller.status === "refused") {
      expect(caller.code).toBe("TSL-E507")
      expect(caller.because).toBe(mod.functions.find((f) => f.name === "line200")!.id)
    }
  })

  it("a ladder is flat within the compile budget and nested over it (T-OUT-26)", { timeout: 600000 }, async () => {
    const mod = await extracted()
    const checked = translated(mod, true)
    const control = translated(mod, false)
    const text = (translation: Translation, name: string): string => {
      const lines = translation.files[translation.modules.get(mod.path)!.file]!.split("\n")
      const from = lines.findIndex((l) => l.startsWith(`def ${name} `))
      expect(from, name).toBeGreaterThan(-1)
      const to = lines.findIndex((l, i) => i > from && /^(def |end )/.test(l))
      return lines.slice(from, to).join("\n")
    }
    // the last length within the budget is flat, the next is nested (and still within the depth budget, so emitted)
    expect(text(checked, "swf1351")).toContain("_root_.List.findSomeM?")
    expect(text(checked, "swf1352")).not.toContain("_root_.List.findSomeM?")
    expect(text(checked, "swf1352")).toContain("else if ")
    // the control (the depth check off) keeps the flat form at every length: it is what the margin rows elaborate
    for (const name of ["swf1352", "swf13120", "swf13240", "sw330", "sw695", "ladf13240"]) expect(text(control, name), name).toContain("_root_.List.findSomeM?")
  })

  it("the checked module elaborates whole with Node's values; the unchecked emission fails at exactly the refused functions", { timeout: 1800000 }, async () => {
    const mod = await extracted()
    const checked = translated(mod, true)
    const control = translated(mod, false)
    const node = (await import(pathToFileURL(join(REPO, FIXTURE, "input.ts")).href)) as Record<string, (x: number) => number>

    // 1. the checked module, with a #guard per emitted function holding Node's value of f(3)
    const guards: string[] = []
    for (const [family, n, expected] of ROWS) {
      if (expected !== "emitted") continue
      const name = fnName(family, n)
      const outcome = outcomeOf(checked, mod, name)
      if (outcome.status !== "emitted") continue
      const value = node[name]!(3)
      expect(Number.isSafeInteger(value), name).toBe(true)
      const call = `${outcome.lean}${outcome.errorType === "generic" ? " (ε := TsLean.TslValue)" : ""} (TsLean.JsNum.int 3)`
      guards.push(`#guard match (${call}).run with | some (.ok r) => decide (r = ${intTerm(value)}) | _ => false`)
    }
    expect(guards.length).toBe(ROWS.filter(([, , e]) => e === "emitted").length)
    const whole = await errorsByOwner(`${leanText(mod, checked)}\n${guards.join("\n")}\n`, "LongBodyChecked")
    expect([...whole.byOwner.entries()], whole.output).toEqual([])

    // 2. the control: every refused row fails at its own def with `maximum recursion depth`; the margin rows and every
    // emitted row elaborate
    const unchecked = await errorsByOwner(leanText(mod, control), "LongBodyControl")
    for (const [family, n, expected, limit] of ROWS) {
      const name = fnName(family, n)
      const errors = unchecked.byOwner.get(name) ?? []
      const failure = limit === "heartbeats" ? /^\(deterministic\) timeout at .*maximum number of heartbeats/ : /^maximum recursion depth has been reached/
      if (expected === "refused") expect(errors.some((e) => failure.test(e)), `${name}: Lean rejects the unchecked emission (${limit ?? "depth"}): ${errors.join(" | ")}`).toBe(true)
      else expect(errors, `${name}: Lean accepts the unchecked emission`).toEqual([])
    }
    // the control's caller of `line200` is emitted and fails only because its callee does (an unknown constant, or nothing)
    const owners = [...unchecked.byOwner.keys()].filter((o) => !ROWS.some(([f, n]) => fnName(f, n) === o))
    expect(owners.filter((o) => o !== "callsLine200"), unchecked.output).toEqual([])
  })
})
