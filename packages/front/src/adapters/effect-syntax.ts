import { exactLiteralText, staticPropertyKey } from "../literal-text.ts"
import type { CheckerAdapter, Node } from "../tsapi.ts"
import { certain, SyntaxKind } from "../tsapi.ts"

/* What the Effect adapter reads of a node of the syntax. */

// --- small AST helpers ------------------------------------------------------

type AnyNode = Node & Record<string, unknown>
export const n = (node: Node): AnyNode => node as AnyNode
export const textOf = (node: Node | undefined): string | undefined =>
  node === undefined ? undefined : ((node as unknown as { text?: string }).text)

/** A string literal's exact value, cooked from its source (T-P2-47): the
 * API's `text` drops a leading U+FEFF, so a service key or a tag `"\uFEFFE"`
 * would read as `"E"` while an expression literal compares the exact units
 * (T-P2-50). No source file → not a literal the adapter reads. */
export function stringLiteral(adapter: CheckerAdapter, node: Node | undefined): string | undefined {
  if (node === undefined) return undefined
  if (node.kind !== SyntaxKind.StringLiteral && node.kind !== SyntaxKind.NoSubstitutionTemplateLiteral) return undefined
  const sf = certain(() => adapter.sourceFileOf(node))
  return sf === undefined ? undefined : exactLiteralText(sf, node)
}

/** A member or property name's JavaScript key (`staticPropertyKey`), or
 * `undefined` for a computed name (T-P2-50). */
export function memberKey(adapter: CheckerAdapter, name: Node | undefined): string | undefined {
  if (name === undefined) return undefined
  const sf = certain(() => adapter.sourceFileOf(name))
  return sf === undefined ? undefined : staticPropertyKey(sf, name)
}

export function hasModifier(node: Node, kind: number): boolean {
  const modifiers = (node as unknown as { modifiers?: readonly Node[] }).modifiers ?? []
  return modifiers.some((m) => m.kind === kind)
}
