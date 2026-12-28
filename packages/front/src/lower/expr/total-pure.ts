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

/** An expression that reads and computes and calls nothing: another one before or after it gives the same value, and it may be written
 * twice. Unlike {@link isTotalPure} it may fail. */
export function isPlainRead(expr: TsirExpr): boolean {
  switch (expr.k) {
    case "num":
      return expr.args.every(isPlainRead)
    case "rel":
    case "eq":
    case "logic":
      return isPlainRead(expr.l) && isPlainRead(expr.r)
    case "not":
    case "typeTest":
      return isPlainRead(expr.arg)
    case "cond":
      return isPlainRead(expr.test) && isPlainRead(expr.then) && isPlainRead(expr.else)
    case "field":
      return isPlainRead(expr.obj)
    case "strConcat":
      return expr.parts.every(isPlainRead)
    case "assumeCast":
      return isLiteralAsItself(expr)
    case "array":
      return expr.items.every((item) => isPlainRead(item.value))
    case "object":
      return expr.fields.every((field) => isPlainRead(field.value))
    default:
      return isTotalPure(expr)
  }
}

/** A literal with an assertion that says what it is: `"c" as const`. TypeScript accepts no other literal type there. */
export const isLiteralAsItself = (expr: TsirExpr): boolean =>
  expr.k === "assumeCast" && expr.arg.k === "lit" && expr.to.k === "lit"
