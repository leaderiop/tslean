import { modifiersOf } from "./lower/syntax-shape.ts"
import { certain, SyntaxKind, type CheckerAdapter, type Node, type SourceFile, type VariableStatement } from "./tsapi.ts"

/** Of each module (its path), the declarations that a statement of its own exports (`export { f }`, `export { f as g }`, `export default f`), each
 * with a name under which the module has it (T-P6-643). A declaration that says `export` itself is not here (`exportNameOf`). */
export type ListedExports = ReadonlyMap<string, ReadonlyMap<string, string>>

interface View {
  readonly moduleSpecifier?: Node
  readonly exportClause?: Node & { readonly elements?: readonly Node[] }
  readonly isTypeOnly?: boolean
  readonly isExportEquals?: boolean
  readonly expression?: Node
  readonly name?: Node
  readonly propertyName?: Node
}
const viewOf = (node: Node): View => node as unknown as View
const textOf = (node: Node): string => (node as unknown as { readonly text: string }).text

/** The names are those of the module's own declarations: a name that a statement takes from another module is no declaration of this one, though the
 * module may have one that is called the same. */
export function listedExports(files: readonly SourceFile[], pathOf: (file: SourceFile) => string): ListedExports {
  const found = new Map<string, ReadonlyMap<string, string>>()
  for (const file of files) {
    const names = new Map<string, string>()
    // The first that names it: each is the same value. A `.` parts the class and its member where a member is called.
    const add = (local: Node, name: string): void => void (names.has(textOf(local)) || name.includes(".") || names.set(textOf(local), name))
    ;(file as unknown as Node).forEachChild((statement) => {
      const view = viewOf(statement)
      if (statement.kind === SyntaxKind.ExportAssignment && view.isExportEquals !== true && view.expression?.kind === SyntaxKind.Identifier) add(view.expression, "default")
      if (statement.kind !== SyntaxKind.ExportDeclaration || view.moduleSpecifier !== undefined || view.isTypeOnly === true) return
      for (const element of view.exportClause?.elements ?? []) {
        const { isTypeOnly, propertyName, name } = viewOf(element)
        if (isTypeOnly !== true) add(propertyName ?? name!, textOf(name!))
      }
    })
    if (names.size > 0) found.set(pathOf(file), names)
  }
  return found
}

/** Of each module (its path), the constructors and the static methods of its classes that code outside the class can call (T-P6-648), as `C.constructor`
 * and `C.of`, and as `C#m` the methods and the get accessors that it can call on an object of the class (T-P6-637): no private and no protected one, and not the constructor of an abstract class. A class without a constructor of its own has that of its
 * base; when nobody can say which one that is, it is not here. The TSIR has all of them alike. */
export type CallableMembers = ReadonlyMap<string, ReadonlySet<string>>

const HIDING: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PrivateKeyword, SyntaxKind.ProtectedKeyword])
const hides = (member: Node): boolean => modifiersOf(member).some(({ kind }) => HIDING.has(kind))
const isClass = (node: Node | undefined): node is Node => node !== undefined && (node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression)

interface ClassView {
  readonly name?: Node
  readonly members: readonly Node[]
  readonly heritageClauses?: readonly { readonly token: SyntaxKind; readonly types: readonly { readonly expression: Node }[] }[]
}

function isConstructible(adapter: CheckerAdapter, node: Node, seen: ReadonlySet<Node> = new Set()): boolean {
  const { members, heritageClauses = [] } = node as unknown as ClassView
  const own = members.filter(({ kind }) => kind === SyntaxKind.Constructor)
  if (own.length > 0) return !own.some(hides)
  const base = heritageClauses.find(({ token }) => token === SyntaxKind.ExtendsKeyword)?.types[0]?.expression
  if (base === undefined) return true
  const symbol = certain(() => adapter.symbolAt(base))
  const declared = symbol === undefined ? undefined : certain(() => adapter.primaryDeclaration(adapter.canonicalSymbol(symbol)))
  return isClass(declared) && !seen.has(declared) && isConstructible(adapter, declared, new Set([...seen, declared]))
}

/** The classes that a statement of a module declares, with their names: `class C {}` and `const C = class {}`. */
function classesOf(statement: Node): readonly (readonly [Node, Node])[] {
  if (statement.kind === SyntaxKind.VariableStatement) {
    return (statement as VariableStatement).declarationList.declarations.flatMap(({ name, initializer }) => {
      const value = initializer as Node | undefined
      return name.kind === SyntaxKind.Identifier && isClass(value) ? [[name as Node, value] as const] : []
    })
  }
  const { name } = statement as unknown as ClassView
  return isClass(statement) && name !== undefined ? [[name, statement]] : []
}

export function callableMembers(adapter: CheckerAdapter, files: readonly SourceFile[], pathOf: (file: SourceFile) => string): CallableMembers {
  const found = new Map<string, ReadonlySet<string>>()
  for (const file of files) {
    const names = new Set<string>()
    const add = (name: Node, node: Node): void => {
      try {
        if (!modifiersOf(node).some(({ kind }) => kind === SyntaxKind.AbstractKeyword) && isConstructible(adapter, node)) names.add(`${textOf(name)}.constructor`)
      } catch {
        // The checker does not say which class the base is.
      }
      for (const member of (node as unknown as ClassView).members) {
        const key = viewOf(member).name
        if (key?.kind !== SyntaxKind.Identifier || hides(member)) continue
        if (modifiersOf(member).some(({ kind }) => kind === SyntaxKind.StaticKeyword)) names.add(`${textOf(name)}.${textOf(key)}`)
        else if (member.kind === SyntaxKind.MethodDeclaration || member.kind === SyntaxKind.GetAccessor) names.add(`${textOf(name)}#${textOf(key)}`)
      }
    }
    ;(file as unknown as Node).forEachChild((statement) => { for (const [name, node] of classesOf(statement)) add(name, node) })
    if (names.size > 0) found.set(pathOf(file), names)
  }
  return found
}
