import { unaliased, type TsirType } from "@ts-lean/tsir"
import { SyntaxKind, bindingKind, certain, type Node, type SymbolRef } from "../../tsapi.ts"
import { declarations, mapType } from "../../types.ts"
import type { LowerContext } from "../context.ts"
import { valueDeclarationOf } from "./constant-value.ts"

type FunctionType = Extract<TsirType, { readonly k: "fn" }>

/** How many arguments a function of this type shows that it takes. */
export const taken = (type: FunctionType): number => (type.rest === true ? Infinity : type.params.length)

/** `type`, what the checker gives the name at `node`, with the parameters of the function the name is bound to, where that function
 * takes more than the type shows (T-P6-303). TypeScript drops them from the type (`const f: (a: number) => number = (a, i = 0) => a + i`),
 * and JavaScript still gives the function what its caller passes: `xs.map(f)` gives it the index. Only a `const` keeps its function. */
export function withOwnParameters(ctx: LowerContext, node: Node, type: TsirType, shorthand?: Node): TsirType {
  const shown = unaliased(type, declarations(ctx.types))
  if (shown.k !== "fn" || shown.rest === true) return type
  const own = functionOf(ctx, certain(() => (shorthand === undefined ? ctx.adapter.symbolAt(node) : ctx.adapter.shorthandValueSymbol(shorthand))))
  if (own === undefined || taken(own) <= taken(shown)) return type
  return { ...shown, params: own.params, ...(own.rest === true ? { rest: true } : {}) }
}

/** The type of the function the program binds the name to: a function declaration's, or that of the function a `const` is given. The search ends: constants that are
 * each other's value are refused before their users are lowered (`TSL-E241`). */
function functionOf(ctx: LowerContext, symbol: SymbolRef | undefined): FunctionType | undefined {
  const declaration = symbol === undefined ? undefined : valueDeclarationOf(ctx, symbol)
  if (declaration === undefined) return undefined
  if (declaration.kind === SyntaxKind.FunctionDeclaration) return typeOfFunction(ctx, declaration)
  if (declaration.kind !== SyntaxKind.VariableDeclaration || declaration.parent === undefined || bindingKind(declaration.parent) !== "const") return undefined
  let value = (declaration as unknown as { readonly initializer?: Node }).initializer
  while (value?.kind === SyntaxKind.ParenthesizedExpression) value = (value as unknown as { readonly expression: Node }).expression
  if (value?.kind === SyntaxKind.ArrowFunction || value?.kind === SyntaxKind.FunctionExpression) return typeOfFunction(ctx, value)
  return value?.kind === SyntaxKind.Identifier ? functionOf(ctx, certain(() => ctx.adapter.symbolAt(value))) : undefined
}

function typeOfFunction(ctx: LowerContext, node: Node): FunctionType | undefined {
  const type = certain(() => ctx.adapter.typeAt(node))
  const mapped = type === undefined ? undefined : mapType(ctx.types, type, node, 0)
  if (mapped === undefined || "code" in mapped) return undefined
  const own = unaliased(mapped, declarations(ctx.types))
  return own.k === "fn" ? own : undefined
}
