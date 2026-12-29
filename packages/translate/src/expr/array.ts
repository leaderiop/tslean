import { pushAll } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { arg, render, tyOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { raw } from "../leandoc.ts"
import { listItem, listTerm } from "../literal-size.ts"
import type { ListItem } from "../literal-size.ts"
import type { DeclarationScope } from "../scope.ts"
import { tupleOf } from "./declared-types.ts"
import { emitTupleLiteral } from "./tuple.ts"

/** An array literal. */
export function emitArray(expr: Extract<TsirExpr, { readonly k: "array" }>, ctx: DeclarationScope): Emission {
  if (tupleOf(expr.type, ctx) !== undefined) return emitTupleLiteral(expr, ctx)
  const bindings: string[] = []
  const items: ListItem[] = []
  for (const item of expr.items) {
    const spread = item.k === "spread"
    const e = ctx.emit.expr(item.value, ctx, { listed: spread })
    pushAll(bindings, e.bindings)
    items.push(listItem(item.value, spread ? arg(e.doc) : render(e.doc), spread))
  }
  // C03.44 (T-BLT-35): an empty literal `[]` names no element type, and a typed local (`const xs: T[] = []`) gives
  // Lean none to unify with (its `let` carries no ascription): the empty list carries the Lean type of the literal.
  if (expr.items.length === 0) return { bindings, doc: raw(`(TsLean.List.ofArray [] : ${tyOf(expr.type, ctx)})`) }
  return { bindings, doc: raw(listTerm(items, ctx.cutsLists)) }
}
