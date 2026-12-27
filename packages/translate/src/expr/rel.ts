import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { ident, raw } from "../leandoc.ts"
import { TranslatorRefusal } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { memberTagOf, memberTags, typeofCtorName, typeofUnionOf } from "../typeof-unions.ts"
import type { TypeofUnionDecl } from "../typeof-unions.ts"
import { comparedType } from "./declared-types.ts"
import { arg, bindMonadic, declsOf } from "./emission.ts"
import type { Emission } from "./emission.ts"
import { emitExpr } from "./emit.ts"

/* `<`, `<=`, `>` and `>=` (ECMA-262 §7.2.13). */

/** `<`, `<=`, `>`, `>=` on operands that are not both numbers (T-P6-20, `tsir/0.13`), ECMA-262 IsLessThan (§7.2.13):
 *
 * - two strings (a `string`, a string literal, a string enum: one carrier, `JsString`) are the pure code-unit order
 *   `TsLean.JsString.<op>` (step 3);
 * - otherwise each operand becomes a `TsLean.JsStrNum`, a string or a number: a string or a number by its constructor, a
 *   union of string and number members (T-P6-08) by a `match` on its constructors, so the match on the two kinds is
 *   `TsLean.JsStrNum.<op>`'s own definition (two strings by code units, otherwise ToNumeric of both, StringToNumber for
 *   a string, then the number order, NaN false). It can fail like `Number(s)` and the `num` comparisons (a value the
 *   number model erases), so it is one monadic binding.
 *
 * The operands are emitted left to right; a `rel` holds no other operand (the front refuses it, TSL-E212), so any other
 * kind here is an internal refusal. */
export function emitRel(expr: Extract<TsirExpr, { readonly k: "rel" }>, ctx: DeclarationScope): Emission {
  const l = emitExpr(expr.l, ctx)
  const r = emitExpr(expr.r, ctx)
  const bindings = [...l.bindings, ...r.bindings]
  const decls = declsOf(ctx)
  const lt = comparedType(expr.l, ctx)
  const rt = comparedType(expr.r, ctx)
  const lUnion = typeofUnionOf(lt, decls)
  const rUnion = typeofUnionOf(rt, decls)
  const lTag = lUnion === undefined ? memberTagOf(lt, decls) : undefined
  const rTag = rUnion === undefined ? memberTagOf(rt, decls) : undefined
  if (lTag === "string" && rTag === "string") return { bindings, doc: raw(`(TsLean.JsString.${expr.op} ${arg(l.doc)} ${arg(r.doc)})`) }
  /** The `JsStrNum` term of one operand. */
  const operand = (term: string, union: TypeofUnionDecl | undefined, tag: string | undefined, type: TsirType): string => {
    if (union !== undefined) {
      const x = ctx.names.fresh("relx")
      const arms = memberTags(union, decls).map((member) => {
        if (member !== "string" && member !== "number") throw new TranslatorRefusal("TSL-E500", `a relational comparison of a union with a \`${member}\` member has no emission (only string and number members are compared)`)
        return `| ${typeofCtorName(ctx.lean, union, member)} ${x} => TsLean.JsStrNum.${member === "string" ? "str" : "num"} ${x}`
      })
      return `(match ${term} with ${arms.join(" ")})`
    }
    if (tag === "string") return `(TsLean.JsStrNum.str ${term})`
    if (tag === "number") return `(TsLean.JsStrNum.num ${term})`
    throw new TranslatorRefusal("TSL-E500", `a relational comparison of a \`${type.k}\` operand has no emission (only strings, numbers and unions of them are compared)`)
  }
  const call = `TsLean.JsStrNum.${expr.op} ${operand(arg(l.doc), lUnion, lTag, lt)} ${operand(arg(r.doc), rUnion, rTag, rt)}`
  const bound = bindMonadic("rel", call, ctx)
  return { bindings: [...bindings, bound.binding], doc: ident(bound.name) }
}
