import type { TsirExpr } from "@ts-lean/tsir"
import { pure } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { ident, raw } from "../leandoc.ts"
import type { DeclarationScope } from "../scope.ts"
import { moduleFunctionSig } from "./declared-types.ts"
import { narrow } from "./narrowing.ts"

/** A read of a local, a parameter, a constant or a function of the program. */
export function emitVar(expr: Extract<TsirExpr, { readonly k: "var" }>, ctx: DeclarationScope): Emission {
  const name = ctx.lean.local(String(expr.ref))
  if (name === ctx.lean.specResult) return pure(ident(ctx.lean.specResult))
  // A module function of no parameter is a `def` with no binder (a
  // `JsResult` value); as a function VALUE it is the thunk `Unit → …`
  // every other function of no parameter is (T-P2-38).
  const ref = String(expr.ref)
  if (expr.type.k === "fn" && expr.type.params.length === 0 && moduleFunctionSig(ref, ctx)?.params.length === 0) {
    return pure(raw(`(fun () => ${ctx.lean.ref(ref)})`))
  }
  return narrow(ref, expr.type, ctx) ?? pure(raw(ctx.lean.ref(ref)))
}
