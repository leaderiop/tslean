import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { made } from "../claims.ts"
import { ev } from "../evaluation.ts"
import type { Run } from "../run.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** An object literal. */

export function* evalObject(run: Run, e: Extract<TsirExpr, { readonly k: "object" }>, scope: Scope, fr: Frame): Walk<Value> {
  const f = new Map<string, Value>()
  for (const field of e.fields) f.set(field.name, yield* ev(run, field.value, scope, fr))
  run.defer(1)
  return made(run, { k: "rec", f }, { k: "ref", decl: e.decl }, e)
}
