import { builtinRefOfOrigin } from "@ts-lean/tsir/builtins"
import type { BuiltinRef } from "@ts-lean/tsir/builtins"
import { resolveOrigin } from "../../origin.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node, SymbolRef } from "../../tsapi.ts"
import type { LowerContext } from "../context.ts"
import { presentReceiver, propertyType, receiverProperty } from "./checker-types.ts"
import { constantKeyValue, literalUnionMembers } from "./constant-value.ts"
import { stripParens } from "./syntax.ts"

/* The checker's symbols and types of the member an access reads. */

/** The member `name` that the member access `node` reads. The checker has a symbol for a name only: a key is looked up in the type of
 * the receiver, its nils left out, as the checker looks a name up (`propertyNamed`, the library's type of a primitive included). */
export function memberRead(ctx: LowerContext, node: Node, name: string): SymbolRef | undefined {
  if (node.kind === SyntaxKind.PropertyAccessExpression) return certain(() => ctx.adapter.symbolAt((node as unknown as { readonly name: Node }).name))
  const receiver = presentReceiver(ctx, (node as unknown as { readonly expression: Node }).expression)
  return receiver === undefined ? undefined : certain(() => ctx.adapter.propertyNamed(receiver, name))
}

/** The built-in the member access `node` reads as `name`, by the resolved origin of the member. */
export function builtinRead(ctx: LowerContext, node: Node, name: string): BuiltinRef | undefined {
  const member = node.kind === SyntaxKind.PropertyAccessExpression ? undefined : memberRead(ctx, node, name)
  const origin = resolveOrigin(ctx.adapter, ctx.program, node, member)
  return origin === undefined ? undefined : builtinRefOfOrigin(origin)
}

/** The symbol that declares the place `node` reads (parentheses skipped): a name's, or a member's ({@link memberSymbol}). */
export function placeSymbol(ctx: LowerContext, node: Node): SymbolRef | undefined {
  const place = stripParens(node)
  return place.kind === SyntaxKind.Identifier ? certain(() => ctx.adapter.symbolAt(place)) : memberSymbol(ctx, place)
}

/** The property the member access `node` reads, by its name (`o.f`, `o?.f`) or by a key the program fixes (`o["f"]`, `o?.[K]`,
 * T-P6-214): the checker narrows both spellings as one place, but has a symbol for a name only, so the key is looked up in the
 * receiver's type, its nils left out. `undefined` for any other node, a key the receiver declares no property at (an element of an
 * array), and a member of a tuple, which the checker lists as a property and which is no field. */
function memberSymbol(ctx: LowerContext, node: Node): SymbolRef | undefined {
  if (node.kind === SyntaxKind.PropertyAccessExpression) return certain(() => ctx.adapter.symbolAt((node as unknown as { readonly name: Node }).name))
  if (node.kind !== SyntaxKind.ElementAccessExpression) return undefined
  const view = node as unknown as { readonly expression: Node; readonly argumentExpression: Node }
  const key = constantKeyValue(ctx, view.argumentExpression, 0)
  return typeof key === "object" ? undefined : receiverProperty(ctx, view.expression, String(key))
}

/** The properties the member access `node` may read: {@link memberSymbol}'s, or each one a key of a union of literals names
 * (`t[k]` with `k: "a" | "b"`, T-P6-224). */
export function memberSymbols(ctx: LowerContext, node: Node): readonly SymbolRef[] {
  const one = memberSymbol(ctx, node)
  if (one !== undefined || node.kind !== SyntaxKind.ElementAccessExpression) return one === undefined ? [] : [one]
  const view = node as unknown as { readonly expression: Node; readonly argumentExpression: Node }
  const keys = literalUnionMembers(ctx, view.argumentExpression)
  return typeof keys === "string" ? [] : keys.flatMap((key) => receiverProperty(ctx, view.expression, String(key)) ?? [])
}

/** Is `node` (`o.f`, `o?.["f"]`, {@link memberSymbol}) a read of a property DECLARED as a required `unknown`, the field the type
 * mapper maps to the carrier in a holder record (T-P0-79)? Judged on the property's declaration, without lowering `o`: where `o`'s
 * type is no holder record (an interface, an alias), it is refused TSL-E101 when `o` lowers. A key of a union that names one such
 * property reads an `unknown` value, whatever the others are ({@link literalUnionKeyedRead}, T-P6-224). */
export function carrierFieldDeclared(ctx: LowerContext, node: Node): boolean {
  const symbols = memberSymbols(ctx, node)
  return symbols.some((symbol) => {
    if (ctx.adapter.symbolFacts(symbol).has("optional")) return false
    const declared = propertyType(ctx, symbol)
    return declared !== undefined && ctx.adapter.typeFacts(declared).has("unknown")
  })
}
