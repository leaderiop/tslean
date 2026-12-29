import type { Diagnostic, SourceSpan, TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import type { TypeResolver } from "@ts-lean/tsir/builtins"
import { spanOf } from "../../span.ts"
import { certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { declarations, mapType } from "../../types.ts"
import type { CheckerType } from "../../types.ts"
import { findEmbeddedDiagnostic } from "../../types/codes.ts"
import type { LowerContext } from "../context.ts"

/* What lowering one expression gives (a typed TSIR expression or a recorded refusal), and the checker's type at a node. */

/** The result of lowering one expression: a typed TSIR expression, or the
 * recorded refusal diagnostic (also pushed into the context's sink). */
export type Lowered = TsirExpr | Diagnostic

export function isDiagnostic(value: Lowered): value is Diagnostic {
  return "code" in value
}

/** The checker type at a node, through the shared type mapper: the mapped type, or the mapper's refusal.
 * A refusal is never a `TsirType` (T-BLT-24, C03.22): a type with a refused part anywhere inside it
 * (`Map<string | number, number>`'s key) is a refusal too, so no caller can hand a diagnostic-shaped type
 * to `selectForm` or into the IR. */
export type TypeAt = { readonly type: TsirType } | { readonly refusal: Diagnostic }

export function typeAt(ctx: LowerContext, node: Node): TypeAt {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) throw new Error(`lower: no checker type at SyntaxKind ${node.kind}`)
  const mapped = mapType(ctx.types, type, node, 0)
  if ("code" in mapped) return { refusal: mapped }
  const embedded = findEmbeddedDiagnostic(mapped)
  return embedded === undefined ? { type: mapped } : { refusal: embedded }
}

/** The DEFERRED refusal (TSL-S1): a site with no fallback of its own keeps the mapper's refusal in the node's type
 * slot, because a consumer may still replace that type (a `null` literal under an annotation, an `unknown` local
 * under `typeof`), and the declaration-level guard (`findEmbeddedDiagnostic` in `lowerFunctionLike` and the module
 * constant path) refuses any declaration that still carries one. This is the one place a `Diagnostic` stands in a
 * `TsirType` slot; a site that DECIDES on the type (`selectForm`, the constructor forms) reads the tagged `TypeAt`
 * instead and never sees it (T-BLT-24, C03.22). */
export function deferredType(typed: TypeAt): TsirType {
  return "type" in typed ? typed.type : (typed.refusal as unknown as TsirType)
}

/** Refuse the expression with the type mapper's own refusal (its code, its reason), recorded like `refuseExpr`. */
export function refuseType(ctx: LowerContext, typed: { readonly refusal: Diagnostic }): Diagnostic {
  ctx.diagnostics.push(typed.refusal)
  return typed.refusal
}

export function ctxSpan(ctx: LowerContext, node: Node): SourceSpan {
  return spanOf(node, ctx.sf, ctx.repoRoot)
}

/** Alias refs of the program's types followed, for the catalogue's form selection (D-03 §7). */
export function typeResolverOf(ctx: LowerContext): TypeResolver {
  return declResolver(declarations(ctx.types))
}

export function typeAtHandle(ctx: LowerContext, node: Node): CheckerType {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) throw new Error(`lower: no checker type at SyntaxKind ${node.kind}`)
  return type
}
