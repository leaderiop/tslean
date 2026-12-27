import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { made } from "../claims.ts"
import { DEFER_DEPTH } from "../costs.ts"
import { ev } from "../evaluation.ts"
import type { Run } from "../run.ts"
import { Undecided } from "../stops.ts"
import { isNil, isRec } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** A record made of several. */

export function* evalSpreadMerge(run: Run, e: Extract<TsirExpr, { readonly k: "spreadMerge" }>, scope: Scope, fr: Frame): Walk<Value> {
  const f = new Map<string, Value>()
  const apply = function* (sources: readonly (typeof e.sources)[number][]): Walk<void> {
    for (const source of sources) {
      if (source.k === "props") for (const field of source.fields) f.set(field.name, yield* ev(run, field.value, scope, fr))
      else if (source.k === "spread") {
        const v = yield* ev(run, source.value, scope, fr, { lands: false })
        if (isNil(v)) continue
        if (!isRec(v)) throw new Undecided("a spread of a value that is not a record")
        for (const [k, x] of v.f) f.set(k, x)
      } else yield* apply(run.test(yield* ev(run, source.test, scope, fr, { held: true })) ? source.then : source.else)
    }
  }
  yield* apply(e.sources)
  run.defer(DEFER_DEPTH)
  return made(run, { k: "rec", f }, e.type, e)
}
