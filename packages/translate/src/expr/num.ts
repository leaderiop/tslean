import type { TsirExpr } from "@ts-lean/tsir"
import { arg, bindMonadic } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { ident, raw } from "../leandoc.ts"
import type { DeclarationScope } from "../scope.ts"
import { emitArgs } from "./arguments.ts"
import { NUM_OP_TABLE } from "./fallible.ts"

/** A numeric operation: a call of its `TsLean.JsNum` function ({@link NUM_OP_TABLE}). */
export function emitNum(expr: Extract<TsirExpr, { readonly k: "num" }>, ctx: DeclarationScope): Emission {
  const fn = NUM_OP_TABLE[expr.op]
  if (fn === undefined) throw new Error(`ts-lean internal error: NumOp ${expr.op} has no TsLean.JsNum mapping (every NumOp of the TSIR schema has a NUM_OP_TABLE row)`)
  const { bindings, argDocs } = emitArgs(expr.args, ctx)
  const bound = bindMonadic(expr.op, [fn, ...argDocs.map(arg)].join(" "), ctx)
  const value = expr.op === "ne" ? raw(`(!${bound.name})`) : ident(bound.name)
  return { bindings: [...bindings, bound.binding], doc: value }
}
