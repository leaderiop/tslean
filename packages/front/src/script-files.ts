import type { Assumption, SourceSpan } from "@ts-lean/tsir"
import type { CheckerAdapter, Node, SourceFile, SymbolRef } from "./tsapi.ts"
import { SyntaxKind, certain, isEsLibraryPath, isTypeNode } from "./tsapi.ts"
import { isAssignmentTarget, isDeclaredName, isFunctionLike, outermost, strip } from "./lower/syntax-shape.ts"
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

type Children = Node & { readonly name?: Node; readonly propertyName?: Node; readonly modifiers?: readonly Node[]; readonly token?: SyntaxKind; readonly text?: string; forEachChild(visit: (child: Node) => void): void }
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
/** They stand for a value, and no declaration says so. */
const WITHOUT_DECLARATION: ReadonlySet<string> = new Set(["undefined", "arguments"])
/** The library of a page, and that of the language. */
const isOfThePage = (path: string): boolean => isEsLibraryPath(path) && /[\\/]lib\.(?:dom|webworker|scripthost)\b[^\\/]*$/i.test(path)
const isOfTheLanguage = (path: string): boolean => isEsLibraryPath(path) && !isOfThePage(path)

interface Access {
  readonly expression: Node
  readonly argumentExpression?: Node
}

/** The files without import and export of a program. */
export interface ScriptFiles {
  readonly files: readonly string[]
  /** What they declare, at any depth. */
  readonly names: ReadonlySet<string>
  /** Code of the program could change the one scope that a page gives such files. */
  readonly isReached: boolean
}

/**
 * The files without import and export of which it matters that each is a module of its own, as Node loads it. A web page can load them as scripts, in
 * one scope, and then code can change what one of them declares, from another file or as a property of the global object. **The default is that it
 * matters.** It does not where there is one such file and every name that the program uses is its own, one that it imports, or one of the language that
 * does not give the global object and does not make code. A member that only a page has counts, whatever object it is read from, and so does each member
 * of `any`: an event and an element lead to the global object. What the program writes to an object that the source does not show is asked in
 * {@link scriptFilesAssumption}.
 */
export function scriptFiles(files: ReadonlyArray<SourceFile>, adapter: CheckerAdapter, shown: (path: string) => string): ScriptFiles {
  const scripts = files.filter(isScript)
  const names = new Set<string>()
  for (const file of scripts) declaredNames(file, names)
  return { files: scripts.map(({ fileName }) => shown(fileName)), names, isReached: scripts.length > 1 || (scripts.length === 1 && files.some((file) => reachesGlobals(file, adapter))) }
}

function reachesGlobals(file: SourceFile, adapter: CheckerAdapter): boolean {
  let found = false
  const visit = (node: Node): void => {
    // (`C` of `extends C` is a value, and the checker counts it as a type node.)
    const isValue = node.kind === SyntaxKind.ExpressionWithTypeArguments && seen(node.parent).token !== SyntaxKind.ImplementsKeyword
    if (found || (isTypeNode(node) && !isValue) || node.kind === SyntaxKind.InterfaceDeclaration || node.kind === SyntaxKind.TypeAliasDeclaration) return
    if (node.kind === SyntaxKind.ThisKeyword ? isGlobalThis(node, file) : (node.kind === SyntaxKind.Identifier && isOpen(node, adapter)) || isMemberOfPage(node, adapter)) found = true
    else seen(node).forEachChild(visit)
  }
  visit(file)
  return found
}
/** The name could give the global object. (`eval` and `Function` are among the `writes` of {@link scriptFilesAssumption}.) */
function isOpen(node: Node, adapter: CheckerAdapter): boolean {
  // `{ globalThis }` hands the object on.
  const isShorthand = node.parent.kind === SyntaxKind.ShorthandPropertyAssignment
  if ((isDeclaredName(node) && !isShorthand) || LABELS.has(node.parent.kind)) return false
  const text = seen(node).text!
  const symbol = certain(() => (isShorthand ? adapter.shorthandValueSymbol(node.parent) : adapter.symbolAt(node)))
  if (isOfTheProgram(symbol, adapter) || WITHOUT_DECLARATION.has(text)) return false
  if (GLOBAL_OBJECTS.has(text)) return !readsTheLanguage(node, adapter)
  if (text === "console") return accessOf(node) === undefined
  return !isDeclaredByTheLanguage(symbol, adapter)
}
/** `node` takes a member out of an object, and only the library of a page declares it, or the object is `any`. */
function isMemberOfPage(node: Node, adapter: CheckerAdapter): boolean {
  if (isAccess(node)) {
    const object = strip((node as unknown as Access).expression)
    // (What `console` has is harmless, and it stands in the library of a page.)
    return seen(object).text !== "console" && isPageMember(object, nameOf(keyOf(node), node.kind === SyntaxKind.PropertyAccessExpression, adapter), adapter)
  }
  // `const { write } = document` and `({ write } = document)`
  if (node.kind === SyntaxKind.BindingElement && node.parent.kind === SyntaxKind.ObjectBindingPattern) return isPageMember(node.parent, patternName(node, adapter), adapter)
  if ((node.kind !== SyntaxKind.PropertyAssignment && node.kind !== SyntaxKind.ShorthandPropertyAssignment) || !isAssignmentTarget(node.parent)) return false
  // What comes to a pattern inside another one, or to that of a loop, is not asked.
  const { operatorToken, right } = outermost(node.parent).parent as unknown as { readonly operatorToken?: Node; readonly right?: Node }
  return operatorToken === undefined || isPageMember(right!, patternName(node, adapter), adapter)
}
function patternName(element: Node, adapter: CheckerAdapter): string | undefined {
  const name = seen(element).propertyName ?? seen(element).name!
  return nameOf(name, name.kind === SyntaxKind.Identifier, adapter)
}
/** The text of a key, also where a constant holds it. */
function nameOf(key: Node, isName: boolean, adapter: CheckerAdapter): string | undefined {
  if (isName || key.kind === SyntaxKind.StringLiteral) return seen(key).text
  const type = certain(() => adapter.typeAt(key.kind === SyntaxKind.ComputedPropertyName ? (key as unknown as Access).expression : key))
  const value = type === undefined ? undefined : certain(() => adapter.literalValue(type))
  return typeof value === "string" ? value : undefined
}
function isPageMember(object: Node, name: string | undefined, adapter: CheckerAdapter): boolean {
  const type = certain(() => adapter.typeAt(object))
  if (type === undefined || certain(() => adapter.typeFacts(type)).has("any") || certain(() => adapter.typeFacts(type)).has("error")) return true
  const symbol = name === undefined ? undefined : certain(() => adapter.propertyNamed(adapter.nonNullable(type) ?? type, name))
  const paths = symbol === undefined ? [] : certain(() => adapter.declarationPaths(symbol))
  return paths.length > 0 && paths.every(isOfThePage)
}
const LABELS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.LabeledStatement, SyntaxKind.BreakStatement, SyntaxKind.ContinueStatement])
const isOfTheProgram = (symbol: SymbolRef | undefined, adapter: CheckerAdapter): boolean =>
  symbol !== undefined && certain(() => adapter.declarationsOf(symbol)).some((declaration) => !certain(() => adapter.sourceFileOf(declaration))!.isDeclarationFile && !isAmbient(declaration))
const isDeclaredByTheLanguage = (symbol: SymbolRef | undefined, adapter: CheckerAdapter): boolean =>
  symbol !== undefined && certain(() => adapter.declarationsOf(symbol)).some((declaration) => isOfTheLanguage(certain(() => adapter.sourceFileOf(declaration))!.fileName))
/** The access to a member of `object`. */
function accessOf(object: Node): Node | undefined {
  const access = outermost(object).parent
  return isAccess(access) ? access : undefined
}
const isAccess = (node: Node): boolean => node.kind === SyntaxKind.PropertyAccessExpression || node.kind === SyntaxKind.ElementAccessExpression
const keyOf = (access: Node): Node => (access.kind === SyntaxKind.PropertyAccessExpression ? seen(access).name! : (access as unknown as Access).argumentExpression!)
/** `globalThis.Math` and `globalThis["Math"]`. The names of the global object are none of the language here: nothing in its library declares them. */
function readsTheLanguage(object: Node, adapter: CheckerAdapter): boolean {
  const access = accessOf(object)
  return access !== undefined && isDeclaredByTheLanguage(certain(() => adapter.symbolAt(keyOf(access))), adapter)
}
/** The `this` of a script is the global object, and so is that of its functions where nothing else is given. The code of a module and of a class is strict. */
function isGlobalThis(node: Node, file: SourceFile): boolean {
  for (let at: Node | undefined = node.parent; at !== undefined; at = at.parent) {
    if (at.kind === SyntaxKind.ClassDeclaration || at.kind === SyntaxKind.ClassExpression) return false
    if (isFunctionLike(at) && at.kind !== SyntaxKind.ArrowFunction && !isScript(file)) return false
  }
  return true
}

/** The entry of the report on such files, which a module that is one of them carries. `writes`: where the program writes to an object that the source does
 * not show, or could make code (T-P6-490). One that writes a member by a name that no such file declares changes none of them. */
export function scriptFilesAssumption({ files, names, isReached }: ScriptFiles, writes: readonly Node[], span: SourceSpan): Assumption | undefined {
  const changesOne = (at: Node): boolean => {
    const key = isAccess(at) && isWritten(at) ? keyOf(at) : undefined
    const text = key?.kind === SyntaxKind.StringLiteral || key?.kind === SyntaxKind.Identifier && at.kind === SyntaxKind.PropertyAccessExpression ? seen(key).text : undefined
    return text === undefined || names.has(text)
  }
  if (!files.includes(span.file) || !(isReached || writes.some(changesOne))) return undefined
  const more = files.length > NAMED_SCRIPTS ? ` and ${files.length - NAMED_SCRIPTS} more` : ""
  const note = `each file without import and export is a module of its own, as Node loads it (EL-COMP-008, ASSUMED): ${files.slice(0, NAMED_SCRIPTS).join(", ")}${more}. A web page that loads such files as scripts gives them one scope, where code can change what they declare from another file or through the global object`
  return { id: SCRIPT_FILES_ID as Assumption["id"], k: "external", span, note }
}
