import { recordOf, unaliased } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { arg, declsOf, recordTerm, tyOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { raw } from "../leandoc.ts"
import { projName } from "../names.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { fieldNames, tupleOf } from "./declared-types.ts"
import { spreadReadAt } from "../convert.ts"
import { unionOf } from "../unions.ts"
import { requireField, storedRecord } from "./held.ts"
import { checkedTags, givenTags, spreadField, spreadSource } from "./tags.ts"

/** An object literal `{ ...base, f: v }`. */
export function emitSpreadUpdate(expr: Extract<TsirExpr, { readonly k: "spreadUpdate" }>, ctx: DeclarationScope): Emission {
  if (tupleOf(expr.base.type, ctx) !== undefined) return refuse("TSL-E500", "the spread of a tuple into an object literal has no emission (a tuple is a product, not a record)")
  const union = unionOf(unaliased(expr.base.type, declsOf(ctx)), declsOf(ctx))
  if (union !== undefined) {
    // A copy is the value. Its variant is not known here, so no field of it can be replaced.
    if (expr.fields.length === 0 && unionOf(unaliased(expr.type, declsOf(ctx)), declsOf(ctx)) === union) return ctx.emit.expr(expr.base, ctx, { lands: false })
    return refuse("TSL-E500", `the spread of a value of the union \`${union.name}\` beside other properties has no emission: test its \`${union.tagField}\` first, and spread the variant`)
  }
  // A value that may be `false` is no structure of Lean (T-P6-790).
  if (recordOf(expr.base.type, declsOf(ctx)) === undefined) return refuse("TSL-E500", "the spread of a value that may be no record has no emission: write the test in the spread, `...(c ? x : {})`")
  const spread = spreadSource(expr.base, (name) => expr.fields.some((given) => given.name === name), ctx)
  // Each field the literal does not give is read from the base, and so is a constant, which its Lean record leaves out.
  const kept = [...fieldNames(expr.type, ctx)].filter((name) => !expr.fields.some((given) => given.name === name))
  for (const name of kept) requireField(spread, name, ctx)
  const base = checkedTags(ctx.emit.expr(spread, ctx, { lands: false }), storedRecord(spread, ctx), expr.type, kept, ctx)
  const emissions = expr.fields.map((f) => ({ name: f.name, emitted: ctx.emit.expr(f.value, ctx) }))
  const checks = givenTags(expr.fields.map((f, i) => ({ ...f, doc: emissions[i]!.emitted.doc })), expr.type, ctx)
  const bindings = [...base.bindings, ...emissions.flatMap((f) => f.emitted.bindings), ...checks]
  // The tag a literal gives a variant is its constructor's, not a field of its Lean record.
  const fields = recordOf(expr.type, declsOf(ctx))?.fields
  const withFields = emissions.filter((f) => fields?.some((own) => own.name === f.name) !== false).map((f) => ({ name: projName(f.name), value: arg(f.emitted.doc) }))
  // A constant of the base is no field of its Lean value: a record that has the field is given it (T-P6-341).
  const own = recordOf(spread.type, declsOf(ctx))?.fields
  for (const slot of fields?.filter((f) => kept.includes(f.name) && own?.some((held) => held.name === f.name) !== true) ?? []) {
    const given = spreadField(spread, slot.name, ctx)
    if (given !== undefined) withFields.push({ name: projName(slot.name), value: spreadReadAt(given.read(arg(base.doc)), given.field, slot, ctx) })
  }
  // Lean structure update `{ base with f := v }`: every unlisted field of the base is kept.
  return { bindings, doc: raw(recordTerm(withFields, tyOf(expr.type, ctx), arg(base.doc))) }
}
