/** T-OUT-21 (C10.18, D-05): how deep Lean's `do` elaborator recurses on a function's block, in its own units. Lean
 * elaborates each element of a `do` block inside the elaboration of the elements before it, and a nested block (a branch,
 * a loop body, a lambda's `do`, a `try` body) inside the element that holds it, so a long block fails with `maximum
 * recursion depth has been reached` (`maxRecDepth`, 512 by default) at the function, and the error fails the module.
 *
 * The estimate is the deepest point of the block: an element sits at the sum of the costs of the elements before it in its
 * block, and a nested block starts {@link NEST_COST} below its element, after the element's own cost. The costs were
 * measured on real Lean (4.34) with families of one element repeated until Lean failed, the error's position giving the
 * depth: a plain element (`let x := …`, `s := …`, `pure …`) 1; a bind (`let x ← …`) 2; a tuple pattern 5 as a `let`
 * (`let (a, b) := …`) and 7 as a bind (`let (c, st) ← TsLean.Loop.run …`); `if … then` 2 alone or before an `else if`,
 * 1 when a plain `else` follows; `else`, `else if`, a `match` arm and a closing parenthesis 0; `for` 1. A flat
 * `if … / else if … / … / else` chain (what a `switch` lowers to) is the exception to the sum along the block: Lean
 * expands each `else if` into an `else` whose block holds the rest of the chain, so the k-th `else if` of a chain sits
 * {@link ELSE_IF_STEP}·k below the chain's `if`, and its block (and a final `else`'s block) one step further and then
 * {@link NEST_COST} below; the elements after the chain still see only the `if`'s cost (measured: 240 three-case `switch`
 * statements in a row, and a 60-case `switch` followed by 130 statements, elaborate; an 85-case `switch` fails at its 82nd
 * `else if`). A `match` with many arms is the other exception (T-OUT-26: a `switch` of 8 cases or more is a flat ladder,
 * one `match` on the index of the case taken): Lean recurses once per arm, so the k-th arm sits {@link MATCH_ARM_STEP}·k
 * below the `match` (measured on arms holding `return k` or `s = s + k; break`: a flat `switch` of 850 cases elaborates,
 * 880 arms elaborate, and 899 arms fail, alone and five `if`s deep). That is the depth limit only: for arms with more code,
 * Lean's compiler runs out of heartbeats on a flat ladder long before (240 arms of 13 lines), a cost this estimate does not
 * see and {@link flatLadderFits} bounds before the ladder is emitted flat. On those families
 * and on fuzzed functions (sequences, branches, loops, early exits, `switch`, `try`, lambdas, nesting up to seven deep)
 * no function estimated under 503 failed on depth, and Lean accepted functions estimated up to 493. The estimate is a
 * calibrated heuristic, not a proof: a function it admits that Lean still rejects is the old loud elaboration error, never
 * a silent value. */
export const ELABORATION_BUDGET = 400

/** The depth check: `enabled` off is the emission before T-OUT-21 (the tests' control). */
export const elaboration = { enabled: true, budget: ELABORATION_BUDGET }

/** How far below its element a nested block starts. */
const NEST_COST = 5

/** How far below the previous rung of a flat `if … / else if …` chain each `else if` sits: Lean reads `else if c then …`
 * as `else` holding `if c then …`, so a rung is a nested block (5) under an `if` (1). */
const ELSE_IF_STEP = 6

/** How far below a `match` its k-th arm sits, per arm (rounded up): Lean's limit of 512 over the about 895 arms it reaches
 * when the arms are `return k` or `s = s + k; break` (T-OUT-26), so a `match` of more than about 700 arms is over the
 * budget. A flat ladder ({@link flatLadderFits}) reaches its compile budget first, from about 325 such arms. */
const MATCH_ARM_STEP = 4 / 7

/** T-OUT-26 (C10.23, D-05): Lean's compile budget for a flat ladder (T-OUT-23's `match` on the index of the rung taken,
 * which a long `switch` is too). Lean's compiler (`LCNF`) has a heartbeat limit per declaration (`maxHeartbeats`, 200000),
 * and a flat ladder's cost grows with its arms times their code: the arms sit side by side at the ladder's depth, so the
 * depth estimate admits a ladder far larger than the compiler can take (measured: a `switch` of 240 cases of 13 lines
 * each, or 690 cases of 4 lines, times out at the function, where the depth estimate is under 100).
 *
 * The cost of a ladder of `arms` (each arm's emitted block; the final `else` or `default` is the last arm) is
 * `(arms.length + LADDER_ARM_BASE) × Σ (1 + lines + LADDER_IF_WEIGHT × if-lines)` over the arms, a line being a physical
 * line of the arm's block and an if-line one that starts with `if` or `else if`. Calibrated on real Lean (4.34) with the
 * heartbeats each function took (`IO.getNumHeartbeats` around its `def`, the compiler included), on flat switches with
 * eight arm bodies (`return k`; 1, 4 and 16 assignments; 1 and 4 `if`s in a row; `if`s nested 1, 3 and 8 deep; 4 and 13
 * lines mixing them) at 20 to 850 arms, and with one to four arms of 8 to 34 nested `if`s that `return` among `return k`
 * arms (the worst family: two such arms at the end of the `match`, 246 thousand heartbeats at 400 arms). Every function
 * measured over 200000 is over the budget, and every function measured took at most 0.42 heartbeats per unit of this
 * cost, so a ladder at the budget is estimated at about 150000 heartbeats at most. A calibrated heuristic, like the
 * depth estimate: a ladder it admits that Lean still rejects is a loud error at the function, never a silent value. */
export const LADDER_COMPILE_BUDGET = 350_000

/** The cost of an arm counted for every arm (and the arms' own count added to it): the linear part of the cost. */
const LADDER_ARM_BASE = 200

/** What an `if` line weighs over a plain line (its join point). */
const LADDER_IF_WEIGHT = 2

/** The compile cost of a flat ladder whose arms' blocks are `arms` ({@link LADDER_COMPILE_BUDGET}). */
export function flatLadderCost(arms: readonly (readonly string[])[]): number {
  let weight = 0
  for (const arm of arms) {
    const lines = arm.flatMap((l) => l.split("\n")).filter((l) => l.trim() !== "")
    weight += 1 + lines.length + LADDER_IF_WEIGHT * lines.filter((l) => /^(else )?if\b/.test(l.trim())).length
  }
  return (arms.length + LADDER_ARM_BASE) * weight
}

/** Is a ladder whose arms' blocks are `arms` emitted flat? With the depth check off (the tests' control), always; with it,
 * only within {@link LADDER_COMPILE_BUDGET}. Otherwise the ladder is emitted nested, whose depth T-OUT-21's estimate
 * judges: a ladder long enough to be over the compile budget is then too deep, and its function is refused located
 * (`TSL-E500`) with the standard detail, which is exact for the emission that was judged. */
export function flatLadderFits(arms: readonly (readonly string[])[]): boolean {
  return !elaboration.enabled || flatLadderCost(arms) <= LADDER_COMPILE_BUDGET
}

/** What one element of a block adds to the depth of the elements after it. `elseFollows`: the element is an `if` whose
 * next element in the block is a plain `else` (not an `else if`). */
function elementCost(text: string, elseFollows: boolean): number {
  if (/^else\b/.test(text) || text.startsWith("|") || text.startsWith(")")) return 0
  if (/^if\b/.test(text)) return elseFollows ? 1 : 2
  // a tuple pattern: 5 as a plain `let`, 7 as a bind (no emitter writes the plain form today; measured all the same)
  if (/^let \(/.test(text)) return text.includes("←") ? 7 : 5
  if (text.includes("←")) return 2
  return 1
}

/** The estimated elaboration depth of a `do` block, `block` its elements as the statement emitter returns them (indented
 * relative to the block; an element may hold several physical lines). */
export function elaborationDepth(block: readonly string[]): number {
  const lines = block.flatMap((l) => l.split("\n")).filter((l) => l.trim() !== "")
  const indent = (l: string): number => l.length - l.trimStart().length
  let deepest = 0
  // `items`: the block is the items of a list literal (the element that holds it ends with `[`, T-OUT-23's flat chains,
  // `thunkList` in `expr.ts`): Lean elaborates a list literal as a balanced tree, so each item starts at the block's
  // base instead of after the items before it.
  const walk = (from: number, to: number, base: number, items = false): void => {
    const level = indent(lines[from]!)
    let depth = base
    // the flat chain the element belongs to: the depth of its `if` and how many `else if` rungs came so far
    let chain = { at: 0, rungs: 0 }
    // the `match` the arms (`| …` elements) belong to: its depth and how many arms came so far (arms that open the block
    // belong to a `match` its element ends with, at the block's base)
    let match = { at: base, arms: 0 }
    for (let i = from; i < to;) {
      let end = i + 1
      while (end < to && indent(lines[end]!) > level) end++
      const text = lines[i]!.trim()
      const cost = elementCost(text, end < to && /^else\b(?! if\b)/.test(lines[end]!.trim()))
      // where the element sits, and where its nested block starts
      let at = depth
      let inner = depth + cost + NEST_COST
      if (/^match\b/.test(text)) match = { at: depth, arms: 0 }
      else if (text.startsWith("|")) {
        match = { at: match.at, arms: match.arms + 1 }
        deepest = Math.max(deepest, match.at + Math.ceil(MATCH_ARM_STEP * match.arms))
      }
      if (/^if\b/.test(text)) chain = { at: depth, rungs: 0 }
      else if (/^else if\b/.test(text)) {
        chain = { at: chain.at, rungs: chain.rungs + 1 }
        at = chain.at + ELSE_IF_STEP * chain.rungs
        inner = at + 1 + NEST_COST
      } else if (/^else\b/.test(text)) {
        // one below the last rung; with no rung, that is where the `if`'s cost of 1 already put it
        at = chain.at + ELSE_IF_STEP * chain.rungs + 1
        inner = at + NEST_COST
      }
      deepest = Math.max(deepest, at)
      if (end > i + 1) walk(i + 1, end, inner, text.endsWith("["))
      depth = items ? base : depth + cost
      i = end
    }
    deepest = Math.max(deepest, depth)
  }
  if (lines.length > 0) walk(0, lines.length, 0)
  return deepest
}

/** What Lean allows by default (`maxRecDepth`). */
const DEFAULT_DEPTH = 512

/** From this nesting on, a file allows Lean more depth (T-P6-273). */
const NESTING_FROM = 64

/** The deepest nesting that a file allows for. Measured on Lean 4.34.0: a tuple of 1,000 members is built in 16 s. */
export const NESTING_LIMIT = 1100

/** The steps of Lean for one level of {@link nestingOf}, more than any form takes. */
const STEPS_PER_LEVEL = 16

/** How deep the terms and types of a Lean text nest: the open brackets at its deepest place, with the members before it in each, since a product and a
 * function type nest to the right. The elements of a list literal do not. Two fields of a structure, or two binds of a `do` block, count as one level. */
export function nestingOf(text: string): number {
  let deepest = 0
  let depth = 0
  let lines = 0
  // Per open bracket, how much it adds to the depth.
  const open: { readonly list: boolean; depth: number }[] = []
  // A text, a comment and a quoted name hold no brackets of Lean.
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\[^])*"|\/-[^]*?-\/|--[^\n]*|«[^»]*»|\n(?=\S)|\n +(?:[^\s:]+ : |let \S+ ← )|::|[()[\]{},×→]/g)) {
    const inner = open.at(-1)
    if (token === "\n") {
      open.length = 0
      depth = 0
      lines = 0
    } else if (token.startsWith("\n")) {
      lines += 1
      deepest = Math.max(deepest, lines / 2)
    } else if (token === "(" || token === "[" || token === "{") {
      open.push({ list: token === "[", depth: 1 })
      depth += 1
    } else if (token === ")" || token === "]" || token === "}") depth -= open.pop()?.depth ?? 0
    else if ((token === "×" || token === "→" || token === "::" || token === ",") && inner !== undefined && !inner.list) {
      inner.depth += 1
      depth += 1
    }
    deepest = Math.max(deepest, depth)
  }
  return deepest
}

/** `file`, a whole Lean file, with the recursion depth that its deepest text needs in the empty line after its imports; so no line moves, and a file
 * that needs none is as it was. */
export function withDepth(file: string): string {
  const nesting = nestingOf(file)
  if (!elaboration.enabled || nesting < NESTING_FROM) return file
  return file.replace(/^((?:import .*\n)+)\n/, (_, imports: string) => `${imports}set_option maxRecDepth ${DEFAULT_DEPTH + STEPS_PER_LEVEL * Math.min(Math.ceil(nesting), NESTING_LIMIT)}\n`)
}
