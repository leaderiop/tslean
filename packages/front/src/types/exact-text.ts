import { exactLiteralText } from "../literal-text.ts"
import type { CheckerAdapter, Node, SymbolRef } from "../tsapi.ts"
import { certain, SyntaxKind } from "../tsapi.ts"
import type { CheckerType, TypeMapContext } from "./context.ts"

/* The exact text of a string literal type and of a property name. The checker hands both over as text that can have
 * lost a lone surrogate. */

/** A string the checker API hands back (a literal type's value, a property
 * name) is UTF-8 on the wire: a lone surrogate of the source arrives as
 * U+FFFD (measured: `"\uD801"` arrives as three U+FFFD), so a string holding
 * U+FFFD does not determine the source's code units (T-P2-47). Such a
 * string is never used as it stands: it is recovered from the node that
 * determines it (`exactStringLiteralOf`, `exactPropertyName`, T-P2-48) or
 * refused — a literal tag or member compared against the exact units of an
 * expression literal would otherwise silently disagree. */
export function checkerTextIsExact(s: string): boolean {
  return !s.includes("\uFFFD")
}

/** The checker API's image of an exact string: every lone surrogate becomes
 * three U+FFFD (its three WTF-8 bytes, each an invalid UTF-8 sequence to the
 * API's decoder), everything else is unchanged — a leading U+FEFF included
 * (measured on typescript@7.0.2: `"\uD800"`, `"\uDC00"` and `"\uFFFD\uFFFD\uFFFD"`
 * are three literal types, each reported as three U+FFFD; `"\uFEFFa"` keeps
 * its BOM). A recovered string must have this image of the checker's own. */
export function checkerImage(s: string): string {
  let out = ""
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && s.charCodeAt(i + 1) >= 0xdc00 && s.charCodeAt(i + 1) <= 0xdfff) {
      out += s.slice(i, i + 2)
      i++
    } else if (c >= 0xd800 && c <= 0xdfff) out += "\uFFFD\uFFFD\uFFFD"
    else out += s[i]
  }
  return out
}

/** Per adapter (one per checker): string literal type id → the exact value of
 * the source literals of that type, `null` when two literals of one type
 * disagree. A literal EXPRESSION has the fresh type, a declared member or tag
 * the regular one; both denote the same value (`literalTypeIds`). */
const exactLiteralIndexes = new WeakMap<CheckerAdapter, Map<number, string | null>>()

/** Whether a string-literal node is an expression (its checker type is its
 * own literal type), not a name, a module specifier or a literal type's
 * inner node — there the checker answers the type of what the node names. */
function isLiteralExpression(adapter: CheckerAdapter, node: Node): boolean {
  const parent = certain(() => adapter.parentOf(node))
  if (parent === undefined) return false
  if (parent.kind === SyntaxKind.LiteralType || parent.kind === SyntaxKind.ExternalModuleReference) return false
  const view = parent as unknown as { readonly name?: Node; readonly propertyName?: Node; readonly moduleSpecifier?: Node }
  return view.name !== node && view.propertyName !== node && view.moduleSpecifier !== node
}

/** The index of every string literal the project's source spells whose
 * checker image is inexact (`checkerTextIsExact`): a literal type node
 * (`kind: "\uD801"`, a union member) and a literal expression (`"\uD801" as
 * const`, an inferred tag argument) are typed by the checker as exactly
 * their own literal, so the checker's type id names their cooked source
 * value. The checker keeps the exact units (distinct lone surrogates are
 * distinct types); only the API's report of the value is lossy. Built once
 * per checker, on the first inexact literal met. */
function exactLiteralIndex(ctx: TypeMapContext): Map<number, string | null> {
  const adapter = ctx.adapter
  const cached = exactLiteralIndexes.get(adapter)
  if (cached !== undefined) return cached
  const index = new Map<number, string | null>()
  const record = (id: number | undefined, exact: string): void => {
    if (id === undefined) return
    const seen = index.get(id)
    index.set(id, seen === undefined || seen === exact ? exact : null)
  }
  for (const sf of ctx.sourceFiles) {
    const nodes: Node[] = []
    const values: string[] = []
    const visit = (node: Node): void => {
      if (node.kind === SyntaxKind.LiteralType) {
        const literal = (node as unknown as { readonly literal: Node }).literal
        if (literal.kind === SyntaxKind.StringLiteral || literal.kind === SyntaxKind.NoSubstitutionTemplateLiteral) {
          const exact = exactLiteralText(sf, literal)
          if (!checkerTextIsExact(checkerImage(exact))) {
            nodes.push(node)
            values.push(exact)
          }
        }
        return
      }
      if ((node.kind === SyntaxKind.StringLiteral || node.kind === SyntaxKind.NoSubstitutionTemplateLiteral) && isLiteralExpression(adapter, node)) {
        const exact = exactLiteralText(sf, node)
        if (!checkerTextIsExact(checkerImage(exact))) {
          nodes.push(node)
          values.push(exact)
        }
      }
      node.forEachChild(visit)
    }
    sf.forEachChild(visit)
    if (nodes.length === 0) continue
    const types = certain(() => adapter.typesAt(nodes))
    for (const [i, type] of types.entries()) {
      const exact = values[i]!
      // Only a string literal type whose reported value IS the image of the
      // node's cooked text is that node's literal.
      if (type === undefined || certain(() => adapter.stringLiteralText(type)) !== checkerImage(exact)) continue
      for (const id of certain(() => adapter.literalTypeIds(type))) record(id, exact)
    }
  }
  exactLiteralIndexes.set(adapter, index)
  return index
}

/** The exact value of a string literal type: the checker's value when it is
 * exact, else the cooked text of the source literals of that type
 * (`exactLiteralIndex`); `undefined` when no source literal determines it
 * (T-P2-48). Not a string literal type → `undefined`. */
export function exactStringLiteralOf(ctx: TypeMapContext, type: CheckerType): string | undefined {
  const value = certain(() => ctx.adapter.stringLiteralText(type))
  if (value === undefined) return undefined
  if (checkerTextIsExact(value)) return value
  const exact = exactLiteralIndex(ctx).get(ctx.adapter.typeId(type))
  return exact === null || exact === undefined || checkerImage(exact) !== value ? undefined : exact
}

/** The exact name of a property symbol: the checker's name when it is exact,
 * else the cooked text of the name node of EVERY declaration of the symbol
 * (a quoted name, or a computed name whose expression is a string literal
 * type — only with a mapping context), which must agree and have the
 * checker's name as image; `undefined` otherwise — a mapped type's property
 * has no declaration (T-P2-48). */
export function exactPropertyName(adapter: CheckerAdapter, ctx: TypeMapContext | undefined, prop: SymbolRef): string | undefined {
  const propName = adapter.symbolName(prop)
  if (checkerTextIsExact(propName)) return propName
  const declarations = certain(() => adapter.declarationsOf(prop))
  // A declaration handle that does not resolve leaves the name undetermined.
  if (declarations.length !== adapter.declarationPaths(prop).length) return undefined
  let found: string | undefined
  for (const declaration of declarations) {
    const name = (declaration as unknown as { readonly name?: Node }).name
    if (name === undefined) return undefined
    const sf = certain(() => adapter.sourceFileOf(declaration))
    let exact: string | undefined
    if (name.kind === SyntaxKind.StringLiteral || name.kind === SyntaxKind.NoSubstitutionTemplateLiteral) {
      exact = sf === undefined ? undefined : exactLiteralText(sf, name)
    } else if (name.kind === SyntaxKind.ComputedPropertyName && ctx !== undefined) {
      const expression = (name as unknown as { readonly expression: Node }).expression
      const type = certain(() => adapter.typeAt(expression))
      exact = type === undefined ? undefined : exactStringLiteralOf(ctx, type)
    }
    if (exact === undefined || (found !== undefined && found !== exact)) return undefined
    found = exact
  }
  return found !== undefined && checkerImage(found) === propName ? found : undefined
}
