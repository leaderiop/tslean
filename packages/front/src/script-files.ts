import type { Assumption, SourceSpan } from "@ts-lean/tsir"
import type { CheckerAdapter, Node, SourceFile, SymbolRef, TypeRef } from "./tsapi.ts"
import { SyntaxKind, certain, isEsLibraryPath, isTypeNode } from "./tsapi.ts"
import { isAssignmentTarget, isDeclaredName, isFunctionLike } from "./lower/syntax-shape.ts"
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
/** Names that give code or the global object, although the language declares them. */
const NOT_HARMLESS: ReadonlySet<string> = new Set(["eval", "Function", "constructor", "Reflect", "Proxy", "globalThis", "__proto__"])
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
 * matters.** It does not where there is one such file and {@link Harmless} knows each name and each member that the program reads. What the program
 * writes to an object that the source does not show is asked in {@link scriptFilesAssumption}.
 */
export function scriptFiles(files: ReadonlyArray<SourceFile>, adapter: CheckerAdapter, shown: (path: string) => string): ScriptFiles {
  const scripts = files.filter(isScript)
  const names = new Set<string>()
  for (const file of scripts) declaredNames(file, names)
  return { files: scripts.map(({ fileName }) => shown(fileName)), names, isReached: scripts.length > 1 || (scripts.length === 1 && !files.every((file) => new Harmless(adapter, file).all())) }
}

/** What is known to lead neither to the global object nor to code that is made of a text: names and members that the program declares, and those of the
 * language but {@link NOT_HARMLESS}, whose values have a type that says what they are. There is no list of what is harmful: such a list is never whole. */
class Harmless {
  readonly #adapter: CheckerAdapter
  readonly #file: SourceFile
  constructor(adapter: CheckerAdapter, file: SourceFile) {
    this.#adapter = adapter
    this.#file = file
  }

  all(): boolean {
    return this.#below(this.#file, false)
  }
  #below(node: Node, inType: boolean): boolean {
    let isHarmless = true
    seen(node).forEachChild((child) => {
      // (`C` of `class D extends C` is a value, and the checker counts it as a type node.)
      const isValue = child.kind === SyntaxKind.ExpressionWithTypeArguments && node.parent.kind !== SyntaxKind.InterfaceDeclaration && seen(node).token !== SyntaxKind.ImplementsKeyword
      const isType = !isValue && (inType || isTypeNode(child))
      isHarmless &&= (isType ? this.#type(child) : this.#value(child)) && this.#below(child, isType)
    })
    return isHarmless
  }

  #type(node: Node): boolean {
    if (node.kind === SyntaxKind.AnyKeyword || node.kind === SyntaxKind.UnknownKeyword || node.kind === SyntaxKind.ObjectKeyword) return false
    if (node.kind !== SyntaxKind.Identifier || isDeclaredName(node)) return true
    const { text } = seen(node)
    // (`as const` has a name that is none.)
    return text === "const" || (!NOT_HARMLESS.has(text!) && this.#isKnown(certain(() => this.#adapter.symbolAt(node))))
  }
  #value(node: Node): boolean {
    switch (node.kind) {
      case SyntaxKind.ThisKeyword:
        return !isGlobalThis(node, this.#file)
      case SyntaxKind.Identifier: {
        const isShorthand = node.parent.kind === SyntaxKind.ShorthandPropertyAssignment
        if ((isDeclaredName(node) && !isShorthand) || LABELS.has(node.parent.kind)) return true
        const text = seen(node).text!
        if (WITHOUT_DECLARATION.has(text)) return true
        return !NOT_HARMLESS.has(text) && this.#isKnown(certain(() => (isShorthand ? this.#adapter.shorthandValueSymbol(node.parent) : this.#adapter.symbolAt(node)))) && this.#hasKnownType(node)
      }
      case SyntaxKind.PropertyAccessExpression:
        return this.#isKnownMember(seen(node).name!, () => certain(() => this.#adapter.symbolAt(seen(node).name!))) && this.#hasKnownType(node)
      case SyntaxKind.ElementAccessExpression: {
        const { expression, argumentExpression } = node as unknown as Access
        const key = certain(() => this.#adapter.typeAt(argumentExpression!))
        return ((key !== undefined && this.#adapter.typeFacts(key).has("numberLike")) || this.#isKnownMember(argumentExpression!, (name) => this.#memberOf(expression, name))) && this.#hasKnownType(node)
      }
      case SyntaxKind.BindingElement: {
        if (node.parent.kind !== SyntaxKind.ObjectBindingPattern) return true
        const { propertyName, name, dotDotDotToken } = node as unknown as { readonly propertyName?: Node; readonly name: Node; readonly dotDotDotToken?: Node }
        return dotDotDotToken === undefined && this.#isKnownMember(propertyName ?? name, (text) => this.#memberOf(node.parent, text))
      }
      case SyntaxKind.ObjectLiteralExpression:
        // The checker does not say from what an assigned pattern takes its members.
        return !isAssignmentTarget(node)
      default:
        return true
    }
  }

  #isKnownMember(key: Node, member: (name: string) => SymbolRef | undefined): boolean {
    const names = this.#namesOf(key)
    return names.every((name) => name !== undefined && !NOT_HARMLESS.has(name) && this.#isKnown(member(name)))
  }
  /** The texts that a key can have: a name has one, and another key those of its type. `undefined` for one that is not known. */
  #namesOf(key: Node): readonly (string | undefined)[] {
    if (key.kind === SyntaxKind.PrivateIdentifier || key.kind === SyntaxKind.StringLiteral || (key.kind === SyntaxKind.Identifier && key.parent.kind !== SyntaxKind.ElementAccessExpression)) return [seen(key).text]
    const type = certain(() => this.#adapter.typeAt(key.kind === SyntaxKind.ComputedPropertyName ? (key as unknown as Access).expression : key))
    return type === undefined ? [undefined] : certain(() => this.#adapter.unionParts(type)).map((part) => {
      const value = certain(() => this.#adapter.literalValue(part))
      return typeof value === "string" ? value : undefined
    })
  }
  #memberOf(object: Node, name: string): SymbolRef | undefined {
    const type = certain(() => this.#adapter.typeAt(object))
    return type === undefined ? undefined : certain(() => this.#adapter.propertyNamed(this.#adapter.nonNullable(type) ?? type, name))
  }

  /** The program or the language declares it, and a page does not. */
  #isKnown(symbol: SymbolRef | undefined): boolean {
    if (symbol === undefined) return false
    const declarations = certain(() => this.#adapter.declarationsOf(this.#adapter.canonicalSymbol(symbol)))
    const pathOf = (declaration: Node): string => certain(() => this.#adapter.sourceFileOf(declaration))!.fileName
    return !declarations.some((one) => isOfThePage(pathOf(one))) && declarations.some((one) => isOfTheLanguage(pathOf(one)) || (!certain(() => this.#adapter.sourceFileOf(one))!.isDeclarationFile && !isAmbient(one)))
  }
  #hasKnownType(node: Node): boolean {
    const type = certain(() => this.#adapter.typeAt(node))
    return type !== undefined && this.#isKnownType(type)
  }
  #isKnownType(type: TypeRef): boolean {
    const facts = this.#adapter.typeFacts(type)
    if (facts.has("union")) return certain(() => this.#adapter.unionParts(type)).every((part) => this.#isKnownType(part))
    if (facts.has("intersection")) return certain(() => this.#adapter.intersectionParts(type)).every((part) => this.#isKnownType(part))
    if (!facts.has("object")) return PRIMITIVE.some((fact) => facts.has(fact))
    const symbol = certain(() => this.#adapter.typeSymbol(type))
    return symbol === undefined || this.#isKnown(symbol)
  }
}
/** (The type `object`, a type parameter and what is not resolved have none of these.) */
const PRIMITIVE = ["stringLike", "numberLike", "bigintLike", "booleanLike", "esSymbolLike", "undefined", "null", "void", "never"] as const
const LABELS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.LabeledStatement, SyntaxKind.BreakStatement, SyntaxKind.ContinueStatement])
/** The `this` of a script is the global object, and so is that of its functions where nothing else is given. The code of a module and of a class is strict. */
function isGlobalThis(node: Node, file: SourceFile): boolean {
  for (let at: Node | undefined = node.parent; at !== undefined; at = at.parent) {
    if (at.kind === SyntaxKind.ClassDeclaration || at.kind === SyntaxKind.ClassExpression) return false
    if (isFunctionLike(at) && at.kind !== SyntaxKind.ArrowFunction && !isScript(file)) return false
  }
  return true
}
const isAccess = (node: Node): boolean => node.kind === SyntaxKind.PropertyAccessExpression || node.kind === SyntaxKind.ElementAccessExpression
const keyOf = (access: Node): Node => (access.kind === SyntaxKind.PropertyAccessExpression ? seen(access).name! : (access as unknown as Access).argumentExpression!)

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
