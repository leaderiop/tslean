import { writtenVariant } from "@ts-lean/tsir"
import type { ObjectSource, TsirExpr, TsirType, Walk } from "@ts-lean/tsir"
import { made } from "../claims.ts"
import { DEFER_DEPTH } from "../costs.ts"
import { ev } from "../evaluation.ts"
import { unionOf } from "../../unions.ts"
import type { Run } from "../run.ts"
import { Undecided } from "../stops.ts"
import { isNil, isRec } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** A record made of several. */

export function* evalSpreadMerge(run: Run, e: Extract<TsirExpr, { readonly k: "spreadMerge" }>, scope: Scope, fr: Frame): Walk<Value> {
  const f = new Map<string, Value>()
  /** The sources that are taken, which name the variant where the merge makes a tagged union (T-P6-346). */
  const taken: ObjectSource[] = []
  const apply = function* (sources: readonly ObjectSource[]): Walk<void> {
    for (const source of sources) {
      if (source.k !== "when") taken.push(source)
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
  const decls = run.program.facts.types
  const union = unionOf(e.type, decls)
  const variant = union === undefined ? undefined : writtenVariant(taken, union, decls)
  if (union !== undefined && variant === undefined) throw new Undecided("a merge at a tagged union whose sources do not fix the tag")
  return made(run, { k: "rec", f }, variant === undefined ? e.type : ({ k: "ref", decl: variant.record } as TsirType), e)
}
