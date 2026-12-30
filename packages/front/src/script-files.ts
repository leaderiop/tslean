import type { Assumption, SourceSpan } from "@ts-lean/tsir"
import type { CheckerAdapter, Node, SourceFile } from "./tsapi.ts"
import { SyntaxKind, certain, isEsLibraryPath, isTypeNode } from "./tsapi.ts"
import { MAKERS_OF_CODE } from "./lower/built-in-unshown.ts"
import { isDeclaredName, isFunctionLike, outermost } from "./lower/syntax-shape.ts"
import { isWritten } from "./lower/written-names.ts"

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

/* ---------------- what is assumed of the files that are accepted (T-P6-687) ---------------- */

export const SCRIPT_FILES_ID = "a:script-files.1"
/** At most this many files are named in the entry (the rest are counted). */
const NAMED_SCRIPTS = 5
const GLOBAL_OBJECTS: ReadonlySet<string> = new Set(["globalThis", "window", "self", "global"])

interface Access {
  readonly argumentExpression?: Node
}

/**
 * The files without import and export of which it matters that each is a module of its own, as Node loads it. A web page can load them as scripts, in
 * one scope, and then the code of another file can change what one of them declares. That needs a second such file, or code that reaches the global
 * object by a name that the source does not show: `eval`, `Function`, and each use of the global object but the read of a named property.
 */
export function scriptsOfOneScope(files: ReadonlyArray<SourceFile>, adapter: CheckerAdapter): ReadonlyArray<string> {
  const scripts = files.filter(isScript)
  if (scripts.length === 0 || (scripts.length === 1 && !files.some((file) => reachesGlobals(file, adapter)))) return []
  return scripts.map(({ fileName }) => fileName)
}

function reachesGlobals(file: SourceFile, adapter: CheckerAdapter): boolean {
  let found = false
  const visit = (node: Node): void => {
    if (found || isTypeNode(node) || node.kind === SyntaxKind.InterfaceDeclaration || node.kind === SyntaxKind.TypeAliasDeclaration) return
    if (node.kind === SyntaxKind.ThisKeyword ? isOfTheFile(node) && !isPlainRead(node) : node.kind === SyntaxKind.Identifier && isGlobalUse(node, adapter)) found = true
    else seen(node).forEachChild(visit)
  }
  visit(file)
  return found
}
function isGlobalUse(node: Node, adapter: CheckerAdapter): boolean {
  const text = seen(node).text!
  if (!MAKERS_OF_CODE.has(text) && !GLOBAL_OBJECTS.has(text)) return false
  // `{ globalThis }` hands the object on. The `global` of `declare global` and of `regexp.global` is no use of it.
  const isShorthand = node.parent.kind === SyntaxKind.ShorthandPropertyAssignment
  if (GLOBAL_OBJECTS.has(text) && isDeclaredName(node) && !isShorthand) return false
  // Not a name of the program, or a key of an object in it: `self` is a common one.
  const symbol = certain(() => (isShorthand ? adapter.shorthandValueSymbol(node.parent) : adapter.symbolAt(node)))
  if (symbol !== undefined && certain(() => adapter.declarationsOf(symbol)).some((declaration) => !certain(() => adapter.sourceFileOf(declaration))!.isDeclarationFile && !isAmbient(declaration))) return false
  return MAKERS_OF_CODE.has(text) || !isPlainRead(node)
}
/** `globalThis.name` and `globalThis["name"]`, not written, where the name is not the global object again or a maker of code. */
function isPlainRead(object: Node): boolean {
  const access = outermost(object).parent
  if ((access.kind !== SyntaxKind.PropertyAccessExpression && access.kind !== SyntaxKind.ElementAccessExpression) || isWritten(access)) return false
  const key = access.kind === SyntaxKind.PropertyAccessExpression ? seen(access).name! : (access as unknown as Access).argumentExpression!
  const text = key.kind === SyntaxKind.Identifier && access.kind === SyntaxKind.ElementAccessExpression ? undefined : seen(key).text
  return text !== undefined && !GLOBAL_OBJECTS.has(text) && !MAKERS_OF_CODE.has(text)
}
/** A `this` of the file itself is the global object in a script. */
function isOfTheFile(node: Node): boolean {
  for (let at: Node | undefined = node.parent; at !== undefined; at = at.parent) {
    if ((isFunctionLike(at) && at.kind !== SyntaxKind.ArrowFunction) || at.kind === SyntaxKind.ClassDeclaration || at.kind === SyntaxKind.ClassExpression) return false
  }
  return true
}

/** The entry of the report on `scripts`, which a module that is one of them carries. */
export function scriptFilesAssumption(scripts: readonly string[], span: SourceSpan): Assumption | undefined {
  if (!scripts.includes(span.file)) return undefined
  const more = scripts.length > NAMED_SCRIPTS ? ` and ${scripts.length - NAMED_SCRIPTS} more` : ""
  const note = `each file without import and export is a module of its own, as Node loads it (EL-COMP-008, ASSUMED): ${scripts.slice(0, NAMED_SCRIPTS).join(", ")}${more}. A web page that loads such files as scripts gives them one scope, and the code of another file can then change what they declare`
  return { id: SCRIPT_FILES_ID as Assumption["id"], k: "external", span, note }
}
