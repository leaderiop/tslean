import { recordOf } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { raw } from "../leandoc.ts"
import { projName } from "../names.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { fieldNames, tupleOf } from "./declared-types.ts"
import { arg, declsOf, recordTerm, tyOf } from "./emission.ts"
import type { Emission } from "./emission.ts"
import { emitExpr } from "./emit.ts"
import { requireField, storedRecord } from "./held.ts"
import { checkedTags, givenTags } from "./tags.ts"

/** An object literal `{ ...base, f: v }`. */
export function emitSpreadUpdate(expr: Extract<TsirExpr, { readonly k: "spreadUpdate" }>, ctx: DeclarationScope): Emission {
  if (tupleOf(expr.base.type, ctx) !== undefined) return refuse("TSL-E500", "the spread of a tuple into an object literal has no emission (a tuple is a product, not a record)")
  // Each field the literal does not give is read from the base, and so is the tag of a variant, which its Lean record leaves out.
  const kept = [...fieldNames(expr.type, ctx)].filter((name) => !expr.fields.some((given) => given.name === name))
  for (const name of kept) requireField(expr.base, name, ctx)
  const base = checkedTags(emitExpr(expr.base, ctx, { lands: false }), storedRecord(expr.base, ctx), expr.type, kept, ctx)
  const emissions = expr.fields.map((f) => ({ name: f.name, emitted: emitExpr(f.value, ctx) }))
  const checks = givenTags(expr.fields.map((f, i) => ({ ...f, doc: emissions[i]!.emitted.doc })), expr.type, ctx)
  const bindings = [...base.bindings, ...emissions.flatMap((f) => f.emitted.bindings), ...checks]
  // The tag a literal gives a variant is its constructor's, not a field of its Lean record.
  const fields = recordOf(expr.type, declsOf(ctx))?.fields
  const withFields = emissions.filter((f) => fields?.some((own) => own.name === f.name) !== false).map((f) => ({ name: projName(f.name), value: arg(f.emitted.doc) }))
  // Lean structure update `{ base with f := v }`: every unlisted field of the base is kept.
  return { bindings, doc: raw(recordTerm(withFields, tyOf(expr.type, ctx), arg(base.doc))) }
}
