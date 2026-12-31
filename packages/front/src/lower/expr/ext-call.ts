import type { ExternalId, Origin, TsirExpr } from "@ts-lean/tsir"
import type { BuiltinRef } from "@ts-lean/tsir/builtins"
import { isEsGlobalAt } from "../../origin.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { lowerOpaqueCall } from "../call-flows.ts"
import { withUnreadParameters } from "../claimed-results.ts"
import type { LowerContext } from "../context.ts"
import type { CallSite } from "./arguments.ts"
import { brokenClaim } from "./call-claims.ts"
import { lowerExpr } from "../context.ts"
import { callTypeAtItsPlace } from "./demanded-type.ts"
import { deferredType, isDiagnostic, typeAt } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { keptTextsType, refuseFoldFromText } from "./unknown-elements.ts"

/* A call of a library or a package that no form models: an opaque external. */

/** The expression a member call to an external declaration is called on, or
 * `undefined` when the callee has no receiver. A library instance member
 * (`ReadonlyArray.find`, `ref.placement === "instance"`) always has
 * one; a static library member (`Number.isFinite`) never does; a package member
 * has one unless its object is a namespace, module, class, enum or function
 * (`Effect.succeed`, `Schema.Struct`), which is a qualifier and not a value. A
 * library origin outside the catalogue's id grammar has one unless its object is
 * the library's own global (a namespace object). */
export function extCallReceiverNode(
  ctx: LowerContext,
  callee: Node,
  origin: { readonly k: string },
  ref: BuiltinRef | undefined,
): Node | undefined {
  if (callee.kind !== SyntaxKind.PropertyAccessExpression) return undefined
  const target = (callee as unknown as { expression: Node }).expression
  if (origin.k === "lib") {
    if (ref !== undefined) return ref.placement === "instance" ? target : undefined
    return isEsGlobalAt(ctx.adapter, target) ? undefined : target
  }
  const symbol = certain(() => ctx.adapter.symbolAt(target))
  if (symbol !== undefined) {
    const facts = ctx.adapter.symbolFacts(symbol)
    // A qualifier (an alias, a namespace or module, a class, an enum, a function), not a value.
    if (["alias", "module", "valueModule", "class", "enum", "function"].some((fact) => facts.has(fact as never))) return undefined
  }
  return target
}

/** A call SHAPE no form models (`thisArg`, a callback that observes the index or the array, `reduce`
 * without an initial value, a `flat` depth, an element type the equality rows do not cover) and a
 * member the catalogue has no form for stay an OPAQUE external: never the short form, which would be
 * a different program (T-P0-29/T-P0-30). */
export function lowerExtCall(ctx: LowerContext, site: CallSite, origin: Extract<Origin, { readonly k: "lib" | "package" }>, receiverNode: Node | undefined, receiver: TsirExpr | null): Lowered {
  const { node, callee, argumentNodes, args, calleeName, ref } = site
  const fold = ref === undefined ? undefined : refuseFoldFromText(ctx, node, ref, receiver, args)
  if (fold !== undefined) return fold
  const type = deferredType((ref === undefined ? undefined : keptTextsType(ctx, node, ref, receiver, args)) ?? callTypeAtItsPlace(ctx, node) ?? typeAt(ctx, node))
  // What the library's declaration only claims of the call is no fact (T-P6-301): a call that breaks the claim is refused, after
  // the rules of an opaque call, which keep their codes.
  const believed = (external: Lowered): Lowered => (isDiagnostic(external) || ref === undefined ? external : (brokenClaim(ctx, ref, node, argumentNodes, receiver, args, type) ?? (external.k === "extCall" ? withUnreadParameters(external, ctx) : external)))
  const name =
    origin.k === "package"
      ? `${origin.pkg}/${origin.module}#${origin.export}`
      : origin.name
  // A member call keeps the value it is called on (`xs.find(f)` must not
  // become `find(f)`): the searched collection is part of the meaning.
  const extReceiverNode = extCallReceiverNode(ctx, callee, origin, ref)
  if (extReceiverNode === undefined) {
    return believed(lowerOpaqueCall(ctx, { call: node }, { extCall: { ext: `x:${name}` as ExternalId, args, type } }, node, calleeName))
  }
  const extReceiver = extReceiverNode === receiverNode && receiver !== null ? receiver : lowerExpr(ctx, extReceiverNode)
  if (isDiagnostic(extReceiver)) return extReceiver
  return believed(lowerOpaqueCall(ctx, { call: node }, { extCall: { ext: `x:${name}` as ExternalId, receiver: extReceiver, args, type } }, node, calleeName))
}
