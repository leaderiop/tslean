import { fieldValueType, recordOf } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { openRecordOf, typeKey } from "../../ownership/exact.ts"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { declarations } from "../../types.ts"
import type { LowerContext } from "../context.ts"
import { contextualType } from "./demanded-type.ts"
import { placeSymbol } from "./member-symbols.ts"
import { declaredSymbolType } from "./narrowing.ts"
import { useOf } from "./syntax.ts"
import { isTypeDiagnostic, optionPayload } from "./type-facts.ts"

/* Reads of a place declared at an open record, a union of records with no tag (T-P6-160). */

/** The open record the place `node` reads is declared at, absent or not, alone or beside primitives (T-P6-160). */
function declaredOpenRecord(ctx: LowerContext, node: Node): ReturnType<typeof openRecordOf> {
  const place = placeSymbol(ctx, node)
  const declared = place === undefined ? undefined : declaredSymbolType(ctx, place, node)
  return declared === undefined ? undefined : openRecordOf(declared, declarations(ctx.types))
}

/** The type of the whole read `node`, which the checker types `type`: the open record its place is declared at (records with no
 * tag, T-P6-160) where the checker narrowed it to a member and the context takes the union itself, so that nothing reads the
 * narrowing: `f(x)` with `f: (x: StyleObj) => …` after `const x: StyleObj = { date }` (T-P6-178). Else `type`, as for the
 * value an object spread takes ({@link isSpread}). */
export function wholeAtOpenRecord(ctx: LowerContext, node: Node, type: TsirType): TsirType {
  const decls = declarations(ctx.types)
  const record = isTypeDiagnostic(type) ? undefined : recordOf(type, decls)
  const open = record === undefined ? undefined : declaredOpenRecord(ctx, node)
  if (record === undefined || open === undefined || open.id === record.id || isSpread(ctx, node)) return type
  const context = contextualType(ctx, node)
  return context !== undefined && openRecordOf(context, decls)?.id === open.id ? { k: "ref", decl: open.id } : type
}

/** Is the value of `node` what an object spread takes: `{ ...x }`, also under parentheses, `satisfies`, `!`, a conditional or
 * an operator that gives an operand's value? The checker gives `x` there the contextual type of the literal, but it types the
 * literal from the narrowed `x`, so the narrowing is read: the literal has the keys of the member only (T-P6-178). An `as`
 * types the value anew and ends the search. */
function isSpread(ctx: LowerContext, node: Node): boolean {
  const { parent } = useOf(ctx, node)
  switch (parent?.kind) {
    case SyntaxKind.SpreadAssignment:
      return true
    case SyntaxKind.SatisfiesExpression:
    case SyntaxKind.NonNullExpression:
    case SyntaxKind.ConditionalExpression:
    case SyntaxKind.BinaryExpression:
      return isSpread(ctx, parent)
    default:
      return false
  }
}

/** The receiver `obj` of a read `node.name` typed `read`, at the open record the place is declared at (records with no tag,
 * T-P6-160) where the checker narrowed it: `x.date` after `"date" in x`, after `const x: StyleObj = { date }` or after a type
 * predicate (T-P6-178). The narrowed member has no value of its own in the model, so the field is read from the record, as
 * the present field: the translator unwraps it, and a wrong narrowing is a model failure. Any other receiver, one
 * that may be absent (`x?.f`), and a read at another type than the field's, is returned as it is (`narrowedOpenRecord`, `ownership/exact.ts`, refuses it). */
export function atOpenRecord(ctx: LowerContext, node: Node, obj: TsirExpr, name: string, read: TsirType): TsirExpr {
  if (isTypeDiagnostic(obj.type) || isTypeDiagnostic(read) || recordOf(obj.type, declarations(ctx.types)) === undefined) return obj
  const open = declaredOpenRecord(ctx, node)
  const slot = open?.fields.find((field) => field.name === name)
  if (open === undefined || slot === undefined) return obj
  const held = slot.optional ? optionPayload(fieldValueType(slot)) : slot.type
  return typeKey(held) === typeKey(read) ? { ...obj, type: { k: "ref", decl: open.id } } : obj
}
