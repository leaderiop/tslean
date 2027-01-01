import { pushAll } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { indentBlock } from "../emission.ts"
import { jsStringTerm } from "../print.ts"

/* Long chains are emitted flat, not one nesting level per link (T-OUT-23, T-P6-234). */

/** T-OUT-23 (C10.20, D-05): from how many operands a chain of one logical operator (or rungs an `else if` ladder,
 * `stmt.ts`) is emitted flat. Lean elaborates the nested emission one level per operand: a left-nested `||` / `&&` / `??`
 * term (`((a || b) || c)`, `match (match a with …) with …`) fails with `maximum recursion depth has been reached` at
 * about 200 operands, the bind chain of fallible operands (`let or_N ← if or_M then … else do …`) at about 250, and an
 * `else if` ladder (each `else` holding the next test and `if`) at about 65 rungs; the module fails whole. Real code is
 * far below this bound (qadi's longest `||` chain is 3, its longest ladder 4), so every chain under it keeps the nested
 * emission byte for byte. */
export const FLAT_CHAIN_MIN = 8

/** The flat emission of long chains and ladders: `enabled` off is the nested emission before T-OUT-23 (the tests' control). */
export const flatChains = { enabled: true }

/** Does a binding line write a local (an assignment, a backward call's write-back, `xs := xs.push …`)? Such lines must
 * stay in the enclosing `do` block, where the local is `let mut`: in a thunk ({@link thunkList}) Lean rejects them. The
 * test is on the text and conservative: any line that starts `<place> := ` (a `let` has its name after the keyword, an arm
 * starts with `|`, a named argument with `(`). */
export function writesLocal(lines: readonly string[]): boolean {
  return lines.some((line) => line.split("\n").some((l) => /^\s*[^\s|(]+ := /.test(l)))
}

/** A flat chain's evaluation: `head [thunk, …]`, one `fun (_ : Unit) => do` per item, its bindings, then `pure <value>`.
 * The list is an argument of a core combinator that runs the thunks left to right and stops at the first decisive one
 * (`List.anyM`, `List.allM`, `List.findSomeM?`), so each item runs exactly when the nested emission would have run it.
 * Lean elaborates a list literal of any length as a balanced tree, so the depth no longer grows with the items; the
 * depth estimate (`elaborationDepth`, `funs.ts`) reads the items of a line ending in `[` side by side. */
export function thunkList(head: string, items: readonly { readonly bindings: readonly string[]; readonly value: string }[]): readonly string[] {
  const lines = [`${head} [`]
  items.forEach((item, i) => {
    lines.push("    fun (_ : Unit) => do")
    pushAll(lines, indentBlock([...item.bindings, `pure ${item.value}${i === items.length - 1 ? "]" : ","}`], 6))
  })
  return lines
}

/** T-P6-234: how many operands of an associative operator ({@link joined}) are nested to the left before the term is split. Lean
 * elaborates one level per nested operand and fails at 250 to 300 of them. Few source terms have as many as this, and those with
 * fewer keep the text they had. */
export const JOIN_RUN = 32

/** The terms `items`, at least one, joined in order by the associative operator `join`. More than {@link JOIN_RUN} are split in
 * halves, so the depth of the term grows with the logarithm of their number; `run` writes a part that is not split. */
function joined<T>(items: readonly T[], join: (left: T, right: T) => T, run: (items: readonly T[]) => T): T {
  if (items.length <= JOIN_RUN) return run(items)
  const half = Math.ceil(items.length / 2)
  return join(joined(items.slice(0, half), join, run), joined(items.slice(half), join, run))
}

/** The parts of a concatenation. One that starts with a concatenation (`a + b + c`) takes its parts for its own, which gives the
 * same term and one list for {@link joined} to split. */
export function concatenated(expr: Extract<TsirExpr, { readonly k: "strConcat" }>): readonly TsirExpr[] {
  // From the last parts to the first. A template has any number of parts: they are never the arguments of one call.
  const groups: (readonly TsirExpr[])[] = []
  let e = expr
  for (;;) {
    const first = e.parts[0]
    if (first?.k !== "strConcat") return [...groups, e.parts].reverse().flat()
    groups.push(e.parts.slice(1))
    e = first
  }
}

/** The texts `parts`, at least one, joined by `append` in the order in which the concatenation of them is emitted. The reference run
 * counts the copies by it (`model-run/expr/str-concat.ts`). */
export function inAppendOrder<T>(parts: readonly T[], append: (left: T, right: T) => T): T {
  const nested = (items: readonly T[]): T => items.reduce((l, r) => append(l, r))
  return flatChains.enabled ? joined(parts, append, nested) : nested(parts)
}

/** The concatenation of the texts `parts`; `cut`: in pieces, each a function of its own (`literal-size.ts#crowdedParts`, T-P6-820). */
export function appended(parts: readonly string[], cut = false): string {
  if (parts.length === 0) return jsStringTerm("")
  if (!cut || !flatChains.enabled) return inAppendOrder(parts, append)
  if (parts.length <= PARTS_PIECE) return `(TsLean.piece fun _ => ${inAppendOrder(parts, append)})`
  const half = Math.ceil(parts.length / 2)
  return append(appended(parts.slice(0, half), true), appended(parts.slice(half), true))
}

const append = (left: string, right: string): string => `(TsLean.JsString.append ${left} ${right})`

/** The most parts of a concatenation in one piece. */
const PARTS_PIECE = 256

/** Does one of `tests`, at least one, hold? As halves of more than {@link JOIN_RUN}, whose runs are lists: Lean's compiler makes a
 * branch of each `||`, and does not finish 2000 of them. */
export function someHolds(tests: readonly string[]): string {
  if (!flatChains.enabled || tests.length <= JOIN_RUN) return tests.join(" || ")
  return joined(tests, (l, r) => `(${l} || ${r})`, (items) => `(_root_.List.or [${items.join(", ")}])`)
}
