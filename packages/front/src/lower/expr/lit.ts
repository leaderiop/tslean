import type { Node } from "../../tsapi.ts"
import type { LowerContext } from "../context.ts"
import { ctxSpan, deferredType, typeAt } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"

/* Literals. */

export function lit(ctx: LowerContext, node: Node, value: string | number | boolean | null): Lowered {
  const type = deferredType(typeAt(ctx, node))
  return { k: "lit", value, type, span: ctxSpan(ctx, node) }
}

export function bigintLit(ctx: LowerContext, node: Node): Lowered {
  const text = (node as unknown as { text: string }).text
  const type = deferredType(typeAt(ctx, node))
  return { k: "lit", value: { bigint: text.replace(/n$/, "") }, type, span: ctxSpan(ctx, node) }
}
