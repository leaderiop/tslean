import { unaliased } from "@ts-lean/tsir"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { declsOf } from "./emission.ts"
import { returnsOf } from "./open-functions.ts"
import type { DeclarationScope } from "./scope.ts"
import { isNilType, isOptionType } from "./types.ts"

/** The values whose emitted text names no payload type, as they hold only nils. `stmt.ts` asks at a `let`, and `expr/lib-call.ts` where a call makes
 * a map or a string-keyed plain object. */

/** Whether a value of type `from`, landed at `to` by its conversion (`convert.ts`), leaves a payload type of `to` to
 * unification: a nil becomes a bare `none` (or a nil of `TsLean.Nilable`), which names no payload, also inside an option,
 * an array or the result of a function. A record or a union names its own fields' types. (The front-end refuses an alias
 * that is recursive through these types alone, so the walk ends.) */
function opensPayload(from: TsirType, to: TsirType, ctx: DeclarationScope): boolean {
  const src = unaliased(from, declsOf(ctx))
  const dst = unaliased(to, declsOf(ctx))
  if (dst.k === "option") return isNilType(src) || opensPayload(src.k === "option" ? src.some : src, dst.some, ctx)
  if (src.k === "array" && dst.k === "array") return opensPayload(src.elem, dst.elem, ctx)
  return src.k === "fn" && dst.k === "fn" && opensPayload(src.result, dst.result, ctx)
}

/** Whether the emitted value of `expr`, landed at `to`, holds only nils where `to` has a payload type, so that nothing in it
 * names that type (T-P6-156, T-P6-163): a nil, an array whose every item is such a value, a conditional whose two branches
 * are, a function that returns nothing else. One value of a known type fixes them all. */
export function holdsOnlyNils(expr: TsirExpr, to: TsirType, ctx: DeclarationScope): boolean {
  if (opensPayload(expr.type, to, ctx)) return true
  const type = unaliased(expr.type, declsOf(ctx))
  switch (expr.k) {
    case "array":
      // The members of a tuple each have a type of their own: one that is open leaves the tuple open.
      if (type.k === "tuple") return expr.items.some((item, i) => holdsOnlyNils(item.value, type.elems[i]!, ctx))
      // An empty literal carries its own type (T-BLT-35).
      return type.k === "array" && expr.items.length > 0 && expr.items.every((item) => holdsOnlyNils(item.value, item.k === "spread" ? type : type.elem, ctx))
    case "cond":
      return holdsOnlyNils(expr.then, type, ctx) && holdsOnlyNils(expr.else, type, ctx)
    case "assumeCast":
      return holdsOnlyNils(expr.arg, expr.to, ctx)
    case "lambda": {
      if (type.k !== "fn") return false
      const result = type.result
      if (!Array.isArray(expr.body)) return holdsOnlyNils(expr.body as TsirExpr, result, ctx)
      // A body with no `return` gives no value at an option: it only throws, or its result is `void`. The end of a body that
      // has one gives a bare nil there too ({@link unreachableEnd}).
      const returns = returnsOf(expr.body as readonly TsirStmt[])
      return returns.length > 0 && returns.every((s) => (s.value === null ? isOptionType(result) : holdsOnlyNils(s.value, result, ctx)))
    }
    default:
      return false
  }
}
