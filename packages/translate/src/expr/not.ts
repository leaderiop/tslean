import type { TsirExpr } from "@ts-lean/tsir"
import { arg } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { raw } from "../leandoc.ts"
import type { DeclarationScope } from "../scope.ts"
import { emitTest } from "./conditions.ts"

/** `!a`. */
export function emitNot(expr: Extract<TsirExpr, { readonly k: "not" }>, ctx: DeclarationScope): Emission {
  // `!a` reads `a` only for its truthiness: a condition (T-P6-50).
  const inner = emitTest(expr.arg, ctx)
  return { bindings: inner.bindings, doc: raw(`(!${arg(inner.doc)})`) }
}
