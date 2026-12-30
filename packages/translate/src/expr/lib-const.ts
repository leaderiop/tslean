import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { builtinConstant } from "@ts-lean/tsir/builtins"
import { numLit, pure } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { ident, raw } from "../leandoc.ts"
import type { LeanDoc } from "../leandoc.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { isOptionType } from "../types.ts"

/** A constant of the library, `undefined` included. */
export function emitLibConst(expr: Extract<TsirExpr, { readonly k: "libConst" }>, ctx: DeclarationScope): Emission {
  const constant = builtinConstant(expr.model)
  if (constant?.value === "undefined") return pure(undefinedDoc(expr.type))
  // A numeric constant is the JsNum of its value, exactly as the literal
  // would be (EL-COMP-006 §1: NaN and the infinities are their own rows, a
  // safe integer is `int`, a non-integer is the `frac` of its value).
  if (constant === undefined) return refuse("TSL-E500", `the library constant \`${expr.model}\` has no facade row`)
  return pure(numLit(constant.value))
}

/** The value of `undefined` at a type position. */
function undefinedDoc(type: TsirType): LeanDoc {
  return isOptionType(type) ? ident("none") : raw("()")
}
