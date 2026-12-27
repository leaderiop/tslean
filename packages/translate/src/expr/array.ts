import { pushAll } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { raw } from "../leandoc.ts"
import type { DeclarationScope } from "../scope.ts"
import { tupleOf } from "./declared-types.ts"
import { arg, render, tyOf } from "./emission.ts"
import type { Emission } from "./emission.ts"
import { emitExpr } from "./emit.ts"
import { emitTupleLiteral } from "./tuple.ts"

/** An array literal. */
export function emitArray(expr: Extract<TsirExpr, { readonly k: "array" }>, ctx: DeclarationScope): Emission {
  if (tupleOf(expr.type, ctx) !== undefined) return emitTupleLiteral(expr, ctx)
  const bindings: string[] = []
  const segments: string[] = []
  let run: string[] = []
  const flush = (): void => {
    segments.push(`(TsLean.List.ofArray [${run.join(", ")}])`)
    run = []
  }
  for (const item of expr.items) {
    const e = emitExpr(item.value, ctx, { listed: item.k === "spread" })
    pushAll(bindings, e.bindings)
    if (item.k === "spread") {
      if (run.length > 0) flush()
      segments.push(arg(e.doc))
    } else {
      run.push(render(e.doc))
    }
  }
  // C03.44 (T-BLT-35): an empty literal `[]` names no element type, and a typed local (`const xs: T[] = []`) gives
  // Lean none to unify with (its `let` carries no ascription): the empty list carries the Lean type of the literal.
  if (expr.items.length === 0) return { bindings, doc: raw(`(TsLean.List.ofArray [] : ${tyOf(expr.type, ctx)})`) }
  if (run.length > 0 || segments.length === 0) flush()
  return { bindings, doc: raw(segments.length === 1 ? segments[0]! : `(${segments.join(" ++ ")})`) }
}
