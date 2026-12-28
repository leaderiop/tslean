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

/** The type of the function the program binds the name to: a function declaration's, or that of the function a `const` is given. */
function functionOf(ctx: LowerContext, symbol: SymbolRef | undefined): FunctionType | undefined {
  const node = functionNodeOf(ctx, symbol)
  return node === undefined ? undefined : typeOfFunction(ctx, node)
}

/** The function each `const` is bound to, `null` for none, found once: a name that is given the next one, as long as the program is, asks
 * for the rest of the way no more. */
const functionOfConst = new WeakMap<Node, Node | null>()

/** The function a name is bound to: a function declaration, or the function literal a `const` is given, through the constants on the way.
 * Constants that are each other's value have none: they are extracted, and the translator refuses them and their users. */
function functionNodeOf(ctx: LowerContext, symbol: SymbolRef | undefined): Node | undefined {
  const way = new Set<Node>()
  const found = (): Node | null => {
    for (let next = symbol; next !== undefined; ) {
      const declaration = valueDeclarationOf(ctx, next)
      if (declaration === undefined) return null
      if (declaration.kind === SyntaxKind.FunctionDeclaration) return declaration
      const known = functionOfConst.get(declaration)
      if (known !== undefined) return known
      if (declaration.kind !== SyntaxKind.VariableDeclaration || declaration.parent === undefined || bindingKind(declaration.parent) !== "const" || way.has(declaration)) return null
      way.add(declaration)
      let value = (declaration as unknown as { readonly initializer?: Node }).initializer
      while (value?.kind === SyntaxKind.ParenthesizedExpression) value = (value as unknown as { readonly expression: Node }).expression
      if (value?.kind === SyntaxKind.ArrowFunction || value?.kind === SyntaxKind.FunctionExpression) return value
      if (value?.kind !== SyntaxKind.Identifier) return null
      const name = value
      next = certain(() => ctx.adapter.symbolAt(name))
    }
    return null
  }
  const node = found()
  for (const declaration of way) functionOfConst.set(declaration, node)
  return node ?? undefined
}

function typeOfFunction(ctx: LowerContext, node: Node): FunctionType | undefined {
  const type = certain(() => ctx.adapter.typeAt(node))
  const mapped = type === undefined ? undefined : mapType(ctx.types, type, node, 0)
  if (mapped === undefined || "code" in mapped) return undefined
  const own = unaliased(mapped, declarations(ctx.types))
  return own.k === "fn" ? own : undefined
}
