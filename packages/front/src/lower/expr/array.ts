import { isUnknownType } from "@ts-lean/tsir"
import type { ArrayItem, Diagnostic, TsirType } from "@ts-lean/tsir"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { findEmbeddedDiagnostic } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { builtTypeAt, contextualType } from "./demanded-type.ts"
import { emptyFromEntriesTupleType, fromEntriesLiteralType } from "./from-entries.ts"
import { landedListType, landsIf, unknownListType } from "./landing.ts"
import { lowerExpr } from "./lower.ts"
import { ctxSpan, isDiagnostic, refuseType } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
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
  const typed = builtTypeAt(ctx, node, literalListContext)
  // `[]` is typed `never[]`, which has no TSIR type: the element type is
  // the one the context demands (`const s: State = { xs: [] }`). Under an
  // optional or nullable context the literal is typed by what it IS, the
  // non-nullish list constituent, and its flow site converts it `some …`
  // (D-02 Decision 8c, T-FLOW-35).
  const contextual = "type" in typed ? undefined : (fromEntriesLiteralType(ctx, node) ?? emptyFromEntriesTupleType(ctx, view.elements, items) ?? literalListContext(contextualType(ctx, node)))
  const type = "type" in typed ? typed.type : contextual !== undefined && findEmbeddedDiagnostic(contextual) === undefined ? contextual : undefined
  if (type === undefined) return refuseType(ctx, typed as { readonly refusal: Diagnostic })
  return landsIf(contextual !== undefined, { k: "array", items, type, span: ctxSpan(ctx, node) })
}

/** The type an array literal without a checker type takes from its mapped
 * contextual type (T-FLOW-35, C01.29). The nullish constituents are stripped
 * (`option` unwrapped, through nested options), so `[]` into `number[] |
 * undefined` is a `List JsNum` value and the one conversion point
 * (`convert.ts#plan`, at the declaration/return/argument/field flow site)
 * wraps it `some`, exactly as it wraps the checker-typed `[n]`. When the
 * stripped type is not a list, the literal gets no type (the caller keeps the
 * located TSL-E116 refusal): a constituent is never picked silently. At an
 * `unknown` context the literal is the list of `unknown` values it builds
 * (T-P6-112: `[undefined, null]` and `[]` have no TSIR type of their own):
 * each element converts at its own flow site, where `null` and `undefined` are
 * still told apart, and the list at the literal's. Any other non-optional
 * context is returned unchanged. */
function literalListContext(contextual: TsirType | undefined): TsirType | undefined {
  if (contextual !== undefined && isUnknownType(contextual)) return { k: "array", elem: contextual, readonly: false }
  if (contextual === undefined || contextual.k !== "option") return contextual
  let inner: TsirType = contextual
  while (inner.k === "option") inner = inner.some
  return inner.k === "array" ? inner : undefined
}
