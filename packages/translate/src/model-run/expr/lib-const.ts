import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { builtinConstant } from "@ts-lean/tsir/builtins"
import { numberOf } from "../numbers.ts"
import type { Run } from "../run.ts"
import { Undecided } from "../stops.ts"
import type { Value } from "../values.ts"

/** A constant of the library. */

export function* evalLibConst(_run: Run, e: Extract<TsirExpr, { readonly k: "libConst" }>): Walk<Value> {
  const constant = builtinConstant(e.model)
  if (constant === undefined) throw new Undecided(`the library constant \`${e.model}\``)
  return constant.value === "undefined" ? undefined : numberOf(constant.value)
}
