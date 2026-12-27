import { typeTable } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import type { Node } from "../../tsapi.ts"
import { declarations } from "../../types.ts"
import type { LowerContext } from "../context.ts"
import { typeAt } from "./lowered.ts"
import type { TypeAt } from "./lowered.ts"

/* Equalities: the loose ones that agree with the strict ones, and the comparisons that test a type. */

/** The TSL-E200 detail: the loose equalities that stay refused (T-P6-68). */
export const LOOSE_EQUALITY_REFUSAL = "loose equality whose operands are not both of one primitive type (`number`, `string` or `boolean`, literals included) coerces (ECMA-262 §7.2.14 steps 2-14): use `===` / `!==`"

/** The primitive a loose-equality operand's mapped checker type is, or `undefined` for any other type (a union of
 * several primitives, an option, `null`, `undefined`, `bigint`, an object, `unknown`) or a refusal. A literal counts as
 * its primitive (the mapper inlines an alias of a primitive or a literal); a reference to an `enum` declaration (a union
 * of string literals, a string enum: the mapper admits no other enum, TSL-E114) is a string. */
function loosePrimitiveOf(ctx: LowerContext, typed: TypeAt): "num" | "str" | "bool" | undefined {
  if (!("type" in typed)) return undefined
  const type = typed.type
  if (type.k === "ref") {
    const resolved = typeTable(declarations(ctx.types)).resolve(type)
    return resolved.k === "decl" && resolved.decl.k === "enum" ? "str" : undefined
  }
  if (type.k === "num" || type.k === "str" || type.k === "bool") return type.k
  if (type.k !== "lit") return undefined
  return typeof type.value === "number" ? "num" : typeof type.value === "string" ? "str" : "bool"
}

/** T-P6-68: `a == b` / `a != b` whose operands' mapped checker types are one primitive type. ECMA-262 §7.2.14
 * IsLooselyEqual step 1: when `Type(x)` is `Type(y)` it is IsStrictlyEqual(x, y), so no coercion runs and the operator
 * lowers as its strict counterpart. Decided on the checker types, never on spelling. */
export function sameTypeLooseEquality(ctx: LowerContext, left: Node, right: Node): boolean {
  const l = loosePrimitiveOf(ctx, typeAt(ctx, left))
  return l !== undefined && l === loosePrimitiveOf(ctx, typeAt(ctx, right))
}

/** `typeof x === "number"` and `x._tag === "…"` become typeTest nodes;
 * negated comparisons wrap the test in `not`. */
export function typeTestFromComparison(
  l: TsirExpr,
  r: TsirExpr,
  negate: boolean,
): TsirExpr | undefined {
  const literalText = (expr: TsirExpr): string | undefined =>
    expr.k === "lit" && typeof expr.value === "string" ? expr.value : undefined

  if (l.k === "typeTest" && l.op === "typeof" && r.k === "lit" && typeof r.value === "string") {
    const test: TsirExpr = { k: "typeTest", op: "typeof", arg: l.arg, value: r.value, type: { k: "bool" }, span: r.span }
    return negate ? { k: "not", arg: test, type: { k: "bool" }, span: r.span } : test
  }
  if (r.k === "typeTest" && r.op === "typeof" && l.k === "lit" && typeof l.value === "string") {
    const test: TsirExpr = { k: "typeTest", op: "typeof", arg: r.arg, value: l.value, type: { k: "bool" }, span: l.span }
    return negate ? { k: "not", arg: test, type: { k: "bool" }, span: l.span } : test
  }
  const tagOf = (expr: TsirExpr): TsirExpr | undefined =>
    expr.k === "field" && expr.name === "_tag" ? expr.obj : undefined
  const lTag = tagOf(l)
  const rValue = literalText(r)
  if (lTag !== undefined && rValue !== undefined) {
    const test: TsirExpr = { k: "typeTest", op: "tagEq", arg: lTag, value: rValue, type: { k: "bool" }, span: r.span }
    return negate ? { k: "not", arg: test, type: { k: "bool" }, span: r.span } : test
  }
  const rTag = tagOf(r)
  const lValue = literalText(l)
  if (rTag !== undefined && lValue !== undefined) {
    const test: TsirExpr = { k: "typeTest", op: "tagEq", arg: rTag, value: lValue, type: { k: "bool" }, span: l.span }
    return negate ? { k: "not", arg: test, type: { k: "bool" }, span: l.span } : test
  }
  return undefined
}
