import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { made } from "../claims.ts"
import { ev } from "../evaluation.ts"
import type { Run } from "../run.ts"
import { Undecided } from "../stops.ts"
import { isRec } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** A record with some of its fields given. */

export function* evalSpreadUpdate(run: Run, e: Extract<TsirExpr, { readonly k: "spreadUpdate" }>, scope: Scope, fr: Frame): Walk<Value> {
  const base = yield* ev(run, e.base, scope, fr, { lands: false })
  if (!isRec(base)) throw new Undecided("a spread of a value that is not a record")
  const f = new Map(base.f)
  for (const field of e.fields) f.set(field.name, yield* ev(run, field.value, scope, fr))
  run.defer(1)
  return made(run, { k: "rec", f }, e.type, e)
}
