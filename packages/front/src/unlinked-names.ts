import type { CheckerAdapter, ImportTarget, Node, SourceFile, SymbolRef } from "./tsapi.ts"
import { hasValue } from "./declared-twice.ts"
import { hasModifier, isDeclaredName, textOf } from "./lower/syntax-shape.ts"
import { isErased } from "./node-syntax.ts"
import { certain, CheckerPanicError, SyntaxKind } from "./tsapi.ts"

/**
 * The names that a file asks for and that no JavaScript gives (T-P6-826, EL-COMP-008).
 *
 * Node joins the files before it runs one: each name of an `import` and of an `export … from` has to be given by the other file. TypeScript asks whether
 * the name is declared, and `declare` declares one without a value. So the files are read here as the compiler writes them, and a name is looked for as
 * ECMA-262 §16.2.1.7.2.2 (ResolveExport) does. What a declaration file says is believed: nobody here reads the JavaScript beside it.
 *
 * A CommonJS file asks for nothing before it runs. Where an ES module asks one, Node looks for the names in its text: it finds `default`, what the file
 * exports by name, with a value or without, and the same of each CommonJS file behind an `export *`. Of an `export =` it finds the first names of an
 * object literal, as far as they stand alone.
 */

/** A name of `file` that Node asks for and does not find. */
export interface UnlinkedName {
  readonly file: SourceFile
  readonly name: string
  readonly node: Node
  /** The file that is asked, as the import writes it; without it the file exports a name that it does not have. */
  readonly from?: string
}

interface Program {
  readonly files: ReadonlyArray<SourceFile>
  readonly importsOf: (file: string) => ReadonlyArray<ImportTarget>
  /** Whether Node reads the file, or what the compiler makes of it, as an ES module. */
  readonly isEsModule: (file: SourceFile) => boolean
  /** `verbatimModuleSyntax`: the compiler drops only what says `type`. */
  readonly isVerbatim: boolean
  /** The compiler writes a `const enum`. */
  readonly keepsConstEnums: boolean
}

type Named = Node & { readonly name?: Node; readonly propertyName?: Node }
type Statement = Named & {
  readonly moduleSpecifier?: Node
  readonly importClause?: Named & { readonly namedBindings?: Named & { readonly elements?: readonly Named[] } }
  readonly exportClause?: Named & { readonly elements?: readonly Named[] }
  readonly declarationList?: { readonly declarations: readonly Node[] }
  readonly expression?: Node
  readonly isExportEquals?: boolean
  readonly body?: Node
}

/** A name of another file; `"*"` is all of them. */
interface Asked {
  readonly node: Named
  readonly name: string
  readonly from: string
}
interface Exported {
  readonly node: Named
  /** The name in the file itself. */
  readonly local: string
}
/** What the JavaScript of one file has at its top. */
interface Written {
  readonly file: SourceFile
  readonly names: ReadonlySet<string>
  readonly imports: ReadonlyMap<string, Asked>
  readonly exports: ReadonlyMap<string, Asked | Exported>
  readonly stars: ReadonlyArray<string>
  /** Each `export type *`, which the compiler drops. */
  readonly typeStars: ReadonlyArray<string>
  /** What the file exports without a value. */
  readonly declared: ReadonlySet<string>
  /** Each interface and each type that it exports under its own name: the compiler drops an import of it. */
  readonly types: ReadonlySet<string>
}

/** A file whose JavaScript nobody reads. */
const UNREAD = Symbol("unread")
/** What gives a name: the file that binds it. */
type Found = string | typeof UNREAD | undefined

/** Where a name is looked for: in the JavaScript, in what the files declare, or there, among the types and through each `export type *`. */
type Where = "written" | "declared" | "types"

const ALL = "*"

export function unlinkedNames(program: Program, adapter: CheckerAdapter): ReadonlyArray<UnlinkedName> {
  const { files, importsOf, isEsModule, isVerbatim, keepsConstEnums } = program
  const read = new Map<string, SourceFile>(files.filter(isEsModule).map((file) => [file.fileName, file]))
  const scripts = new Map<string, SourceFile>(files.filter((file) => !isEsModule(file)).map((file) => [file.fileName, file]))
  const written = new Map<string, Written>()

  const targets = new Map<string, ReadonlyMap<string, string | undefined>>()

  /** The file behind each path that `file` names. A path can stand there as a `require` or for its types too, and lead to another file then. */
  const targetsOf = (file: SourceFile): ReadonlyMap<string, string | undefined> => {
    const known = targets.get(file.fileName)
    if (known !== undefined) return known
    const all = importsOf(file.fileName)
    const found = new Map([...all.filter(({ written }) => written !== "static"), ...all.filter(({ written }) => written === "static")].map(({ text, target }) => [text, target]))
    targets.set(file.fileName, found)
    return found
  }

  /** What an alias leads to. The checker has no answer for one that leads nowhere; a panic is no answer, and ends the extraction. */
  const targetOf = (alias: SymbolRef): SymbolRef | undefined => {
    try {
      return certain(() => adapter.aliasedSymbol(alias))
    } catch (error) {
      if (error instanceof CheckerPanicError && error.missing) return undefined
      throw error
    }
  }

  const declarationsOf = (symbol: SymbolRef): readonly Node[] => certain(() => adapter.declarationsOf(symbol))

  /** Whether the compiler takes `symbol` for a value. */
  const isValue = (symbol: SymbolRef | undefined): boolean => {
    const seen = new Set<number>()
    // The compiler takes a name that leads nowhere for a value, and one that leads back to itself; the error is under a comment.
    for (let at = symbol; at !== undefined; ) {
      if (seen.has(adapter.symbolId(at))) return true
      const facts = adapter.symbolFacts(at)
      if (!facts.has("alias")) return VALUES.some((fact) => facts.has(fact)) || (facts.has("enum") && (keepsConstEnums || !facts.has("constEnum")))
      if (declarationsOf(at).some(isErasedName)) return false
      seen.add(adapter.symbolId(at))
      const next: SymbolRef = at
      at = targetOf(next)
      if (at === undefined) return true
    }
    return false
  }

  const writtenOf = (file: SourceFile): Written => {
    const known = written.get(file.fileName)
    if (known !== undefined) return known
    const [names, declared, types] = [new Set<string>(), new Set<string>(), new Set<string>()]
    const [imports, exports] = [new Map<string, Asked>(), new Map<string, Asked | Exported>()]
    const [stars, typeStars]: [string[], string[]] = [[], []]
    for (const statement of file.statements as readonly Statement[]) {
      const from = textOf(statement.moduleSpecifier)
      if (isErased(statement)) {
        if (statement.kind === SyntaxKind.ExportDeclaration && statement.exportClause === undefined) typeStars.push(from!)
        if (!hasModifier(statement, SyntaxKind.ExportKeyword) || hasModifier(statement, SyntaxKind.DefaultKeyword)) continue
        if (statement.kind === SyntaxKind.InterfaceDeclaration || statement.kind === SyntaxKind.TypeAliasDeclaration) types.add(textOf(statement.name)!)
        for (const name of namesOf(statement)) declared.add(name)
        continue
      }
      if (statement.kind === SyntaxKind.ImportDeclaration) {
        const clause = statement.importClause
        if (clause === undefined || isErased(clause)) continue
        if (clause.name !== undefined) imports.set(textOf(clause.name)!, { node: clause, name: "default", from: from! })
        const bindings = clause.namedBindings
        if (bindings?.elements === undefined) {
          if (bindings !== undefined) imports.set(textOf(bindings.name)!, { node: bindings, name: ALL, from: from! })
        } else for (const node of bindings.elements) if (!isErased(node)) imports.set(textOf(node.name)!, { node, name: textOf(node.propertyName ?? node.name)!, from: from! })
      } else if (statement.kind === SyntaxKind.ExportDeclaration) {
        const clause = statement.exportClause
        if (clause === undefined) stars.push(from!)
        else if (clause.elements === undefined) exports.set(textOf(clause.name)!, { node: clause, name: ALL, from: from! })
        else for (const node of clause.elements) {
          if (isErased(node)) continue
          const name = textOf(node.propertyName ?? node.name)!
          exports.set(textOf(node.name)!, from === undefined ? { node, local: name } : { node, name, from })
        }
      } else if (statement.kind === SyntaxKind.ExportAssignment) {
        const { expression } = statement
        if (statement.isExportEquals === true) {
          if (scripts.has(file.fileName)) for (const name of namesAlone(expression!)) exports.set(name, { node: statement, local: name })
          continue
        }
        if (!isVerbatim && expression!.kind === SyntaxKind.Identifier && !isValue(certain(() => adapter.symbolAt(expression!)))) continue
        names.add(ALL)
        exports.set("default", { node: statement, local: ALL })
      } else if (isWritten(statement)) {
        const own = namesOf(statement)
        for (const name of own) names.add(name)
        if (!hasModifier(statement, SyntaxKind.ExportKeyword)) continue
        if (!hasModifier(statement, SyntaxKind.DefaultKeyword)) for (const name of own) exports.set(name, { node: statement, local: name })
        else {
          names.add(ALL)
          exports.set("default", { node: statement, local: own[0] ?? ALL })
        }
      }
    }
    if (scripts.has(file.fileName) && /\.[cm]?jsx?$/.test(file.fileName)) for (const name of namesSet(file)) exports.set(name, { node: file, local: name })
    const made = { file, names, imports, exports, stars, typeStars, declared, types }
    written.set(file.fileName, made)
    return made
  }

  const isWritten = (statement: Statement): boolean => {
    if (hasModifier(statement, SyntaxKind.DeclareKeyword)) return false
    switch (statement.kind) {
      case SyntaxKind.ModuleDeclaration:
        return hasValue(statement.body)
      case SyntaxKind.EnumDeclaration:
        return keepsConstEnums || !hasModifier(statement, SyntaxKind.ConstKeyword)
      case SyntaxKind.ImportEqualsDeclaration:
        return isVerbatim || isValue(certain(() => adapter.symbolAt(statement.name!)))
      default:
        return true
    }
  }

  const find = (file: SourceFile, name: string, seen: Set<string>, where: Where): Found => {
    const key = `${file.fileName}\0${name}`
    if (seen.has(key)) return undefined
    seen.add(key)
    const { names, imports, exports, stars, typeStars, declared, types } = writtenOf(file)
    const exported = exports.get(name)
    const isScript = scripts.has(file.fileName)
    if (isScript && (name === "default" || exported !== undefined)) return key
    if (exported !== undefined) {
      const asked = "local" in exported ? imports.get(exported.local) : exported
      if (asked !== undefined) return findFrom(file, asked, seen, where)
      const { local } = exported as Exported
      return where !== "written" || names.has(local) ? `${file.fileName}\0${local}` : undefined
    }
    if ((where !== "written" && declared.has(name)) || (where === "types" && types.has(name))) return key
    if (name === "default") return undefined
    // Two `export *` that give the name, each another thing, are TSL-E012.
    for (const from of where === "types" ? [...stars, ...typeStars] : stars) {
      if (where === "written" && isScript && read.has(targetsOf(file).get(from)!)) continue
      const found = findFrom(file, { name, from }, seen, where)
      if (found !== undefined) return found
    }
    return undefined
  }

  const findFrom = (file: SourceFile, { name, from }: Pick<Asked, "name" | "from">, seen: Set<string>, where: Where): Found => {
    const target = targetsOf(file).get(from)
    if (target === undefined) return UNREAD
    if (name === ALL) return `${target}\0${ALL}`
    if (target.endsWith(".json")) return name === "default" ? target : undefined
    const other = read.get(target) ?? scripts.get(target)
    return other === undefined ? UNREAD : find(other, name, seen, where)
  }

  const isUsed = (file: SourceFile, name: string, symbol: SymbolRef, seen: ReadonlySet<Node> = new Set()): boolean => {
    const id = adapter.symbolId(symbol)
    const queue: Node[] = [file]
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      if (isErased(node) || node.kind === SyntaxKind.ImportDeclaration) continue
      if (node.kind === SyntaxKind.Identifier && textOf(node) === name) {
        const at = node
        const { kind } = at.parent
        // `import r = k.q`: for a `k` that is no namespace the checker has an error and no name.
        if (kind === SyntaxKind.QualifiedName || kind === SyntaxKind.ImportEqualsDeclaration) {
          if (!isDeclaredName(at) && (at.parent as Node & { readonly right?: Node }).right !== at && isKept(file, at, seen)) return true
          continue
        }
        const used = kind === SyntaxKind.ShorthandPropertyAssignment ? certain(() => adapter.shorthandValueSymbol(at.parent)) : kind === SyntaxKind.ExportSpecifier ? symbol : isDeclaredName(at) ? undefined : certain(() => adapter.symbolAt(at))
        if (used !== undefined && adapter.symbolId(used) === id) return true
      }
      node.forEachChild((child) => void queue.push(child))
    }
    return false
  }

  /** Whether the compiler writes the `import r = k.q` around `part`: it drops one that nothing uses. */
  const isKept = (file: SourceFile, part: Node, seen: ReadonlySet<Node>): boolean => {
    let at = part
    while (at.kind === SyntaxKind.Identifier || at.kind === SyntaxKind.QualifiedName) at = at.parent
    const { name } = at as Named
    if (at.kind !== SyntaxKind.ImportEqualsDeclaration || hasModifier(at, SyntaxKind.ExportKeyword)) return true
    const symbol = certain(() => adapter.symbolAt(name!))
    return !seen.has(at) && (symbol === undefined || isUsed(file, textOf(name)!, symbol, new Set([...seen, at])))
  }

  return [...read.values()].flatMap((file) => {
    const { names, imports, exports } = writtenOf(file)
    const missing: UnlinkedName[] = []
    const ask = (local: string | undefined, asked: Asked): void => {
      const isGiven = (where: Where): boolean => findFrom(file, asked, new Set(), where) !== undefined
      // What is declared only behind an `export type *`, and an interface or a type, is no value for the compiler.
      if (isGiven("written") || (!isVerbatim && !isGiven("declared") && isGiven("types"))) return
      const symbol = certain(() => adapter.symbolAt(asked.node.name!))
      if (!isVerbatim && !(isValue(symbol) && (local === undefined || isUsed(file, local, symbol!)))) return
      missing.push({ file, name: asked.name, node: asked.node, from: asked.from })
    }
    for (const [local, asked] of imports) ask(local, asked)
    for (const exported of exports.values()) {
      if (!("local" in exported)) ask(undefined, exported)
      else if (!names.has(exported.local) && !imports.has(exported.local) && (isVerbatim || isValue(certain(() => adapter.symbolAt(exported.node.name!))))) missing.push({ file, name: exported.local, node: exported.node })
    }
    return missing
  })
}

/** All that the compiler takes for a value; an enum is asked by itself. */
const VALUES = ["function", "variable", "class", "valueModule", "property", "enumMember", "method", "getAccessor", "setAccessor"] as const

/** The name of an import or an export that says `type`. */
function isErasedName(node: Node): boolean {
  for (let at: Node | undefined = node; at !== undefined && at.kind !== SyntaxKind.SourceFile; at = at.parent) if (isErased(at)) return true
  return false
}

/** The names that stand alone at the begin of an object literal, as Node reads them in its text: up to one that is written with an escape. */
function namesAlone(node: Node): ReadonlyArray<string> {
  const { properties = [] } = node as Node & { readonly properties?: readonly Named[] }
  const end = properties.findIndex(({ kind, name }) => kind !== SyntaxKind.ShorthandPropertyAssignment || isEscaped(name!))
  return properties.slice(0, end === -1 ? undefined : end).map(({ name }) => textOf(name)!)
}
const isEscaped = (node: Node): boolean => (node.getSourceFile() as SourceFile).text.slice(node.getStart(), node.end).includes("\\")

type Parts = Node & { readonly left?: Node; readonly right?: Node; readonly operatorToken?: Node; readonly expression?: Node; readonly name?: Node; readonly argumentExpression?: Node }
/** The names that a JavaScript file sets on `exports` or `module.exports`, at any depth, as Node finds them in its text. */
function namesSet(file: SourceFile): ReadonlyArray<string> {
  const found: string[] = []
  const queue: Node[] = [file]
  for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
    const { left, right, operatorToken } = node as Parts
    if (node.kind === SyntaxKind.BinaryExpression && operatorToken!.kind === SyntaxKind.EqualsToken) {
      const { expression, name, argumentExpression } = left as Parts
      const key = name ?? argumentExpression
      if (isModuleExports(left!)) for (const each of namesAlone(right!)) found.push(each)
      else if (expression !== undefined && key !== undefined && (isNamed(expression, "exports") || isModuleExports(expression)) && !isEscaped(key) && (key === name || key.kind === SyntaxKind.StringLiteral)) found.push(textOf(key)!)
    }
    node.forEachChild((child) => void queue.push(child))
  }
  return found
}
const isNamed = (node: Node | undefined, name: string): boolean => node?.kind === SyntaxKind.Identifier && textOf(node) === name
const isModuleExports = (node: Node): boolean => node.kind === SyntaxKind.PropertyAccessExpression && isNamed((node as Parts).expression, "module") && isNamed((node as Parts).name, "exports")

const PATTERNS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ArrayBindingPattern, SyntaxKind.ObjectBindingPattern])

/** The names that a statement binds, which is no import. */
function namesOf(node: Node): ReadonlyArray<string> {
  const { name, declarationList } = node as Statement
  if (declarationList !== undefined) return declarationList.declarations.flatMap(namesOf)
  if (name === undefined || !BINDS.has(node.kind)) return []
  return PATTERNS.has(name.kind) ? (name as Node & { readonly elements: readonly Node[] }).elements.flatMap(namesOf) : [textOf(name)!]
}
const BINDS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.VariableDeclaration, SyntaxKind.BindingElement, SyntaxKind.FunctionDeclaration, SyntaxKind.ClassDeclaration, SyntaxKind.EnumDeclaration, SyntaxKind.ModuleDeclaration, SyntaxKind.ImportEqualsDeclaration,
])
