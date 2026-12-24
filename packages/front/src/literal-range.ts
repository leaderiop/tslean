import type { CheckerAdapter, Node, SymbolRef } from "./tsapi.ts"
import { CheckerPanicError, SyntaxKind, certain } from "./tsapi.ts"
import { declaredName } from "./types/naming.ts"

/** A numeric literal whose value is not a finite double (T-CHK-35, C09.35): `1e999`, `2e308`, `0.1e1000`, a hex or
 * binary literal past 2^1024. JavaScript reads it as `Infinity`, but the native checker cannot hand out the type
 * of such a literal: the type's `value` is `+Inf`, which its JSON response cannot carry, so every query that
 * returns the type (`typeAt` of the literal, of a `const` holding it, of an alias, a parameter or a member typed by
 * it) panics. The answer is unobtainable, not "nothing there", so the front end refuses the declaration that
 * spells the literal, by name at the literal (`TSL-E218`), and no wider (T-CHK-39): an interface, alias or enum only when
 * the checker could not answer for it, a constant, function or class only when no older cause refuses it.
 *
 * The test is syntactic and uses no checker query. A literal that is the NAME of a property (`{ 1e999: 1 }`,
 * `interface I { 1e999: number }`) is a key, not a value: the checker answers for it today (the key is the
 * string `"Infinity"`), so it is not refused. A literal that is the other side of a computed key (`[1e999]`) is a
 * value and is. */

/** The first (source order) non-finite numeric literal in the subtree of `root`, or `undefined`. A property name counts only
 * with `keys` (the carrier search of `nonFiniteCarrier`: `{ 1e999: 1 }` is read without a panic, but `keyof typeof` it is not). */
export function firstNonFiniteLiteral(root: Node, keys = false): Node | undefined {
  let found: Node | undefined
  const walk = (node: Node, parent: Node | undefined): void => {
    if (found !== undefined) return
    if (node.kind === SyntaxKind.NumericLiteral && (keys || !isPropertyName(node, parent))) {
      const text = (node as unknown as { readonly text?: unknown }).text
      // The same reading `lowerExpr` gives a literal (`Number(text)`); a literal without text is not judged here.
      if (typeof text === "string" && !Number.isFinite(Number(text))) {
        found = node
        return
      }
    }
    node.forEachChild((child) => walk(child, node))
  }
  walk(root, undefined)
  return found
}

/** `node` is the `name` of a property-like declaration or member (a key, never evaluated as a value). */
function isPropertyName(node: Node, parent: Node | undefined): boolean {
  if (parent === undefined) return false
  switch (parent.kind) {
    case SyntaxKind.PropertyAssignment:
    case SyntaxKind.PropertySignature:
    case SyntaxKind.PropertyDeclaration:
    case SyntaxKind.MethodDeclaration:
    case SyntaxKind.MethodSignature:
    case SyntaxKind.GetAccessor:
    case SyntaxKind.SetAccessor:
    case SyntaxKind.EnumMember:
      return (parent as unknown as { readonly name?: Node }).name === node
    default:
      return false
  }
}

/** The message of a declaration refused `TSL-E218` at the literal it spells (T-CHK-35). */
export function nonFiniteLiteralMessage(literal: Node, declared: string): string {
  return `\`${literal.getText()}\` in ${declared}: JavaScript reads it as an infinity, and the checker cannot answer a query about its type; write \`Infinity\` or \`-Infinity\``
}

/** A declaration the refused one names (directly, or through declarations it names) that spells a non-finite literal, in any
 * position, keys included (T-CHK-39, C09.42): the declaration that carries the literal a dependent refusal is about. Found by
 * walking the identifiers of `root` and resolving each to its declarations; `undefined` when none is found, or when a query of
 * the search panics (its reads are `certain`, and a panic gives up the search: the message falls back to the fixed text). Used
 * for the message only: the refusal itself was decided by the checker's panic. */
export function nonFiniteCarrier(adapter: CheckerAdapter, root: Node): { readonly name: string; readonly literal: string } | undefined {
  const seen = new Set<number>()
  const search = (node: Node, depth: number): { readonly name: string; readonly literal: string } | undefined => {
    let found: { readonly name: string; readonly literal: string } | undefined
    const visit = (child: Node): void => {
      if (found !== undefined) return
      if (child.kind === SyntaxKind.Identifier) {
        found = carrierOf(child, depth)
        return
      }
      child.forEachChild(visit)
    }
    node.forEachChild(visit)
    return found
  }
  const carrierOf = (identifier: Node, depth: number): { readonly name: string; readonly literal: string } | undefined => {
    const symbol: SymbolRef | undefined = certain(() => adapter.symbolAt(identifier))
    if (symbol === undefined) return undefined
    const target = certain(() => adapter.canonicalSymbol(symbol))
    const id = adapter.symbolId(target)
    if (seen.has(id)) return undefined
    seen.add(id)
    const declarations = certain(() => adapter.declarationsOf(target))
    for (const declaration of declarations) {
      const literal = firstNonFiniteLiteral(declaration, true)
      if (literal !== undefined) return { name: declaredName(adapter.symbolName(target), declaration), literal: literal.getText() }
    }
    if (depth >= 8) return undefined
    for (const declaration of declarations) {
      const deeper = search(declaration, depth + 1)
      if (deeper !== undefined) return deeper
    }
    return undefined
  }
  try {
    return search(root, 0)
  } catch (error) {
    if (error instanceof CheckerPanicError) return undefined
    throw error
  }
}

/** The message of a declaration refused `TSL-E218` because a query about it could not be answered, though it spells no
 * literal itself: it names the declaration that carries the literal when one is found (T-CHK-39, C09.42). */
export function dependentNonFiniteMessage(adapter: CheckerAdapter, root: Node, declared: string, fallback: string): string {
  const carrier = nonFiniteCarrier(adapter, root)
  if (carrier === undefined) return `${declared}: ${fallback}; write \`Infinity\` or \`-Infinity\``
  return `${declared}: it depends on \`${carrier.name}\`, which spells \`${carrier.literal}\`, a numeric literal that is not a finite double, and the checker cannot answer a query about it; write \`Infinity\` or \`-Infinity\` in \`${carrier.name}\``
}
