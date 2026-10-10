import type { SourceSpan } from "@ts-lean/tsir"
import { spanOf } from "./span.ts"
import type { Node, SourceFile } from "./tsapi.ts"

/**
 * The deepest syntactic nesting the front reads (T-CHK-16, C09.14; `TSL-E006`).
 *
 * Every pass over a program recurses on its syntax: the trust scan, the lowering, the ownership analyses, the
 * translator and the SMT encoder walk a parenthesised expression, a call chain (`a.b().c()…`), a left-nested sum, a
 * nested array, object or function literal, an `else if` ladder, a nested generic type, one frame group per level. A
 * source nested a few hundred levels deep overflows the JavaScript stack (a `RangeError` that also leaves the native
 * checker's request channel half read, so the NEXT call fails with a decoding error), and the native checker itself
 * takes cubic time on such a source (a 200-deep nested array literal takes seconds, a 400-deep one minutes). A crash is
 * not a refusal, so the loader measures the nesting of every project source BEFORE the checker or any pass runs and
 * refuses the project at the first node past the bound. The deepest file of the qadi core nests 44 levels and the
 * deepest of this repository's packages 36; a generated ladder of 80 `else if` branches (about 250 levels) is still read.
 */
export const MAX_SYNTAX_DEPTH = 256

export interface TooDeep {
  readonly span: SourceSpan
  /** The depth of that node (`MAX_SYNTAX_DEPTH + 1`: the walk stops at the first level past the bound). */
  readonly depth: number
}

/** The first node (in source order) of `file` nested deeper than `MAX_SYNTAX_DEPTH` levels below the file node, or
 *  `undefined`. Iterative on purpose: it runs on exactly the inputs that overflow a recursive walk. A branch that
 *  passes the bound is not descended further, so the cost is linear in the nodes within the bound. */
export function firstTooDeep(file: SourceFile, repoRoot: string): TooDeep | undefined {
  // Pre-order, children in source order: the stack holds the next siblings to visit, last pushed first.
  const stack: Array<{ readonly node: Node; readonly depth: number }> = []
  const children = (parent: Node, depth: number): void => {
    const batch: Node[] = []
    parent.forEachChild((child) => {
      batch.push(child)
    })
    for (let i = batch.length - 1; i >= 0; i--) stack.push({ node: batch[i]!, depth })
  }
  children(file, 1)
  while (stack.length > 0) {
    const { node, depth } = stack.pop()!
    if (depth > MAX_SYNTAX_DEPTH) return { span: spanOf(node, file, repoRoot), depth }
    children(node, depth + 1)
  }
  return undefined
}
