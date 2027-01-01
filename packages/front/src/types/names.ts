import { exactLiteralText } from "../literal-text.ts"
import type { CheckerAdapter, Node, SourceFile, SymbolRef } from "../tsapi.ts"
import { certain, SyntaxKind } from "../tsapi.ts"

/* The names that the syntax of a program writes: of a declaration, of a property, of a type at a node, and of a
 * well-known symbol. No type is read. */

/** The name of a default export's symbol, whatever its declaration is called (ECMA-262 §16.2.3). A reserved word, so no
 * declaration has it as its identifier. */
export const DEFAULT_EXPORT = "default"

const identifierOf = (declaration: Node | undefined): string | undefined => {
  const text = (declaration as unknown as { readonly name?: { readonly text?: unknown } } | undefined)?.name?.text
  return typeof text === "string" ? text : undefined
}

/** The names a top-level declaration goes by in its module (T-P6-148): its identifier, which its id, its outcome row and a
 * source reference spell, and for `export default class C` (or `interface I`) also `default`, the name of its symbol. Two
 * declarations of one file merge when they share one: two default exports are one symbol, whatever each is called, and a class without a name
 * (`export default class { … }`) too. */
export function declarationNames(statement: Node): readonly string[] {
  const name = identifierOf(statement)
  const modifiers = (statement as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []
  const isDefault = modifiers.some((modifier) => modifier.kind === SyntaxKind.DefaultKeyword)
  return [...(name === undefined ? [] : [name]), ...(isDefault ? [DEFAULT_EXPORT] : [])]
}

/** The name the program and a refusal give `declaration` (T-P6-148): its identifier, never the `default` a default export's
 * symbol is named; `symbolName`, the name of its symbol, when it has no identifier (`export default 1`). */
export function declaredName(symbolName: string, declaration: Node | undefined): string {
  return identifierOf(declaration) ?? symbolName
}

/** The type names the module's own source declares (interfaces, enums, classes, aliases), read from the syntax alone: a
 * pure function of the source, known before any type maps, so a synthesized name that spells one of them is never used,
 * whatever order the two are met in (T-P2-51). */
const declaredTypeNamesOf = new WeakMap<SourceFile, ReadonlySet<string>>()

export function declaredTypeNames(sourceFile: SourceFile): ReadonlySet<string> {
  let names = declaredTypeNamesOf.get(sourceFile)
  if (names === undefined) {
    const found = new Set<string>()
    for (const statement of sourceFile.statements ?? []) {
      const kind = statement.kind
      if (kind !== SyntaxKind.InterfaceDeclaration && kind !== SyntaxKind.EnumDeclaration && kind !== SyntaxKind.ClassDeclaration && kind !== SyntaxKind.TypeAliasDeclaration) continue
      const text = (statement as unknown as { readonly name?: { readonly text?: unknown } }).name?.text
      if (typeof text === "string") found.add(text)
    }
    declaredTypeNamesOf.set(sourceFile, (names = found))
  }
  return names
}

export function propertyNameOf(adapter: CheckerAdapter, name: Node): string {
  // Remote handles serve data fields through a proxy get-trap: direct
  // access works while `in` checks report the property absent. Some
  // acquisition paths hand back handles whose `text` is not served at all
  // (schema-wrapped types) — the source text via getText is the stable
  // fallback (T-P1-17). A quoted name is cooked from its source: the API's
  // `text` drops a leading U+FEFF (T-P2-47, T-P2-48).
  // A computed name is its expression's value, never its text (T-P2-50):
  // where one reaches here (an enum member `["X"]`, the only computed name an
  // enum admits) the expression is a string literal.
  const computed = name.kind === SyntaxKind.ComputedPropertyName ? (name as unknown as { readonly expression: Node }).expression : undefined
  const quoted = computed ?? name
  if (quoted.kind === SyntaxKind.StringLiteral || quoted.kind === SyntaxKind.NoSubstitutionTemplateLiteral) {
    const sf = certain(() => adapter.sourceFileOf(quoted))
    if (sf !== undefined) return exactLiteralText(sf, quoted)
  }
  const text = (name as { text?: unknown }).text
  if (typeof text === "string") return text
  return certain(() => adapter.nodeText(name)).trim()
}

/** The declarations whose name is a type-naming site of `mapType`'s alias
 * lookup: an alias or an interface names itself. A variable's name names a
 * value, which is mapped by its checker type: a Schema constant `X` beside
 * `type X = typeof X.Type` (T-P1-17) as much as a `const T = 3` beside
 * `type T`. */
const ALIAS_NAMING_DECLARATIONS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.TypeAliasDeclaration,
  SyntaxKind.InterfaceDeclaration,
])

/** Whether `at` names a type, so its text may key the alias lookup (T-P2-78):
 * a type reference, or the name of one of the declarations above (the only
 * identifier child either has: type parameters, heritage clauses and members
 * are nodes of their own). A literal's text is its value and an expression's
 * text its own spelling: neither names a type, whatever alias the module
 * declares under that text. */
export function namesAType(adapter: CheckerAdapter, at: Node): boolean {
  if (at.kind === SyntaxKind.TypeReference) return true
  if (at.kind !== SyntaxKind.Identifier) return false
  const parent = certain(() => adapter.parentOf(at))
  return parent !== undefined && ALIAS_NAMING_DECLARATIONS.has(parent.kind)
}

/** The description of a symbol-keyed member (`[Symbol.match]`, `[k]` with `const k: unique symbol`), else undefined.
 * The checker names such a member `__@<description>@<symbol id>`, and the symbol id is the checker's internal
 * allocation order, which differs from one run to the next (T-P6-44 review F1: the census read
 * `Record__@match@10` and `Record__@match@314` on one tree). A record models string-keyed data fields only, so a
 * symbol-keyed member is never a field, and its checker name never reaches a declaration name or a message. A
 * string-keyed property spelled the same way is declared by a string literal (an identifier cannot hold `@`), and
 * keeps its name. */
export function symbolKeyOf(adapter: CheckerAdapter, prop: SymbolRef): string | undefined {
  const late = /^__@(.*)@\d+$/.exec(adapter.symbolName(prop))
  if (late === null) return undefined
  for (const declaration of certain(() => adapter.declarationsOf(prop))) {
    const name = (declaration as unknown as { readonly name?: Node }).name
    if (name !== undefined && (name.kind === SyntaxKind.StringLiteral || name.kind === SyntaxKind.NoSubstitutionTemplateLiteral)) return undefined
  }
  return late[1]!
}

/** The name of a private member of a class (`#x`), else undefined. The checker names it `__#<symbol id>@#x`, whose number differs between programs as that
 * of {@link symbolKeyOf}. */
export function privateNameOf(adapter: CheckerAdapter, prop: SymbolRef): string | undefined {
  const name = /^__#\d+@(#.*)$/.exec(adapter.symbolName(prop))?.[1]
  return name !== undefined && certain(() => adapter.declarationsOf(prop)).some((declaration) => (declaration as unknown as { readonly name?: Node }).name?.kind === SyntaxKind.PrivateIdentifier) ? name : undefined
}

/** The name of a member in a message: `a`, `#x`, `[iterator]`. No number of the checker is in it. */
export function memberText(adapter: CheckerAdapter, prop: SymbolRef): string {
  const symbolKey = symbolKeyOf(adapter, prop)
  return symbolKey === undefined ? privateNameOf(adapter, prop) ?? adapter.symbolName(prop) : `[${symbolKey}]`
}

/** The text of `at` as the name of a declaration, or `""`. */
export function nameSpelledAt(adapter: CheckerAdapter, at: Node): string {
  let referenceName = propertyNameOf(adapter, at)
  if (referenceName === "") {
    // Some acquisition paths hand back handles whose `text` is not served
    // (schema-wrapped types): the source text is the stable fallback for
    // the alias-name lookup only (T-P1-17).
    referenceName = certain(() => adapter.nodeText(at)).trim()
  }
  return referenceName
}
