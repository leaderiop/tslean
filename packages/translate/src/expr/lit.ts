import type { TsirExpr } from "@ts-lean/tsir"
import { numLit, pure } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { ident, raw } from "../leandoc.ts"
import { literalTerm } from "../model-run.ts"
import type { DeclarationScope } from "../scope.ts"

/** A literal. */
export function emitLit(expr: Extract<TsirExpr, { readonly k: "lit" }>, ctx: DeclarationScope): Emission {
  if (expr.value === null) return pure(expr.type.k === "num" ? ident("TsLean.JsNum.nan") : raw("()"))
  if (typeof expr.value === "object" && "bigint" in expr.value) return pure(raw(`(${expr.value.bigint} : Int)`))
  if (typeof expr.value === "number") return pure(numLit(expr.value))
  if (typeof expr.value === "boolean") return pure(ident(expr.value ? "true" : "false"))
  return pure(raw(literalTerm(expr.value, ctx.program)))
}
