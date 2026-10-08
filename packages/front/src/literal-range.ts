import type { Node } from "./tsapi.ts"
import { SyntaxKind } from "./tsapi.ts"

/** A numeric literal whose value is not a finite double (T-CHK-35, C09.35): `1e999`, `2e308`, `0.1e1000`, a hex or
 * binary literal past 2^1024. JavaScript reads it as `Infinity`, but the native checker cannot hand out the type
 * of such a literal: the type's `value` is `+Inf`, which its JSON response cannot carry, so every query that
 * returns the type (`typeAt` of the literal, of a `const` holding it, of an alias, a parameter or a member typed by
 * it) panics. The answer is unobtainable, not "nothing there", so the front end refuses the declaration that
 * spells the literal, by name at the literal, before it asks the checker anything about it (`TSL-E218`).
 *
 * The test is syntactic and uses no checker query. A literal that is the NAME of a property (`{ 1e999: 1 }`,
 * `interface I { 1e999: number }`) is a key, not a value: the checker answers for it today (the key is the
 * string `"Infinity"`), so it is not refused. A literal that is the other side of a computed key (`[1e999]`) is a
 * value and is. */

/** The first (source order) non-finite numeric literal in the subtree of `root`, or `undefined`. */
export function firstNonFiniteLiteral(root: Node): Node | undefined {
  let found: Node | undefined
  const walk = (node: Node, parent: Node | undefined): void => {
    if (found !== undefined) return
    if (node.kind === SyntaxKind.NumericLiteral && !isPropertyName(node, parent)) {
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
