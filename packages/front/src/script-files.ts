import type { CheckerAdapter, Node, SourceFile } from "./tsapi.ts"
import { SyntaxKind, certain, isEsLibraryPath, isTypeNode } from "./tsapi.ts"

/**
 * The names that files without import and export give each other (T-P6-563, ADR-EL-006).
 *
 * TypeScript takes such a file for a script: what it declares is global, in every file of the program, and is one with a global of
 * the library that has the same name. Node loads each file as a module, where the name is local. So a use from another file means
 * something else when the program runs: a global of Node, or none. And in the file itself the name is its own for Node, and the
 * library's too for the checker.
 */

/** A name whose declaration is not the one that it has when the program runs. */
export interface SharedName {
  readonly file: string
  readonly name: string
  readonly pos: number
  readonly end: number
  /** The file without import and export that declares it; `file` itself where another file declares the name too. */
  readonly declaredIn: string
  /** The other file then. */
  readonly also?: string
}

type Children = Node & { readonly name?: Node; readonly modifiers?: readonly Node[]; readonly token?: SyntaxKind; readonly text?: string; forEachChild(visit: (child: Node) => void): void }
const seen = (node: Node): Children => node as Children

/** What declares a name that has a value. A class and an enum are a type too. */
const DECLARES_VALUE: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.VariableDeclaration, SyntaxKind.BindingElement, SyntaxKind.FunctionDeclaration, SyntaxKind.ClassDeclaration, SyntaxKind.EnumDeclaration, SyntaxKind.ModuleDeclaration,
  SyntaxKind.ImportEqualsDeclaration,
])

/** Below `declare` nothing runs, and a use of it is refused as one of a declaration file is. */
function isAmbient(declaration: Node): boolean {
  for (let at: Node | undefined = declaration; at !== undefined; at = at.parent) {
    if (seen(at).modifiers?.some(({ kind }) => kind === SyntaxKind.DeclareKeyword) === true) return true
  }
  return false
}

const isScript = (file: SourceFile): boolean => file.externalModuleIndicator === undefined && !file.isDeclarationFile && !file.fileName.endsWith(".json")

/** Every name that the file declares with a value, at any depth: more than are global, for a search by text. */
function declaredNames(file: SourceFile, into: Set<string>): void {
  const visit = (node: Node): void => {
    const { name } = seen(node)
    if (DECLARES_VALUE.has(node.kind) && name?.kind === SyntaxKind.Identifier) into.add(seen(name).text!)
    seen(node).forEachChild(visit)
  }
  visit(file)
}

/** The identifiers of `names` that stand for a value: not in a type, and not where they are declared. */
function usesOf(file: SourceFile, names: ReadonlySet<string>): readonly Node[] {
  const uses: Node[] = []
  const visit = (node: Node): void => {
    // `C` of `extends C` and `make<number>` are values, and the checker counts both as type nodes.
    const isValue = node.kind === SyntaxKind.ExpressionWithTypeArguments && seen(node.parent).token !== SyntaxKind.ImplementsKeyword
    if ((isTypeNode(node) && !isValue) || node.kind === SyntaxKind.InterfaceDeclaration || node.kind === SyntaxKind.TypeAliasDeclaration) return
    if (node.kind === SyntaxKind.Identifier) {
      const declares = DECLARES_VALUE.has(node.parent.kind) && seen(node.parent).name === node
      if (!declares && names.has(seen(node).text!)) uses.push(node)
      return
    }
    seen(node).forEachChild(visit)
  }
  visit(file)
  return uses
}

/** The uses of a shared name, the first of each name in each file. `files`: every file of the program that runs. */
export function sharedNames(files: ReadonlyArray<SourceFile>, adapter: CheckerAdapter): ReadonlyArray<SharedName> {
  const names = new Set<string>()
  for (const file of files) if (isScript(file)) declaredNames(file, names)
  if (names.size === 0) return []
  return files.flatMap((file) => {
    const found = new Map<string, SharedName>()
    const uses = usesOf(file, names)
    // A panic of the checker is no answer: read as one, it would leave a use out in silence.
    const symbols = certain(() => adapter.symbolsAt(uses))
    uses.forEach((node, index) => {
      const name = seen(node).text!
      // `{ G }` names a property, and the value is another symbol.
      const symbol = node.parent.kind === SyntaxKind.ShorthandPropertyAssignment ? certain(() => adapter.shorthandValueSymbol(node.parent)) : symbols[index]
      if (symbol === undefined || found.has(name)) return
      const declarations = certain(() => adapter.declarationsOf(symbol)).filter(({ kind }) => DECLARES_VALUE.has(kind))
      const fileOf = (declaration: Node): SourceFile => certain(() => adapter.sourceFileOf(declaration))!
      const running = declarations.filter((declaration) => isScript(fileOf(declaration)) && !isAmbient(declaration)).map((declaration) => fileOf(declaration).fileName)
      const elsewhere = running.find((other) => other !== file.fileName)
      // The library's name is lowered as the library's. What the program itself only declares (`declare global`) adds a type to the value.
      const also = elsewhere ?? declarations.map((declaration) => fileOf(declaration).fileName).find((other) => isEsLibraryPath(other) || other.includes("/node_modules/"))
      const place = { file: file.fileName, name, pos: node.getStart(file), end: node.end }
      if (running.includes(file.fileName)) {
        if (also !== undefined) found.set(name, { ...place, declaredIn: file.fileName, also })
      } else if (elsewhere !== undefined) found.set(name, { ...place, declaredIn: elsewhere })
    })
    return [...found.values()]
  })
}
