import type { SourceSpan, TsirExpr } from "@ts-lean/tsir"
import { constantBySpelling } from "@ts-lean/tsir/builtins"
import { isEsGlobalAt } from "../../origin.ts"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import type { LowerContext } from "../context.ts"
import { literalKeyOf } from "./constant-value.ts"
import { ctxSpan, deferredType, typeAt } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { qualifiedText } from "./syntax.ts"

/* Constants of the library. */

/** The library constant a (possibly qualified) name reads, when its root
 * identifier is the ES library's own global by symbol (`isEsGlobalAt`). */
export function libConstOf(ctx: LowerContext, qualified: string, node: Node): string | undefined {
  const model = constantBySpelling(qualified)?.id
  if (model === undefined) return undefined
  let root = node
  for (;;) {
    const expression = (root as unknown as { expression?: Node }).expression
    if (root.kind !== SyntaxKind.PropertyAccessExpression || expression === undefined) break
    root = expression
  }
  return isEsGlobalAt(ctx.adapter, root) ? model : undefined
}

/** The library constant that `receiver[keyNode]` reads at `key`, the string the program fixes (`Math["PI"]`, T-P6-235): the one
 * `receiver.key` reads ({@link libConstOf}). `undefined` when that names none. */
export function libConstByKey(ctx: LowerContext, node: Node, receiver: Node, key: string, keyNode: Node): Lowered | undefined {
  const qualifier = qualifiedText(receiver)
  const model = qualifier === undefined ? undefined : libConstOf(ctx, `${qualifier}.${key}`, receiver)
  if (model === undefined) return undefined
  const name = literalKeyOf(ctx, keyNode, LIBRARY_KEY)
  return typeof name === "string" ? libConst(ctx, node, model) : name
}

export function libConst(ctx: LowerContext, node: Node, model: string): Lowered {
  const type = deferredType(typeAt(ctx, node))
  return { k: "libConst", model: model as never, type, span: ctxSpan(ctx, node) }
}

/** The subject of the `TSL-E214` details of a key of a value of the library. */
export const LIBRARY_KEY = "element access key on a value of the library"

export function libConstUndefined(span: SourceSpan): TsirExpr {
  return { k: "libConst", model: constantBySpelling("undefined")!.id as never, type: { k: "undef" }, span }
}
