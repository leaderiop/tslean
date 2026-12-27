import type { TsirExpr } from "@ts-lean/tsir"

/* Expressions that can be evaluated early, late or not at all. */

/** Expressions that cannot fail and have no effect, so evaluating them before
 * or after a spread source is unobservable. */
export function isTotalPure(expr: TsirExpr): boolean {
  switch (expr.k) {
    case "lit":
    case "libConst":
    case "var":
      return true
    case "field":
      return isTotalPure(expr.obj)
    case "not":
      return isTotalPure(expr.arg)
    case "eq":
    case "logic":
      return isTotalPure(expr.l) && isTotalPure(expr.r)
    case "cond":
      return isTotalPure(expr.test) && isTotalPure(expr.then) && isTotalPure(expr.else)
    case "strConcat":
      return expr.parts.every(isTotalPure)
    default:
      return false
  }
}
