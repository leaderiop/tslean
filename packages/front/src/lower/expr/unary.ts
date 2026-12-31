import { expressionForm, operatorForm } from "../../form-names.ts"
import { isUnknownType } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { builtinRefOfOrigin, builtinRow, globalOriginName, isDateValueType, selectForm } from "@ts-lean/tsir/builtins"
import { modelIdForOrigin } from "../../registry/index.ts"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { lowerOpaqueCall } from "../call-flows.ts"
import { lowerExpr, refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { refuseUnknownUse, unknownUseReason } from "../unknown-uses.ts"
import { testsElementOption } from "./absentable.ts"
import { dateNumberHint } from "./date-operand.ts"
import { ctxSpan, deferredType, isDiagnostic, refuseType, typeAt, typeResolverOf } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { VALUE_POSITION } from "./syntax.ts"
import { TYPEOF_UNION_OPERAND, implicitToStringKind } from "./to-string.ts"
import { holdsTypeofUnion, isNumType, isTypeDiagnostic } from "./type-facts.ts"

/* Prefix operators. */

export function lowerPrefixUnary(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { operator: SyntaxKind; operand: Node }
  if (view.operator === SyntaxKind.MinusToken) {
    const lowered = lowerExpr(ctx, view.operand)
    if (isDiagnostic(lowered)) return lowered
    // T-P6-52: `-d` negates the time value of a `Date` (ToNumeric, hint number).
    const operand = dateNumberHint(ctx, lowered, view.operand, "unary `-`")
    if (isDiagnostic(operand)) return operand
    // T-P6-08: `-x` on `number | bigint` negates whichever kind `x` holds; the model's `neg` is the number operation.
    if (holdsTypeofUnion(ctx, operand.type)) return refuseExpr(ctx, "TSL-E212", node, "arithmetic on a union of primitive members: narrow it to one kind with `typeof` first")
    // T-P6-183: `-x` of a string, a boolean or a string enum negates its ToNumber, the one unary `+` lowers to.
    const number = lowerToNumber(ctx, node, operand, "-")
    if (isDiagnostic(number)) return number
    const type = deferredType(typeAt(ctx, node))
    return { k: "num", op: "neg", args: [number], type, span: ctxSpan(ctx, node) }
  }
  if (view.operator === SyntaxKind.ExclamationToken) {
    const operand = lowerExpr(ctx, view.operand)
    if (isDiagnostic(operand)) return operand
    const checked = deferredType(typeAt(ctx, node))
    // T-P6-88: `!xs[i]` of an object element, which the checker types `false` from the weakened element (and `!!xs[i]`,
    // `true`), is a `boolean`.
    const type: TsirType = testsElementOption(ctx, operand) ? { k: "bool" } : checked
    return { k: "not", arg: operand, type, span: ctxSpan(ctx, node) }
  }
  if (view.operator === SyntaxKind.PlusPlusToken || view.operator === SyntaxKind.MinusMinusToken) {
    return refuseExpr(ctx, "TSL-E215", node, "`++`/`--` whose value is used here: " + VALUE_POSITION)
  }
  if (view.operator === SyntaxKind.VoidKeyword) {
    return refuseExpr(ctx, "TSL-E203", node, "void operator")
  }
  if (view.operator === SyntaxKind.TildeToken) {
    return refuseExpr(ctx, "TSL-E214", node, operatorForm(view.operator, "~"))
  }
  if (view.operator === SyntaxKind.PlusToken) {
    const operand = lowerExpr(ctx, view.operand)
    if (isDiagnostic(operand)) return operand
    // T-P6-52: `+d` is the time value of a `Date` (ToNumber, hint number).
    if (!isTypeDiagnostic(operand.type) && isDateValueType(operand.type)) return dateNumberHint(ctx, operand, view.operand, "unary `+`")
    return lowerToNumber(ctx, node, operand, "+")
  }
  return refuseExpr(ctx, "TSL-E214", node, expressionForm(ctx.sf, node))
}

/** The origin of the global `Number` (`lib:es/globalThis#Number`): unary `+` and `-` are its ToNumber (T-P6-30, T-P6-183). */
const NUMBER_ORIGIN = { k: "lib" as const, name: globalOriginName("Number") }

/** The number `+e` is, and the one `-e` negates. `+e` (ECMA-262 §13.5.4: ToNumber of the operand's value) is `Number(e)`
 * called as a function (§21.1.1.1: ToNumeric, then the number), which differ only on a bigint (`+1n` throws a TypeError,
 * `Number(1n)` is 1). So the operand is judged by the `globalThis.Number` row's own form, the one judge of `Number(e)`
 * (T-P6-18), and lowers to that form's `libCall`: one construct, one ToNumber model (StringToNumber §7.1.4.1.1 for a
 * string: `+"  12  "` is 12, `+""` 0, `+"1_000"` NaN). A number operand is its own value (`+n` is `n`, `-0` included). Any
 * other operand (an object, whose ToPrimitive runs its `valueOf`; a bigint; an option; a union of primitive members,
 * whose conversion depends on the kind it holds) is refused `TSL-E214`, located at the sign, naming the operand's kind
 * (T-P6-30); an operand whose type has no TSIR form keeps the type mapper's own refusal.
 * `-e` (§13.5.5: ToNumeric) is `-(+e)` except on a bigint, which it negates and the model's `neg` does not (T-P6-183). */
function lowerToNumber(ctx: LowerContext, node: Node, operand: TsirExpr, sign: "+" | "-"): Lowered {
  // An operand whose type the mapper refused (`+JSON.parse(s)`: `any`) is refused with that refusal, its own code.
  if (isTypeDiagnostic(operand.type)) return refuseType(ctx, { refusal: operand.type })
  if (isUnknownType(operand.type)) return refuseUnknownUse(ctx, { reason: unknownUseReason(`the operand of unary \`${sign}\``), span: ctxSpan(ctx, node) })
  const what = toNumberRefusal(ctx, operand.type, sign)
  if (what !== undefined) return refuseExpr(ctx, "TSL-E214", node, `unary \`${sign}\` on ${what}`)
  if (isNumType(operand.type)) return operand
  const type = deferredType(typeAt(ctx, node))
  const row = builtinRow(builtinRefOfOrigin(NUMBER_ORIGIN)!)
  const selected = selectForm(row, { receiver: null, args: [operand.type], result: type }, typeResolverOf(ctx))
  if (selected.k !== "form") return refuseExpr(ctx, "TSL-E214", node, `unary \`${sign}\`: ${selected.reason}`)
  return lowerOpaqueCall(ctx, { synthesized: `unary ${sign}` }, { libCall: { model: modelIdForOrigin(NUMBER_ORIGIN)!, form: selected.form.id, receiver: null, args: [operand], type } }, node, `unary \`${sign}\``)
}

/** Why `+e` or `-e` is refused before the `Number` form is asked, by the operand's kind; `undefined` when the form decides. */
function toNumberRefusal(ctx: LowerContext, type: TsirType, sign: "+" | "-"): string | undefined {
  if (type.k === "bigint") return `a bigint (${sign === "+" ? "ToNumber of a bigint throws a TypeError" : "the model negates numbers only"})`
  const kind = implicitToStringKind(ctx, type)
  if (kind === TYPEOF_UNION_OPERAND) return "a union of primitive members: its conversion depends on the kind of value it holds; narrow it to one kind with `typeof` first"
  if (kind !== undefined) return `${kind}: its ToPrimitive calls its \`valueOf\` / \`toString\`, which the model does not run`
  return undefined
}
