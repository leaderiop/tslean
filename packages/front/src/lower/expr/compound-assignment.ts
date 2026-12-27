import type { TsirExpr } from "@ts-lean/tsir"
import { SyntaxKind } from "../../tsapi.ts"

/* Compound assignments, for the statement lowering. */

/** Desugar `x += e` / `x -= e` into the assign value and the numeric
 * operation, for the statement lowering (P0-07) to assemble. */
export function desugarCompoundAssignment(
  operator: SyntaxKind,
  value: TsirExpr,
): { readonly op: "add" | "sub"; readonly value: TsirExpr } {
  return {
    op: operator === SyntaxKind.PlusEqualsToken ? "add" : "sub",
    value,
  }
}
