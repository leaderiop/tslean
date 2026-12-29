import { SyntaxKind, type Node, type SourceFile } from "./tsapi.ts"

/** Of each module (its path), the declarations that a statement of its own exports (`export { f }`, `export { f as g }`, `export default f`), each
 * with a name under which the module has it (T-P6-643). A declaration that says `export` itself is not here (`exportNameOf`). */
export type ListedExports = ReadonlyMap<string, ReadonlyMap<string, string>>

/** The ids of the types that the classes of the program declare (T-P6-647): a class at the top level of a module, the only one whose objects are
 * extracted. In the TSIR such a type is a record like any other. */
export function classTypes(files: readonly SourceFile[], pathOf: (file: SourceFile) => string): ReadonlySet<string> {
  const found = new Set<string>()
  for (const file of files) {
    ;(file as unknown as Node).forEachChild((statement) => {
      const { name } = viewOf(statement)
      if (statement.kind === SyntaxKind.ClassDeclaration && name !== undefined) found.add(`t:${pathOf(file)}#${textOf(name)}`)
    })
  }
  return found
}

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
