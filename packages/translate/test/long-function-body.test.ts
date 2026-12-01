import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { ELABORATION_BUDGET, elaboration, elaborationDepth } from "../src/funs.ts"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome, Translation } from "../src/translation.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"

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
  // the index of the case taken), whose arms the estimate prices (`MATCH_ARM_STEP`); under 8, a flat `if … / else if … /
  // else` chain, each `else if` a rung deeper
  sw: (n) => `  switch (x) {\n${repeat(n, (i) => `    case ${i}: return ${i}\n`)}    default: return 0\n  }\n`,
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

/** The rows: `emitted` (under the budget: Lean elaborates it), `refused` (over the budget, and Lean rejects its unchecked
 * emission), `margin` (over the budget, but Lean would accept it). */
const ROWS: readonly (readonly [family: string, n: number, expected: Expected])[] = [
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
  // T-OUT-26: a long `switch` is the flat ladder; before it, 67 cases were over the budget and 83 failed in Lean. Now the
  // only limit is the `match`'s arms: 695 cases (696 arms with the default) are 400, 696 are 401 (Lean accepts it), and
  // 900 fail in Lean
  ["sw", 60, "emitted"],
  ["sw", 70, "emitted"],
  ["sw", 90, "emitted"],
  ["sw", 150, "emitted"],
  ["sw", 695, "emitted"],
  ["sw", 696, "margin"],
  ["sw", 900, "refused"],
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
  const { program } = await extractTypeValid(`${FIXTURE}/tsconfig.json`, { repoRoot: REPO })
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
    // T-OUT-26: Lean's match compiler recurses once per arm, so the k-th arm sits ⌈4k/7⌉ below the `match` (900 arms fail)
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

describe("a function body too deep for Lean is a located refusal, and the rest of the module elaborates", () => {
  it("each row is emitted or refused TSL-E500 at the function, as the budget says; a caller of a refused one is TSL-E507", async () => {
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
    for (const [family, n, expected] of ROWS) {
      const name = fnName(family, n)
      const errors = unchecked.byOwner.get(name) ?? []
      if (expected === "refused") expect(errors.some((e) => e.startsWith("maximum recursion depth has been reached")), `${name}: Lean rejects the unchecked emission`).toBe(true)
      else expect(errors, `${name}: Lean accepts the unchecked emission`).toEqual([])
    }
    // the control's caller of `line200` is emitted and fails only because its callee does (an unknown constant, or nothing)
    const owners = [...unchecked.byOwner.keys()].filter((o) => !ROWS.some(([f, n]) => fnName(f, n) === o))
    expect(owners.filter((o) => o !== "callsLine200"), unchecked.output).toEqual([])
  })
})
