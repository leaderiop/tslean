import type { Diagnostic, TsirStmt, TsirType } from "@ts-lean/tsir"
import type { DiagnosticCode } from "../diagnostics.ts"
import { spanOf } from "../span.ts"
import type { Node } from "../tsapi.ts"
import { certain } from "../tsapi.ts"
import { mapType } from "../types/map-type.ts"
import type { LowerContext } from "./context.ts"
import { refuseExpr } from "./context.ts"
import type { Lowered } from "./expr/lowered.ts"

/* What lowering statements gives, and the checker's type at a node of a statement. */

export type LoweredStatements = readonly TsirStmt[] | Diagnostic

export function isDiagnostic(value: LoweredStatements | Lowered): value is Diagnostic {
  return "code" in value
}

export function refuseStmt(ctx: LowerContext, code: DiagnosticCode, node: Node, detail: string): Diagnostic {
  return refuseExpr(ctx, code, node, detail)
}

export function typeAt(ctx: LowerContext, node: Node): TsirType {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) throw new Error(`lower: no checker type at SyntaxKind ${node.kind}`)
  return mapType(ctx.types, type, node, 0) as TsirType
}

export function span(ctx: LowerContext, node: Node) {
  return spanOf(node, ctx.sf, ctx.repoRoot)
}

export function identifierText(node: Node): string | undefined {
  return (node as unknown as { text?: string }).text
}
