import type { Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import type { BuiltinRef } from "@ts-lean/tsir/builtins"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { refuseBrokenClaim } from "../claimed-results.ts"
import type { LowerContext } from "../context.ts"
import { constInitializerOf, valueDeclarationOf } from "./constant-value.ts"
import { typeResolverOf } from "./lowered.ts"
import { placeSymbol } from "./member-symbols.ts"
import { optionalKeyIsAbsentOrValue } from "./spread-merge.ts"

/* The claims a library's declaration makes of the result of a call (T-P6-301). */

/** The refusal of a library call whose declared types JavaScript does not keep (T-P6-301), or `undefined`. */
export const brokenClaim = (ctx: LowerContext, ref: BuiltinRef, node: Node, argNodes: readonly Node[], receiver: TsirExpr | null, args: readonly TsirExpr[], type: TsirType): Diagnostic | undefined =>
  refuseBrokenClaim(ctx, ref, { node, receiver, args, argNodes, type, types: typeResolverOf(ctx), absentOrValue: (property) => optionalKeyIsAbsentOrValue(ctx, property), definitionOf: (name) => definitionOf(ctx, name) })

/** What a name of the program always stands for: the initializer of the `const` it names, or the function declaration. */
function definitionOf(ctx: LowerContext, name: Node): Node | undefined {
  const symbol = placeSymbol(ctx, name)
  const declaration = symbol === undefined ? undefined : valueDeclarationOf(ctx, symbol)
  if (declaration?.kind === SyntaxKind.FunctionDeclaration) return declaration
  const initializer = constInitializerOf(ctx, symbol)
  return "node" in initializer ? initializer.node : undefined
}
