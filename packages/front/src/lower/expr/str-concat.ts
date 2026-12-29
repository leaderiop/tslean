import type { TsirExpr } from "@ts-lean/tsir"
import type { Node } from "../../tsapi.ts"
import type { LowerContext } from "../context.ts"
import { exactLiteralText } from "../../literal-text.ts"
import { lowerExpr } from "../context.ts"
import { ctxSpan, deferredType, isDiagnostic, typeAt } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { refuseImplicitToString } from "./to-string.ts"

/* Template literals. */

export function lowerTemplate(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as {
    head: Node
    templateSpans: readonly {
      expression: Node
      literal: Node
    }[]
  }
  const parts: TsirExpr[] = []
  const head = exactLiteralText(ctx.sf, view.head)
  if (head !== "") {
    parts.push({ k: "lit", value: head, type: { k: "str" }, span: ctxSpan(ctx, node) })
  }
  for (const templateSpan of view.templateSpans) {
    // Numeric interpolations convert with the JS String() rules (the JsNum
    // conversion, including its fail cases): the raw expression feeds
    // strConcat and the translator applies the JsNum conversion.
    const lowered = lowerExpr(ctx, templateSpan.expression)
    if (isDiagnostic(lowered)) return lowered
    const refusal = refuseImplicitToString(ctx, lowered, templateSpan.expression)
    if (refusal !== undefined) return refusal
    parts.push(lowered)
    const text = exactLiteralText(ctx.sf, templateSpan.literal)
    if (text !== "") {
      parts.push({ k: "lit", value: text, type: { k: "str" }, span: ctxSpan(ctx, node) })
    }
  }
  const type = deferredType(typeAt(ctx, node))
  return { k: "strConcat", parts, type, span: ctxSpan(ctx, node) }
}
