import type { TsirExpr, TsirField, TsirType } from "@ts-lean/tsir"
import { arg, recordTerm, tyOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { raw } from "../leandoc.ts"
import { projName } from "../names.ts"
import type { DeclarationScope } from "../scope.ts"
import { absentAt } from "../types.ts"
import { recordDecl } from "./declared-types.ts"
import { givenTags } from "./tags.ts"

/** An object literal of explicit properties. */
export function emitObject(expr: Extract<TsirExpr, { readonly k: "object" }>, ctx: DeclarationScope): Emission {
  const declared = recordDecl({ k: "ref", decl: expr.decl }, ctx)?.fields
  const emissions = expr.fields.map((f) => ({
    name: f.name,
    // The slot's flow site converts the value, an optional slot's to `Option T` (`some v`): written as it is.
    emitted: ctx.emit.expr(f.value, ctx),
  }))
  const bindings = emissions.flatMap((f) => f.emitted.bindings)
  const given = new Map(emissions.map((f) => [f.name, f]))
  const slots: readonly Pick<TsirField, "name" | "type" | "optional">[] =
    declared ?? expr.fields.map((f) => ({ name: f.name, type: f.value.type, optional: false }))
  const assigns: { name: string; value: string }[] = []
  for (const slot of slots) {
    const f = given.get(slot.name)
    if (f === undefined) {
      if (slot.optional) assigns.push({ name: projName(slot.name), value: absentAt(slot) })
      continue
    }
    assigns.push({ name: projName(slot.name), value: arg(f.emitted.doc) })
  }
  const made: TsirType = { k: "ref", decl: expr.decl }
  return { bindings: [...bindings, ...givenTags(expr.fields.map((f, i) => ({ ...f, doc: emissions[i]!.emitted.doc })), made, ctx)], doc: raw(recordTerm(assigns, tyOf(made, ctx))) }
}
