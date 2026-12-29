import { isUnknownType } from "@ts-lean/tsir"
import type { ArrayItem, Diagnostic, TsirType } from "@ts-lean/tsir"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { findEmbeddedDiagnostic } from "../../types/codes.ts"
import type { LowerContext } from "../context.ts"
import { builtTypeAt, contextualType } from "./demanded-type.ts"
import { emptyFromEntriesTupleType, fromEntriesLiteralType } from "./from-entries.ts"
import { iterableListType, landedListType, landsIf, unknownListType } from "./landing.ts"
import { lowerExpr } from "../context.ts"
import { ctxSpan, isDiagnostic, refuseType, typeAt } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { refuseAddedIterator } from "./member-sources.ts"
import { useOf } from "./syntax.ts"
import { presentType, typeofUnionDeclOf } from "./type-facts.ts"
import { widerRecordClassValue } from "./wider-record.ts"

/* Array literals. */

export function lowerArrayLiteral(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { elements: readonly Node[] }
  const items: ArrayItem[] = []
  for (const element of view.elements) {
    if (element.kind === SyntaxKind.SpreadElement) {
      const expression = (element as unknown as { expression: Node }).expression
      const lowered = lowerExpr(ctx, expression)
      if (isDiagnostic(lowered)) return lowered
      const added = refuseAddedIterator(ctx, expression)
      if (added !== undefined) return added
      items.push({ k: "spread", value: lowered })
      continue
    }
    const lowered = lowerExpr(ctx, element)
    if (isDiagnostic(lowered)) return lowered
    items.push({ k: "item", value: lowered })
  }
  // T-P6-67: a spread's operand has no contextual element type of its own (`[...os]` with `os: { x; y; z }[]` at a
  // `Pt[]`): the literal, typed by its spreads, is judged as one value.
  const widerSpread = items.some((item) => item.k === "spread") ? widerRecordClassValue(ctx, node) : undefined
  if (widerSpread !== undefined) return widerSpread
  const landed = unknownListType(ctx, node) ?? landedListType(ctx, node, items)
  if (landed !== undefined) return landsIf(true, { k: "array", items, type: landed, span: ctxSpan(ctx, node) })
  const listContext = (context: TsirType | undefined): TsirType | undefined => literalListContext(ctx, context ?? iterableListType(ctx, node))
  const typed = spreadListType(ctx, node) ?? builtTypeAt(ctx, node, listContext)
  // `[]` is typed `never[]`, which has no TSIR type: the element type is
  // the one the context demands (`const s: State = { xs: [] }`). Under an
  // optional or nullable context the literal is typed by what it IS, the
  // non-nullish list constituent, and its flow site converts it `some …`
  // (D-02 Decision 8c, T-FLOW-35).
  const contextual = "type" in typed ? undefined : (fromEntriesLiteralType(ctx, node) ?? emptyFromEntriesTupleType(ctx, view.elements, items) ?? listContext(contextualType(ctx, node)))
  const type = "type" in typed ? typed.type : contextual !== undefined && findEmbeddedDiagnostic(contextual) === undefined ? contextual : undefined
  if (type === undefined) return refuseType(ctx, typed as { readonly refusal: Diagnostic })
  return landsIf(contextual !== undefined, { k: "array", items, type, span: ctxSpan(ctx, node) })
}

/** The type of a literal that the checker types as a tuple where a spread takes it, as in `f(...[a, b])`: the list that its place demands
 * (T-P6-426). A literal that is a list for the checker has its type by the common rule, which knows a `satisfies`. */
function spreadListType(ctx: LowerContext, node: Node): { readonly type: TsirType } | undefined {
  const typed = typeAt(ctx, node)
  if (!("type" in typed) || typed.type.k !== "tuple" || useOf(ctx, node).parent?.kind !== SyntaxKind.SpreadElement) return undefined
  const place = contextualType(ctx, node)
  return place === undefined ? undefined : { type: place }
}

/** The type an array literal without a checker type takes from its mapped
 * contextual type (T-FLOW-35, C01.29). The nullish constituents are stripped
 * (`option` unwrapped, through nested options), so `[]` into `number[] |
 * undefined` is a `List JsNum` value and the one conversion point
 * (`convert.ts#plan`, at the declaration/return/argument/field flow site)
 * wraps it `some`, exactly as it wraps the checker-typed `[n]`. When the
 * stripped type is not a list, nor a union with one list among its kinds
 * (`string | string[]`, T-P6-306), the literal gets no type (the caller keeps
 * the located TSL-E116 refusal): a constituent is never picked silently. At an
 * `unknown` context the literal is the list of `unknown` values it builds
 * (T-P6-112: `[undefined, null]` and `[]` have no TSIR type of their own):
 * each element converts at its own flow site, where `null` and `undefined` are
 * still told apart, and the list at the literal's. A list or a tuple that is
 * not optional is returned as it is named; a context with no list is none: `[]` at a
 * record is no value of that record (T-P6-386). */
function literalListContext(ctx: LowerContext, contextual: TsirType | undefined): TsirType | undefined {
  if (contextual === undefined || findEmbeddedDiagnostic(contextual) !== undefined) return contextual
  if (isUnknownType(contextual)) return { k: "array", elem: contextual, readonly: false }
  const present = presentType(ctx, contextual)
  if (present.k === "array" || present.k === "tuple") return contextual.k === "option" ? present : contextual
  const lists = (typeofUnionDeclOf(ctx, present)?.members ?? []).filter((member) => member.k === "array")
  return lists.length === 1 ? lists[0] : undefined
}
