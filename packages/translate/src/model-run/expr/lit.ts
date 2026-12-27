import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { NAN, numberOf } from "../numbers.ts"
import type { Run } from "../run.ts"
import type { Value } from "../values.ts"

/** A literal. */

export function* evalLit(_run: Run, e: Extract<TsirExpr, { readonly k: "lit" }>): Walk<Value> {
  if (e.value === null) return e.type.k === "num" ? NAN : null
  if (typeof e.value === "object") return { k: "big", v: BigInt(e.value.bigint) }
  if (typeof e.value === "number") return numberOf(e.value)
  return e.value
}
