import type { CheckerAdapter, Node, SymbolRef, TypeRef } from "../tsapi.ts"
import { SyntaxKind, certain } from "../tsapi.ts"

/** The order of the fields of a type (T-P6-504, EL-COMP-018): as the source writes them; where the source writes no order, by name. The
 * checker's own order is not taken, because it changes with the TypeScript version, with the order of the imports and with the
 * names of the files. */

/** A property and the node that declares it. The parent of that node, its holder, is an interface, a class, an object type or an object literal. */
interface Placed {
  readonly prop: SymbolRef
  readonly name: string
  readonly node: Node | undefined
}

const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
const fileOf = (node: Node): string => node.getSourceFile().fileName
const isInstalled = (path: string): boolean => path.includes("/node_modules/") || /\/lib\.[^/]*d\.ts$/.test(path)
const holdersOf = (placed: readonly Placed[]): readonly Node[] => [...new Set(placed.flatMap(({ node }) => (node === undefined ? [] : [node.parent])))]

/** Adds to `out` the declarations that `from` reaches through `extends`: itself first, then its bases in the order it writes them. */
function addReached(adapter: CheckerAdapter, from: Node, out: Set<Node>): void {
  if (out.has(from)) return
  out.add(from)
  const { heritageClauses = [] } = from as unknown as { readonly heritageClauses?: readonly { readonly token: SyntaxKind; readonly types: readonly { readonly expression?: Node; readonly typeName?: Node }[] }[] }
  for (const clause of heritageClauses) {
    if (clause.token !== SyntaxKind.ExtendsKeyword) continue
    for (const base of clause.types) {
      // TypeScript 7.1 writes the base of an interface as a type reference, 7.0 as an expression.
      const name = base.expression ?? base.typeName
      const symbol = name === undefined ? undefined : certain(() => adapter.symbolAt(name))
      if (symbol === undefined) continue
      const target = certain(() => adapter.canonicalSymbol(symbol))
      for (const declaration of certain(() => adapter.declarationsOf(target))) addReached(adapter, declaration, out)
    }
  }
}

/** The place of each holder where `extends` joins them, from the declarations of `type` or from one of the holders. `undefined`: the source
 * writes no order, because nothing joins them, or because the order would be that of two files ({@link dependsOnFiles}). */
function placesOf(adapter: CheckerAdapter, type: TypeRef, holders: readonly Node[]): ReadonlyMap<Node, number> | undefined {
  if (holders.length < 2) return new Map(holders.map((holder) => [holder, 0]))
  const symbol = certain(() => adapter.typeSymbol(type))
  const own = symbol === undefined ? [] : certain(() => adapter.declarationsOf(symbol)).filter((d) => d.kind === SyntaxKind.InterfaceDeclaration || d.kind === SyntaxKind.ClassDeclaration)
  for (const starts of [own, ...holders.map((holder) => [holder])]) {
    const reached = new Set<Node>()
    for (const start of starts) addReached(adapter, start, reached)
    if (holders.every((holder) => reached.has(holder))) return dependsOnFiles(adapter, reached, holders) ? undefined : new Map([...reached].map((holder, i) => [holder, i]))
  }
  return undefined
}

/** Whether one name has declarations in two files that each lead to a holder: the order of those declarations is the order of the files. The
 * holders themselves need not be of that name (`interface M extends P1 {}` in one file, `interface M extends P2 {}` in the other). */
function dependsOnFiles(adapter: CheckerAdapter, reached: ReadonlySet<Node>, holders: readonly Node[]): boolean {
  const leadsToHolder = (declaration: Node): boolean => {
    const below = new Set<Node>()
    addReached(adapter, declaration, below)
    return holders.some((holder) => below.has(holder))
  }
  return [...reached].some((node) => {
    const { name } = node as unknown as { readonly name?: Node }
    const symbol = name === undefined ? undefined : certain(() => adapter.symbolAt(name))
    const declarations = symbol === undefined ? [] : certain(() => adapter.declarationsOf(symbol)).filter((d) => reached.has(d))
    return new Set(declarations.map(fileOf)).size > 1 && new Set(declarations.filter(leadsToHolder).map(fileOf)).size > 1
  })
}

/** The properties in the order of the source, or `undefined` where it writes none. */
function asWritten(adapter: CheckerAdapter, type: TypeRef, placed: readonly Placed[]): readonly Placed[] | undefined {
  const places = placed.some(({ node }) => node === undefined) ? undefined : placesOf(adapter, type, holdersOf(placed))
  if (places === undefined) return undefined
  return [...placed].sort((a, b) => places.get(a.node!.parent)! - places.get(b.node!.parent)! || a.node!.pos - b.node!.pos || byName(a.name, b.name))
}

function inSourceOrder(adapter: CheckerAdapter, type: TypeRef): readonly SymbolRef[] {
  const given = certain(() => adapter.properties(type))
  if (given.length < 2) return given
  const names = spreadNames(adapter, type)
  if (names !== undefined) {
    const at = new Map([...new Set(names)].map((name, i) => [name, i] as const))
    const place = (prop: SymbolRef): number => at.get(adapter.symbolName(prop)) ?? at.size
    return [...given].sort((a, b) => place(a) - place(b) || byName(adapter.symbolName(a), adapter.symbolName(b)))
  }
  const placed = given.map((prop): Placed => ({ prop, name: adapter.symbolName(prop), node: certain(() => adapter.primaryDeclaration(prop)) }))
  // The members of a library stand first where nothing joins them with the program's (`_tag` of `Schema.TaggedStruct`), as Node gives them.
  const ofLibrary = ({ node }: Placed): boolean => node === undefined || isInstalled(fileOf(node))
  const ordered = asWritten(adapter, type, placed) ?? [placed.filter(ofLibrary), placed.filter((each) => !ofLibrary(each))].flatMap((some) => asWritten(adapter, type, some) ?? [...some].sort((a, b) => byName(a.name, b.name)))
  return ordered.map(({ prop }) => prop)
}

const namesOf = (adapter: CheckerAdapter, type: TypeRef): readonly string[] => inSourceOrder(adapter, type).map((prop) => adapter.symbolName(prop))

const LITERAL_KEYS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.StringLiteral, SyntaxKind.NumericLiteral, SyntaxKind.NoSubstitutionTemplateLiteral])
/** The key that brackets with a literal in them write (`["a"]`). An identifier has a text too, which is not its value. */
const literalKey = (inBrackets: Node | undefined): string | undefined => (inBrackets !== undefined && LITERAL_KEYS.has(inBrackets.kind) ? (inBrackets as unknown as { readonly text: string }).text : undefined)

/** The keys of an object literal with a spread, in the order it writes them, without those computed from anything but a literal;
 * `undefined` for any other type. */
function spreadNames(adapter: CheckerAdapter, type: TypeRef): readonly string[] | undefined {
  const symbol = certain(() => adapter.typeSymbol(type))
  const node = symbol === undefined ? undefined : certain(() => adapter.primaryDeclaration(symbol))
  if (node?.kind !== SyntaxKind.ObjectLiteralExpression) return undefined
  const { properties } = node as unknown as { readonly properties: readonly { readonly kind: SyntaxKind; readonly name?: { readonly text?: string; readonly expression?: Node }; readonly expression?: Node }[] }
  if (!properties.some(({ kind }) => kind === SyntaxKind.SpreadAssignment)) return undefined
  return properties.flatMap(({ kind, name, expression }) => {
    if (kind !== SyntaxKind.SpreadAssignment) return name?.text ?? literalKey(name?.expression) ?? []
    const spread = certain(() => adapter.typeAt(expression!))
    return spread === undefined ? [] : certain(() => adapter.unionParts(spread)).flatMap((part) => namesOf(adapter, part))
  })
}

/** The properties of `type` in the order of the source. They are mapped in it, so the types a module declares and the fault a refused type
 * names first follow from the source too (T-P6-529). `dataClass`: the class of the type when it is a data class; the constructor of
 * `Data.TaggedClass` and `Data.TaggedError` writes `_tag` after the given fields. */
export function orderedProperties(adapter: CheckerAdapter, type: TypeRef, dataClass?: { readonly kind: string }): readonly SymbolRef[] {
  const ordered = inSourceOrder(adapter, type)
  if (dataClass?.kind.startsWith("Data.") !== true) return ordered
  const isTag = (prop: SymbolRef): boolean => adapter.symbolName(prop) === "_tag"
  return [...ordered.filter((prop) => !isTag(prop)), ...ordered.filter(isTag)]
}

/** The positions of the members of a union in the order they are mapped in (T-P6-529): by their text, the nils last; of two members with
 * one text, by the text of their properties. */
export function orderedMembers(adapter: CheckerAdapter, members: readonly TypeRef[]): readonly number[] {
  if (members.length < 2) return members.map((_, i) => i)
  const isNil = (type: TypeRef): boolean => adapter.typeFacts(type).has("undefined") || adapter.typeFacts(type).has("null")
  const inner = (type: TypeRef): string => !adapter.typeFacts(type).has("object") ? "" : certain(() => adapter.properties(type)).map((prop) => {
    const of = certain(() => adapter.typeOfSymbol(prop))
    return `${adapter.symbolName(prop)}: ${of === undefined ? "" : adapter.typeText(of)}`
  }).sort().join("; ")
  const placed = members.map((type, i) => ({ type, i, nil: isNil(type) ? 1 : 0, text: adapter.typeText(type) }))
  return placed.sort((a, b) => a.nil - b.nil || byName(a.text, b.text) || byName(inner(a.type), inner(b.type))).map(({ i }) => i)
}
