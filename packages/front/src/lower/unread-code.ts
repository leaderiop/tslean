import type { Assumption, SourceSpan, TsirProgram } from "@ts-lean/tsir"
import { idName, pushAll } from "@ts-lean/tsir"
import { listOfPlaces, placeInFile } from "../foreign-writes.ts"
import { declarationPackage, isEsLibraryPath } from "../origin.ts"
import { CheckerPanicError, SyntaxKind, certain, type CheckerAdapter, type Node, type SourceFile, type SymbolRef, type VariableStatement } from "../tsapi.ts"
import { memberAround } from "./built-in-source.ts"
import { NODE_GLOBAL_MEMBERS } from "./node-global-members.ts"
import { NODE_GLOBALS, NODE_GLOBALS_ELSEWHERE } from "./node-globals.ts"
import { isOfNode, startsCode } from "./node-modules.ts"
import { projectCode } from "./project-code.ts"
import { children, handedOn, hasModifier, isAssignmentTarget, isDeclaredName, isFunctionLike, outermost, same, strip, textOf } from "./syntax-shape.ts"

/** Code that a program runs and that nobody read (T-P6-521, EL-COMP-005 §2.1): a package, the code behind a declaration that the project wrote, a global
 * that is neither of the language nor of Node, another process or thread, and a text that is run as code.
 *
 * Such code needs no name of what it writes: a package that runs a text, or that loads a module a second time, reaches each list and object of the
 * project, and no type stops it. The question is therefore not what the program hands to it. It is whether the program reaches such code at all, and
 * then every claim that rests on module state rests on the condition too.
 *
 * The rule asks what is harmless, and everything else is such code. An import that Node keeps is harmless where it loads a file that was read or a module
 * of Node; a name, where a file that was read declares it with its value, or it is one of the language or of Node; a member of an object that the language
 * or Node gives, where the library declares it or Node 26.13.0 has it. */
export interface UnreadCode {
  readonly what: string
  readonly at: Node
}

const UNREAD_CODE = "a:unread-code"
/** Of every claim of such a program: a debugger changes a local, a number and the source of a function too. */
const BY_DEBUGGER = `${UNREAD_CODE}.debugger`

/** The library calls them with a text as with a function, and a host that is no Node runs the text. */
const TAKES_A_TEXT: ReadonlySet<string> = new Set(["setTimeout", "setInterval", "setImmediate"])
const TEXT = "a text that a timer can get in the place of a function"
/** Names of a CommonJS file. `require` is judged where it is called, and `module-init.ts` finds one that is handed on. `undefined` and `arguments` are
 * declared by nobody, and `NaN` and `Infinity` are numbers. */
const NO_HOST: ReadonlySet<string> = new Set(["require", "module", "exports", "__filename", "__dirname", "undefined", "arguments", "NaN", "Infinity", "globalThis"])

interface ImportView {
  readonly isTypeOnly?: boolean
  readonly moduleSpecifier?: Node
  readonly moduleReference?: Node & { readonly expression?: Node }
  readonly importClause?: Node & { readonly phaseModifier?: SyntaxKind }
  readonly expression?: Node
  readonly arguments?: readonly Node[]
}

/** Every place where the program reaches such code, but for a text that is run, which `module-init.ts` finds. In doubt a place is one.
 * `importHelpers`: the compiler writes an import of `tslib` into the files that need it. */
export function unreadCode(adapter: CheckerAdapter, sourceFiles: readonly SourceFile[], importHelpers: boolean): readonly UnreadCode[] {
  const code = projectCode(sourceFiles)
  const finder = new Finder(adapter, new Set(code.map(({ fileName }) => fileName.toLowerCase())), sourceFiles)
  const [first] = importHelpers ? code.flatMap((file) => children(file).slice(0, 1)) : []
  const helpers = first === undefined ? [] : [{ what: "the package `tslib`, by the option `importHelpers`", at: first }]
  return [...helpers, ...code.flatMap((file) => finder.of(file))]
}

/** `lib.dom.d.ts` and its kind speak of a host. */
const isLanguagePath = (path: string): boolean => isEsLibraryPath(path) && !/\/lib\.(?:dom|webworker|scripthost)\b[^/]*$/i.test(path)
const memberKey = (declaration: Node): string => `${(declaration.getSourceFile() as SourceFile).fileName}:${declaration.pos}`
const isType = ({ kind }: Node): boolean => kind === SyntaxKind.InterfaceDeclaration || kind === SyntaxKind.TypeAliasDeclaration
const isText = ({ kind }: Node): boolean => kind === SyntaxKind.StringLiteral || kind === SyntaxKind.NoSubstitutionTemplateLiteral
const isJsx = ({ kind }: Node): boolean => kind === SyntaxKind.JsxOpeningElement || kind === SyntaxKind.JsxSelfClosingElement || kind === SyntaxKind.JsxClosingElement
const isAccess = ({ kind }: Node): boolean => kind === SyntaxKind.PropertyAccessExpression || kind === SyntaxKind.ElementAccessExpression
const isCast = (node: Node): boolean => (node.kind === SyntaxKind.AsExpression || node.kind === SyntaxKind.TypeAssertionExpression) && textOf((node as unknown as { readonly type: { readonly typeName?: Node } }).type.typeName ?? node) !== "const"
/** The types of Node, and those that they give for `fetch` and its classes. */
const TYPES_OF_NODE: ReadonlySet<string> = new Set(["@types/node", "undici-types"])
const IS_GLOBAL_OBJECT: ReadonlySet<string> = new Set(["globalThis", "global"])
const HANDED_ON = "the global object, of which the source does not show what is read"
/** Node takes the import and the export of a type away. What it keeps makes the file a module of ES, which is strict. */
function isKeptAsModule(statement: Node): boolean {
  const view = statement as unknown as ImportView & { readonly isExportEquals?: boolean }
  if (statement.kind === SyntaxKind.ImportDeclaration) return view.importClause?.phaseModifier !== SyntaxKind.TypeKeyword
  if (statement.kind === SyntaxKind.ExportDeclaration) return view.isTypeOnly !== true
  if (statement.kind === SyntaxKind.ExportAssignment) return view.isExportEquals !== true
  return hasModifier(statement, SyntaxKind.ExportKeyword) && !isType(statement) && !hasModifier(statement, SyntaxKind.DeclareKeyword)
}
/** In code that is not strict, `this` is the global object wherever a function is called without an object, and nobody sees every call of a function that
 * is given away. Every function in a class is strict; a key in brackets and what the class extends stand in the function around it. */
function isLooseThis(node: Node): boolean {
  if (node.kind !== SyntaxKind.ThisKeyword || children(node.getSourceFile()).some(isKeptAsModule)) return false
  for (let at = memberAround(node)?.parent; at !== undefined; at = at.parent) if (at.kind === SyntaxKind.ClassDeclaration || at.kind === SyntaxKind.ClassExpression) return false
  return true
}
interface AccessView {
  readonly expression: Node
  readonly name?: Node
  readonly argumentExpression?: Node
}

class Finder {
  readonly #adapter: CheckerAdapter
  /** The files of the project whose code is read, by their paths in small letters. */
  readonly #read: ReadonlySet<string>
  /** The members that the project adds to a type, a namespace or a module of the library, of Node or of a package: by name, and each declaration. */
  readonly #added = new Set<string>()
  readonly #addedAt = new Set<string>()
  /** Whether a package adds the member to a type of others, by the id of its symbol. */
  readonly #byPackage = new Map<number, boolean>()

  constructor(adapter: CheckerAdapter, read: ReadonlySet<string>, sourceFiles: readonly SourceFile[]) {
    this.#adapter = adapter
    this.#read = read
    for (const file of sourceFiles) if (!this.#isOfOthers(file.fileName)) this.#findAdded(children(file))
  }

  #isOfOthers(path: string): boolean {
    return isEsLibraryPath(path) || declarationPackage(this.#adapter, path) !== undefined
  }

  #findAdded(statements: readonly Node[]): void {
    for (const statement of statements) {
      const view = statement as unknown as { readonly name?: Node; readonly members?: readonly Node[]; readonly body?: Node }
      if (statement.kind === SyntaxKind.InterfaceDeclaration || (statement.kind === SyntaxKind.ClassDeclaration && view.name !== undefined && isAmbient(statement))) this.#add(view.name!, view.members!)
      if (statement.kind !== SyntaxKind.ModuleDeclaration || view.body === undefined) continue
      const inside = view.body.kind === SyntaxKind.ModuleBlock ? children(view.body) : [view.body]
      this.#add(view.name!, inside.flatMap((each) => (each.kind === SyntaxKind.VariableStatement ? children((each as VariableStatement).declarationList) : [each])))
      this.#findAdded(inside)
    }
  }

  /** `owner` is declared outside of the project too, or is one of Node's by its name. */
  #add(owner: Node, declarations: readonly Node[]): void {
    const ofNode = NODE_GLOBALS.has(textOf(owner) ?? "") ? (NODE_GLOBAL_MEMBERS.get(textOf(owner)!) ?? new Set<string>()) : undefined
    const isOfOthers = this.#answered(() => {
      const symbol = certain(() => this.#adapter.symbolAt(owner))
      return symbol !== undefined && this.#adapter.declarationPaths(symbol).some((path) => this.#isOfOthers(path))
    }, true)
    if (ofNode === undefined && !isOfOthers) return
    for (const declaration of declarations) {
      const name = (declaration as unknown as { readonly name?: Node }).name
      const text = name === undefined ? undefined : textOf(name)
      if (text === undefined || isType(declaration) || ofNode?.has(text) === true) continue
      this.#added.add(text)
      this.#addedAt.add(memberKey(declaration))
    }
  }

  of(file: SourceFile): readonly UnreadCode[] {
    const found: UnreadCode[] = []
    const queue: Node[] = [file]
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      if ((node.kind >= SyntaxKind.FirstTypeNode && node.kind <= SyntaxKind.LastTypeNode) || node.kind === SyntaxKind.InterfaceDeclaration || node.kind === SyntaxKind.TypeAliasDeclaration || hasModifier(node, SyntaxKind.DeclareKeyword)) continue
      const what = this.#at(node)
      if (what !== undefined) found.push({ what, at: node })
      if (node.kind !== SyntaxKind.ImportDeclaration && (node.kind !== SyntaxKind.ExportDeclaration || isOfNoModule(node))) pushAll(queue, [...children(node)].reverse())
    }
    return found
  }

  #at(node: Node): string | undefined {
    // Whoever has the global object reaches every member that a host put there, so each place where it starts is judged, and not where it goes.
    if (this.#isGlobalObject(node) && (!isDeclaredName(node) || node.parent!.kind === SyntaxKind.ShorthandPropertyAssignment) && this.#isHandedOn(node)) return HANDED_ON
    const view = node as unknown as ImportView
    switch (node.kind) {
      case SyntaxKind.ImportDeclaration:
      case SyntaxKind.ExportDeclaration:
        // `import { type T } from "pkg"` runs the package: Node takes the names away and leaves the import.
        return view.moduleSpecifier === undefined || view.isTypeOnly === true || view.importClause?.phaseModifier === SyntaxKind.TypeKeyword ? undefined : this.#module(view.moduleSpecifier)
      case SyntaxKind.ImportEqualsDeclaration:
        return view.moduleReference?.expression === undefined || view.isTypeOnly === true ? undefined : this.#module(view.moduleReference.expression)
      case SyntaxKind.CallExpression: {
        const callee = strip(view.expression!)
        const [given] = view.arguments!.map(strip)
        if (given === undefined) return undefined
        if (isText(given) && (callee.kind === SyntaxKind.ImportKeyword || (callee.kind === SyntaxKind.Identifier && textOf(callee) === "require"))) return this.#module(given)
        return callee.kind === SyntaxKind.Identifier && TAKES_A_TEXT.has(textOf(callee)!) && !this.#isFunction(given) ? TEXT : undefined
      }
      case SyntaxKind.Identifier:
        // `<a />`: what JSX calls is judged at the element.
        if (node.parent !== undefined && isJsx(node.parent) && /^[a-z]/.test(textOf(node)!)) return undefined
        if (isDeclaredName(node) && node.parent?.kind !== SyntaxKind.ShorthandPropertyAssignment) return undefined
        return this.#global(node, textOf(node)!)
      case SyntaxKind.JsxOpeningElement:
      case SyntaxKind.JsxSelfClosingElement:
      case SyntaxKind.JsxFragment:
        return "the function that JSX calls"
      case SyntaxKind.ExportSpecifier: {
        const { propertyName, name, isTypeOnly } = node as unknown as { readonly propertyName?: Node; readonly name: Node; readonly isTypeOnly?: boolean }
        return isTypeOnly === true ? undefined : this.#global(propertyName ?? name, textOf(propertyName ?? name)!)
      }
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression:
        return this.#member(node)
      case SyntaxKind.AsExpression:
      case SyntaxKind.TypeAssertionExpression:
        return this.#underAnotherType(node)
      case SyntaxKind.VariableDeclaration: {
        const { type, initializer } = node as unknown as { readonly type?: Node; readonly initializer?: Node }
        const path = type?.kind === SyntaxKind.AnyKeyword && initializer !== undefined ? this.#hostPath(strip(initializer)) : undefined
        return path === undefined ? undefined : `\`${path}\` under a type that says nothing of it`
      }
      case SyntaxKind.StringLiteral:
      case SyntaxKind.NoSubstitutionTemplateLiteral:
        // `Reflect.get`, which is given the name as a text. A key in brackets is judged with its object.
        return node.parent?.kind === SyntaxKind.ElementAccessExpression ? undefined : this.#addedMember(textOf(node), undefined)
      case SyntaxKind.BindingElement: {
        const { propertyName, name } = node as unknown as { readonly propertyName?: Node; readonly name: Node }
        return this.#outOfPattern(node, propertyName ?? name)
      }
      case SyntaxKind.PropertyAssignment:
      case SyntaxKind.ShorthandPropertyAssignment:
        return isAssignmentTarget(node.parent!) ? this.#addedMember(textOf((node as unknown as { readonly name: Node }).name), undefined) : undefined
      default:
        return undefined
    }
  }

  /** The code that the module of this name is, if nobody read it. */
  #module(specifier: Node): string | undefined {
    const name = textOf(specifier) ?? ""
    if (isOfNode(name)) return startsCode(name) ? `another process or thread (\`${name}\`)` : undefined
    const paths = this.#answered(() => {
      const symbol = certain(() => this.#adapter.symbolAt(specifier))
      return symbol === undefined ? [] : this.#adapter.declarationPaths(symbol)
    }, [])
    if (paths.length > 0 && paths.every((path) => this.#read.has(path.toLowerCase()))) return undefined
    const from = paths.map((path) => declarationPackage(this.#adapter, path)).find((each) => each !== undefined)
    if (from !== undefined) return `the package \`${from.manifest?.name ?? from.installedAs}\``
    // `declare module "m"`, `m.d.ts` beside `m.js`, or a file that the checker does not know.
    return `the code of \`${name}\`, which the project only declares`
  }

  /** A global that is none of the language and none of Node: the host, or a script, put it there. */
  #global(identifier: Node, name: string): string | undefined {
    if (NODE_GLOBALS.has(name) || NODE_GLOBALS_ELSEWHERE.has(name) || NO_HOST.has(name)) return name === "Worker" && this.#isGlobal(identifier) ? `another thread (\`${name}\`)` : undefined
    return this.#isGlobal(identifier) ? `the global \`${name}\`, which the project only declares` : undefined
  }

  /** No file that is read declares the name with its value, and the language does not. */
  #isGlobal(identifier: Node): boolean {
    return this.#answered(() => {
      const isExported = identifier.parent?.kind === SyntaxKind.ExportSpecifier
      return this.#declarations(identifier).some((declaration) => {
        const path = (declaration.getSourceFile() as SourceFile).fileName
        // What `export { a }` names can come out of a package, by an import that is judged where it stands.
        return !isType(declaration) && isAmbient(declaration) && !isLanguagePath(path) && !(isExported && declarationPackage(this.#adapter, path) !== undefined)
      })
    }, true)
  }

  /** What declares the value that the name is; none for an import, which is judged where it stands. */
  #declarations(identifier: Node): readonly Node[] {
    const parent = identifier.parent
    const found = certain(() => (parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? this.#adapter.shorthandValueSymbol(parent) : this.#adapter.symbolAt(identifier)))
    if (found === undefined) return []
    if (!this.#adapter.symbolFacts(found).has("alias")) return certain(() => this.#adapter.declarationsOf(found))
    return parent?.kind === SyntaxKind.ExportSpecifier ? certain(() => this.#adapter.declarationsOf(this.#adapter.canonicalSymbol(found))) : []
  }

  /** Only a member of it is read, which `#member` and `#outOfPattern` judge, or it goes into an operator or a test: everything else hands it on. */
  #isHandedOn(value: Node): boolean {
    const at = outermost(value)
    const { name, initializer } = at.parent as unknown as { readonly name?: Node; readonly initializer?: Node }
    if (at.parent?.kind === SyntaxKind.VariableDeclaration && name?.kind === SyntaxKind.ObjectBindingPattern && same(initializer, at))
      return children(name).some((element) => {
        const { propertyName, name: own, dotDotDotToken } = element as unknown as { readonly propertyName?: Node; readonly name: Node; readonly dotDotDotToken?: Node }
        return dotDotDotToken !== undefined || textOf(propertyName ?? own) === undefined || IS_GLOBAL_OBJECT.has(textOf(propertyName ?? own)!)
      })
    return handedOn(value, () => false)
  }

  /** `globalThis`, `global`, `globalThis.global`, and `this` where it can be the global object. */
  #isGlobalObject(value: Node): boolean {
    if (isAccess(value)) {
      const { expression, name, argumentExpression } = value as unknown as AccessView
      return IS_GLOBAL_OBJECT.has(textOf(name ?? strip(argumentExpression!)) ?? "") && this.#isGlobalObject(strip(expression))
    }
    return isLooseThis(value) || (value.kind === SyntaxKind.Identifier && (textOf(value) === "globalThis" || (textOf(value) === "global" && this.#isGlobal(value))))
  }

  /** The object that the language or Node gives, by its path from the global object: `Math`, `process.stdout`, `import.meta`. None for what is named itself, or
   * has a part that is. Node has nothing eight members deep; each part of a longer chain is asked for itself. */
  #hostPath(value: Node, most = 8): string | undefined {
    if (most === 0) return undefined
    if (value.kind === SyntaxKind.MetaProperty) return value.getText().replaceAll(/\s/g, "") === "import.meta" ? "import.meta" : undefined
    if (isAccess(value)) {
      const { expression, name, argumentExpression } = value as unknown as AccessView
      const own = strip(expression)
      const key = name ?? strip(argumentExpression!)
      const text = name !== undefined || isText(key) ? textOf(key) : undefined
      if (this.#isGlobalObject(own)) return text === undefined || this.#isUnknownGlobal(key, text) ? undefined : text
      const path = this.#hostPath(own, most - 1)
      return path === undefined || (text !== undefined && !this.#isOfHost(own, path, key, text)) ? undefined : `${path}.${text ?? "?"}`
    }
    if (value.kind !== SyntaxKind.Identifier || NO_HOST.has(textOf(value)!) || this.#global(value, textOf(value)!) !== undefined) return undefined
    return this.#answered(() => this.#declarations(value).some((declaration) => !isType(declaration) && isAmbient(declaration)), true) ? textOf(value) : undefined
  }

  #member(access: Node): string | undefined {
    const { expression, name, argumentExpression } = access as unknown as AccessView
    const key = name ?? strip(argumentExpression!)
    const text = name !== undefined || isText(key) ? textOf(key) : undefined
    const value = strip(expression)
    if (this.#isGlobalObject(value)) {
      if (text === undefined || (!isAssignmentTarget(access) && this.#isInherited(key))) return HANDED_ON
      return isAssignmentTarget(access) || !this.#isUnknownGlobal(key, text) ? undefined : value.kind === SyntaxKind.ThisKeyword ? `\`this.${text}\`, where \`this\` can be the global object` : `the global \`${text}\`, which the project only declares`
    }
    if (text === undefined) return undefined
    const path = this.#hostPath(value)
    if (path !== undefined && !isAssignmentTarget(access) && !this.#isOfHost(value, path, key, text)) return `\`${path}.${text}\`, which the project only declares`
    return this.#addedMember(text, key) ?? this.#addedByPackage(text, () => certain(() => this.#adapter.symbolAt(key)))
  }

  /** `[1].ext()`, where the types of a package declare `interface Array<T> { ext(): … }`. */
  #addedByPackage(name: string, ask: () => SymbolRef | undefined): string | undefined {
    const isAdded = this.#answered(() => {
      const member = ask()
      if (member === undefined) return false
      const id = this.#adapter.symbolId(member)
      const answer = this.#byPackage.get(id) ?? this.#isAddedByPackage(member)
      this.#byPackage.set(id, answer)
      return answer
    }, true)
    return isAdded ? `the member \`${name}\`, which a package adds to a type of others` : undefined
  }

  #isAddedByPackage(member: SymbolRef): boolean {
    const paths = this.#adapter.declarationPaths(member)
    if (paths.length === 0 || !paths.every((path) => declarationPackage(this.#adapter, path) !== undefined && !this.#isKnown(path))) return false
    // The checker merges the declarations of a type under the name: the parent of the member has those of its own file alone.
    return certain(() => this.#adapter.declarationsOf(member)).some((declaration) => {
      const { name } = declaration.parent as unknown as { readonly name?: Node }
      const owner = name === undefined ? undefined : certain(() => this.#adapter.symbolAt(name))
      return owner !== undefined && this.#adapter.declarationPaths(owner).some((path) => this.#isKnown(path))
    })
  }

  /** A member of the global object that is none of the language and none of Node. Through a cast the checker knows no more than what the project wrote. */
  #isUnknownGlobal(key: Node, name: string): boolean {
    if (name === "Worker") return true
    if (NODE_GLOBALS.has(name) || NODE_GLOBALS_ELSEWHERE.has(name) || NO_HOST.has(name)) return false
    return this.#answered(() => {
      const symbol = certain(() => this.#adapter.symbolAt(key))
      return symbol === undefined || !this.#adapter.declarationPaths(symbol).some(isLanguagePath)
    }, true)
  }

  /** `valueOf`, `constructor`: every object has them, and they are no globals. One of them gives the object back. */
  #isInherited(key: Node): boolean {
    return this.#answered(() => {
      const symbol = certain(() => this.#adapter.symbolAt(key))
      return symbol !== undefined && certain(() => this.#adapter.declarationsOf(symbol)).some((declaration) => declaration.parent?.kind === SyntaxKind.InterfaceDeclaration && isLanguagePath((declaration.getSourceFile() as SourceFile).fileName))
    }, true)
  }

  /** The library or the types of Node say what is there. The types of another package say what a host may add. */
  #isKnown(path: string): boolean {
    if (isLanguagePath(path)) return true
    const from = declarationPackage(this.#adapter, path)
    return from !== undefined && TYPES_OF_NODE.has(from.manifest?.name ?? from.installedAs)
  }

  /** The library, the types of Node or Node itself say that the object at `path` has the member. */
  #isOfHost(value: Node, path: string, key: Node, name: string): boolean {
    if (path === "process.env" || path.startsWith("process.env.")) return true
    if (NODE_GLOBAL_MEMBERS.get(path === "process.stdout" ? "process.stderr" : path)?.has(name) === true) return true
    return this.#answered(() => {
      const type = certain(() => this.#adapter.typeAt(value))
      const members = [certain(() => this.#adapter.symbolAt(key)), type === undefined ? undefined : certain(() => this.#adapter.propertyNamed(type, name))]
      return members.some((member) => member !== undefined && this.#adapter.declarationPaths(member).some((at) => this.#isKnown(at)))
    }, false)
  }

  #isAdded(member: SymbolRef): boolean {
    return certain(() => this.#adapter.declarationsOf(member)).some((declaration) => this.#addedAt.has(memberKey(declaration)))
  }

  /** `Math.ext()`, where the project declares `interface Math { ext(): … }`: a file that was not read put it there. `key`: where the checker is asked. */
  #addedMember(name: string | undefined, key: Node | undefined): string | undefined {
    if (name === undefined || !this.#added.has(name)) return undefined
    const isOne = key === undefined || this.#answered(() => {
      const symbol = certain(() => this.#adapter.symbolAt(key))
      return symbol === undefined || this.#isAdded(symbol)
    }, true)
    return isOne ? `the member \`${name}\`, which the project adds to a type of others` : undefined
  }

  /** `const { ext } = Math`. */
  #outOfPattern(element: Node, key: Node): string | undefined {
    const name = textOf(key)
    const { initializer } = element.parent!.parent as unknown as { readonly initializer?: Node }
    const value = initializer === undefined ? undefined : strip(initializer)
    if (name !== undefined && value !== undefined) {
      if (this.#isGlobalObject(value)) return this.#isInherited(key) ? HANDED_ON : this.#isUnknownGlobal(key, name) ? `the global \`${name}\`, which the project only declares` : undefined
      const path = this.#hostPath(value)
      if (path !== undefined && !this.#isOfHost(value, path, key, name)) return `\`${path}.${name}\`, which the project only declares`
    }
    if (name === undefined) return undefined
    return this.#addedMember(name, undefined) ?? this.#addedByPackage(name, () => {
      const type = value === undefined ? undefined : certain(() => this.#adapter.typeAt(value))
      return type === undefined ? undefined : certain(() => this.#adapter.propertyNamed(type, name))
    })
  }

  /** `const m = Math as unknown as { ext(): void }`: from there on nobody sees whose member `m.ext` is. A member that is read in place is judged there. */
  #underAnotherType(cast: Node): string | undefined {
    if (!isCast(cast)) return undefined
    let outer = cast
    while (outer.parent !== undefined && same(strip(outer.parent), strip(cast))) outer = outer.parent
    if (outer.parent !== undefined && isAccess(outer.parent) && same((outer.parent as unknown as AccessView).expression, outer)) return undefined
    if (!same(outer, cast) && outer.kind !== SyntaxKind.ParenthesizedExpression) return undefined
    const value = strip(cast)
    const path = this.#hostPath(value)
    return path === undefined || path.startsWith("process.env") ? undefined : `\`${path}\` under another type`
  }

  /** The type says so. In a program that types well a text can stand there only under a type that was made up, and Node runs none. */
  #isFunction(value: Node): boolean {
    if (isFunctionLike(value)) return true
    return this.#answered(() => {
      const type = certain(() => this.#adapter.typeAt(value))
      if (type === undefined) return false
      const facts = this.#adapter.typeFacts(type)
      return !facts.has("any") && !facts.has("error") && certain(() => this.#adapter.unionParts(type)).every((part) => certain(() => this.#adapter.callSignatures(part)).length > 0)
    }, false)
  }

  /** Where the checker has no answer, the one that names more. */
  #answered<T>(ask: () => T, failed: T): T {
    try {
      return ask()
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      return failed
    }
  }
}

/** `export { a }`, without `from`. */
const isOfNoModule = (node: Node): boolean => (node as unknown as ImportView).moduleSpecifier === undefined && (node as unknown as ImportView).isTypeOnly !== true

function isAmbient(declaration: Node): boolean {
  if ((declaration.getSourceFile() as SourceFile).isDeclarationFile) return true
  for (let at: Node | undefined = declaration; at !== undefined; at = at.parent) if (hasModifier(at, SyntaxKind.DeclareKeyword)) return true
  return false
}

/** Two assumptions of the program. The one about module state stands in each module that has a claim which rests on it, with a short entry for each such
 * declaration (as `a:realm.1.unshown` has, T-P6-574). The one about the debugger stands in every module, as `a:realm.1` does, and every claim rests on it.
 * `stateful`: the declarations that hold or read module state. */
export function unreadCodeAssumptions(program: TsirProgram, code: readonly { readonly what: string; readonly at: SourceSpan }[], stateful: ReadonlySet<string>): readonly Assumption[] {
  if (code.length === 0) return []
  const found = program.modules.flatMap((module) => [...module.functions, ...module.constants]).filter(({ id }) => stateful.has(id))
  const kinds = [...Map.groupBy(code, ({ what }) => what)].map(([what, of]) => `${what} (${listOfPlaces(of.map(({ at }) => placeInFile(at)))})`).sort()
  // The list stands last: `verify` prints the first of it.
  const runs = `The program runs such code: ${kinds.join("; ")}`
  const ofState = `true only as long as code that was not read changes nothing in this project (EL-COMP-005 §2.1, ASSUMED). Neither this code, nor a text that it runs as a program, nor a function that it hands back and that makes code out of a text writes to a constant, a list, an object or a class of the project, or loads a file of the project again to do so. TypeScript does not prevent it: a package that runs a text can change a \`readonly\` list, and then a claim about a declaration that reads the list is false. ${runs}`
  const ofDebugger = `true only as long as none of the code that was not read uses the debugger of the host to change this program (EL-COMP-005 §2.1, ASSUMED). A debugger, such as a session of \`node:inspector\`, can change a local, a parameter, a number and the source of a function, so every claim about this program rests on this. ${runs}`
  return [
    ...program.modules.map(({ path }): Assumption => ({ id: BY_DEBUGGER as Assumption["id"], k: "external", span: { file: path, start: 0, end: 0, line: 1, column: 1 }, note: ofDebugger })),
    ...[...new Set(found.map(({ span }) => span.file))].map((file): Assumption => ({ id: UNREAD_CODE as Assumption["id"], k: "external", span: { file, start: 0, end: 0, line: 1, column: 1 }, note: ofState })),
    ...found.map(({ id, span }): Assumption => ({ id: `${UNREAD_CODE}.${idName(id)}.1` as Assumption["id"], k: "external", span, note: `${id} holds or reads module state, which the code named in ${UNREAD_CODE} could change (EL-COMP-005 §2.1)` })),
  ]
}
