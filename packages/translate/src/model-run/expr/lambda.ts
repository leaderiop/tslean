import type { TsirExpr, Walk } from "@ts-lean/tsir"
import type { Run } from "../run.ts"
import type { Scope, Value } from "../values.ts"

/** A function value. */

export function* evalLambda(_run: Run, e: Extract<TsirExpr, { readonly k: "lambda" }>, scope: Scope): Walk<Value> {
  return { k: "fn", params: e.params, body: e.body, scope, result: e.type.k === "fn" ? e.type.result : undefined }
}
