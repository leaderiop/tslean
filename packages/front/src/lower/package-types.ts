import { SyntaxKind, bindingKind, certain } from "../tsapi.ts"
import type { CheckerAdapter, Node, Program, SourceFile, SymbolRef, TypeRef } from "../tsapi.ts"
import { declarationPackage, isEsLibraryPath } from "../origin.ts"
import { children, strip, textOf } from "./syntax-shape.ts"

/** Forms of a type that say nothing by themselves: what stands for them, the project can choose (`<A>() => A`). */
const SAYS_NOTHING = ["typeParameter", "conditional", "indexedAccess", "substitution", "mapped"] as const

/** The statements that give no name to all files, where they stand in a file that is no module. Each other one can: `if (a) { var b: B }`. */
const NAMES_NOTHING: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ExpressionStatement, SyntaxKind.EmptyStatement, SyntaxKind.EndOfFile])

interface Parts { readonly expression?: Node; readonly name?: Node; readonly initializer?: Node; readonly arguments?: readonly Node[] }

/** All of them, where each is known and there is one. */
const known = <A>(values: readonly (A | undefined)[] | undefined): readonly A[] | undefined => {
  const all = (values ?? []).flatMap((value) => (value === undefined ? [] : [value]))
  return all.length > 0 && all.length === values?.length ? all : undefined
}

/** What the declarations of installed packages say of a value that starts at an import, T-P6-498. A type that the project says is never read: no cast, no
 * type of a variable, and no instance of a generic signature, which carries both. So `pkg.identity(x).m` has no member that is known, and `pkg.make().m` has. */
export class PackageTypes {
  private readonly adapter: CheckerAdapter
  /** The files that the program opens, without those of packages (`project.ts`). */
  private readonly opened: readonly SourceFile[]
  private readonly program: Program
  private filledIn: boolean | undefined
  /** The value that the project imports from a package, if `name` is one. */
  private readonly imported: (name: Node) => SymbolRef | undefined

  constructor(adapter: CheckerAdapter, program: Program, opened: readonly SourceFile[], imported: (name: Node) => SymbolRef | undefined) {
    this.adapter = adapter
    this.program = program
    this.opened = opened
    this.imported = imported
  }

  /** The member `name` of `owner`, where a package declares it for each type that the value can have: as a method in each, or as something else. */
  member(owner: Node, name: string): "method" | "other" | undefined {
    const members = this.members(this.typesOf(owner), name)
    if (members === undefined || (this.filledIn ??= this.fillsIn())) return undefined
    return members.every((member) => {
      const facts = this.adapter.symbolFacts(member)
      return facts.has("method") && !facts.has("optional")
    }) ? "method" : "other"
  }

  /** Whether the project can say what a name means that a package writes. What the package writes for a result (`Register extends { cell: infer C } ? C : never`,
   * `Conf.Held`) can then be the project's to say. It declares something for all files, or a package imports a file of it (`paths`, a linked package).
   * A declaration file that is of no installed package counts as the project's (`typeRoots`, `/// <reference …>`). */
  private fillsIn(): boolean {
    if (this.opened.some(declaresForAll)) return true
    // Where the file system does not tell the cases apart, a declaration has its path in lower case.
    const own = new Set(this.opened.map(({ fileName }) => fileName.toLowerCase()))
    const others = this.program.getSourceFileNames().filter((path) => !own.has(path.toLowerCase()) && !isEsLibraryPath(path))
    const isInstalled = (path: string): boolean => !own.has(path.toLowerCase()) && declarationPackage(this.adapter, path) !== undefined
    return others.some((path) => {
      const file = this.program.getSourceFile(path)
      if (file === undefined) return true
      return isInstalled(path) ? file.imports.some((name) => !this.pathsOfModule(name).every(isInstalled)) : declaresForAll(file)
    })
  }

  /** The files that declare the module of an import; none, where the import leads nowhere. */
  private pathsOfModule(name: Node): readonly string[] {
    const symbol = certain(() => this.adapter.symbolAt(name))
    return symbol === undefined ? [] : this.adapter.declarationPaths(symbol)
  }

  private members(types: readonly TypeRef[] | undefined, name: string): readonly SymbolRef[] | undefined {
    const members = known(types?.map((type) => certain(() => this.adapter.propertyNamed(type, name))))
    return members?.every((member) => this.isOfPackage(member)) === true ? members : undefined
  }

  /** Each type that one of `types` can be, where none of them leaves it to the project. */
  private written(types: readonly (TypeRef | undefined)[] | undefined): readonly TypeRef[] | undefined {
    const parts = known(types)?.flatMap((type) => certain(() => this.adapter.unionParts(type)))
    const says = (type: TypeRef): boolean => !SAYS_NOTHING.some((fact) => this.adapter.typeFacts(type).has(fact))
    return parts?.every((part) => certain(() => this.adapter.intersectionParts(part)).every(says)) === true ? parts : undefined
  }

  private isOfPackage(member: SymbolRef): boolean {
    const paths = this.adapter.declarationPaths(member)
    return paths.length > 0 && paths.every((path) => !isEsLibraryPath(path) && declarationPackage(this.adapter, path) !== undefined)
  }

  /** The types that the packages write for the value, one for each signature that can take the arguments; `undefined`: the project has a say. */
  private typesOf(value: Node): readonly TypeRef[] | undefined {
    const at = strip(value)
    const { expression, name, arguments: args } = at as unknown as Parts
    switch (at.kind) {
      case SyntaxKind.Identifier: {
        const imported = this.imported(at)
        return imported === undefined ? this.typesOfConst(at) : this.typesOfSymbols([imported])
      }
      case SyntaxKind.PropertyAccessExpression:
        return this.typesOfSymbols(this.members(this.typesOf(expression!), textOf(name) ?? ""))
      case SyntaxKind.CallExpression:
        return this.written(this.typesOf(expression!)?.flatMap((type) => {
          // `update(ref, f)` is not `update(f)(ref)`: a signature that has no place for each argument says nothing of the call.
          const shapes = certain(() => this.adapter.callSignatures(type)).map((signature) => certain(() => this.adapter.signatureShape(signature)))
          // A list that is spread can be empty.
          const given = args!.filter(({ kind }) => kind !== SyntaxKind.SpreadElement).length
          const fitting = shapes.filter(({ parameters, rest }) => rest || parameters.length >= given)
          return fitting.length === 0 ? [undefined] : fitting.map((shape) => certain(() => shape.returnType))
        }))
      default:
        return undefined
    }
  }

  private typesOfSymbols(symbols: readonly SymbolRef[] | undefined): readonly TypeRef[] | undefined {
    return this.written(symbols?.map((symbol) => certain(() => this.adapter.typeOfSymbol(symbol))))
  }

  private typesOfConst(name: Node): readonly TypeRef[] | undefined {
    const symbol = certain(() => this.adapter.symbolAt(name))
    const declaration = symbol === undefined ? undefined : certain(() => this.adapter.primaryDeclaration(symbol))
    if (declaration?.kind !== SyntaxKind.VariableDeclaration || declaration.parent === undefined || bindingKind(declaration.parent) !== "const") return undefined
    const { initializer } = declaration as unknown as Parts
    return initializer === undefined ? undefined : this.typesOf(initializer)
  }
}

/** A `declare global`, a `declare module "…"`, an `export as namespace N`, and what a file that is no module declares. */
function declaresForAll(file: SourceFile): boolean {
  const statements = children(file)
  return statements.some((statement) => {
    const { name } = statement as unknown as Parts
    return statement.kind === SyntaxKind.NamespaceExportDeclaration
      || (statement.kind === SyntaxKind.ModuleDeclaration && (name?.kind === SyntaxKind.StringLiteral || textOf(name) === "global"))
  }) || (file.externalModuleIndicator === undefined && statements.some(({ kind }) => !NAMES_NOTHING.has(kind)))
}
