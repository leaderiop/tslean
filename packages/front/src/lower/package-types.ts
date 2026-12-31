import { SyntaxKind, bindingKind, certain } from "../tsapi.ts"
import type { CheckerAdapter, Node, Program, SourceFile, SymbolRef, TypeRef } from "../tsapi.ts"
import { declarationPackage, isEsLibraryPath } from "../origin.ts"
import { typeInWords, withPackagesAlone } from "./packages-alone.ts"
import type { PackagesAlone } from "./packages-alone.ts"
import { children, strip, textOf } from "./syntax-shape.ts"

/** Forms of a type that say nothing by themselves: what stands for them, the project can choose (`<A>() => A`). */
const SAYS_NOTHING = ["typeParameter", "conditional", "indexedAccess", "substitution", "mapped"] as const

interface Parts { readonly expression?: Node; readonly name?: Node; readonly initializer?: Node; readonly arguments?: readonly Node[]; readonly moduleSpecifier?: Node; readonly moduleReference?: Node; readonly exportClause?: Node }

type Member = "method" | "other"
/** Several analyses of one program ask. */
const ANSWERS = new WeakMap<Program, Map<Node, Map<string, Member | undefined>>>()

/** All of them, where each is known and there is one. */
const known = <A>(values: readonly (A | undefined)[] | undefined): readonly A[] | undefined => {
  const all = (values ?? []).flatMap((value) => (value === undefined ? [] : [value]))
  return all.length > 0 && all.length === values?.length ? all : undefined
}

/** What the declarations of installed packages say of a value that starts at an import, T-P6-498. A type that the project says is never read: no cast, no
 * type of a variable, and no instance of a generic signature, which carries both. So `pkg.identity(x).m` has no member that is known, and `pkg.make().m` has.
 * What the project declares for all files says nothing either: a member counts where the packages without the project (`packages-alone.ts`) have the same
 * one there, by its declaration and, if it is a method, by its type. So `typeof globalThis extends { conf: infer C } ? C : Tool` is no `Tool` with a project that declares `conf`, and one that declares another
 * name costs nothing (T-P6-537). */
export class PackageTypes {
  private readonly adapter: CheckerAdapter
  /** The files that the program opens, without those of packages (`project.ts`). */
  private readonly opened: readonly SourceFile[]
  private readonly program: Program
  private readonly repoRoot: string
  /** The packages without the project, while {@link asking} runs. */
  private alone: readonly [there: TypesOfPackages, here: TypesOfPackages] | "other" | undefined
  private isAsked = false
  private readonly answers: Map<Node, Map<string, Member | undefined>>
  /** The value that the project imports from a package, if `name` is one. */
  private readonly imported: (name: Node) => SymbolRef | undefined

  constructor(adapter: CheckerAdapter, program: Program, repoRoot: string, opened: readonly SourceFile[], imported: (name: Node) => SymbolRef | undefined) {
    this.adapter = adapter
    this.program = program
    this.repoRoot = repoRoot
    this.opened = opened
    this.imported = imported
    this.answers = ANSWERS.get(program) ?? new Map()
    ANSWERS.set(program, this.answers)
  }

  /** What `look` finds with the answers of {@link member}. The packages are opened only where it asks for a new one: then it looks a second time. */
  asking<A>(look: () => A): A {
    const found = look()
    if (!this.isAsked) return found
    return withPackagesAlone(this.opened, this.program, this.adapter, this.repoRoot, (alone) => {
      this.alone = alone === undefined ? "other" : this.typesOfBoth(alone)
      try {
        return look()
      } finally {
        this.alone = undefined
        this.isAsked = false
      }
    })
  }

  /** The member `name` of `owner`, where a package declares it for each type that the value can have: as a method in each, or as something else.
   * `undefined`: that is not known. */
  member(owner: Node, name: string): Member | undefined {
    if (!this.startsAtPackage(owner)) return undefined
    const answers = this.answers.get(owner) ?? new Map<string, Member | undefined>()
    this.answers.set(owner, answers)
    if (this.alone === undefined) {
      this.isAsked ||= !answers.has(name)
      return answers.get(name)
    }
    if (!answers.has(name)) answers.set(name, this.alone === "other" ? undefined : this.inBoth(owner, name, this.alone))
    return answers.get(name)
  }

  private typesOfBoth({ adapter, symbolOf }: PackagesAlone): readonly [TypesOfPackages, TypesOfPackages] {
    const there = new TypesOfPackages(adapter, this.adapter, (at) => {
      const imported = this.imported(at)
      return imported === undefined ? undefined : symbolOf(imported) ?? "unknown"
    })
    return [there, new TypesOfPackages(this.adapter, this.adapter, this.imported)]
  }

  private inBoth(owner: Node, name: string, both: readonly [TypesOfPackages, TypesOfPackages]): Member | undefined {
    const members = both.map((types) => types.members(owner, name))
    const isSame = (textIn: (types: TypesOfPackages, member: SymbolRef) => string | undefined): boolean => {
      const [there, here] = both.map((types, index) => known(members[index]?.map((member) => textIn(types, member)))?.toSorted().join("\n"))
      return there !== undefined && there === here
    }
    if (!isSame(({ adapter }, member) => [...adapter.declarationPlaces(member)].sort().join(","))) return undefined
    const isMethod = members[0]!.every((member) => {
      const facts = both[0].adapter.symbolFacts(member)
      return facts.has("method") && !facts.has("optional")
    })
    // Whose code another member is, its declaration says.
    if (!isMethod) return "other"
    return isSame((types, member) => types.inWords(member)) ? "method" : undefined
  }

  /** Whether the value is an import of a package, a member of one, what a call of it gives, or a `const` of one of these. */
  private startsAtPackage(value: Node): boolean {
    // It ends: a `const` that is given itself is an error of the checker.
    for (let at: Node | undefined = strip(value); at !== undefined;) {
      if (at.kind === SyntaxKind.Identifier && this.imported(at) !== undefined) return true
      const next: Node | undefined = at.kind === SyntaxKind.PropertyAccessExpression || at.kind === SyntaxKind.CallExpression ? (at as unknown as Parts).expression : valueOfConst(this.adapter, at)
      at = next === undefined ? undefined : strip(next)
    }
    return false
  }
}

/** What the packages of one program write for the values of the project. */
class TypesOfPackages {
  readonly adapter: CheckerAdapter
  /** That of the project's program, which has the code. */
  private readonly project: CheckerAdapter
  /** What an import of a package is in the program of `adapter`; `undefined`: `name` is none. */
  private readonly imported: (name: Node) => SymbolRef | "unknown" | undefined

  constructor(adapter: CheckerAdapter, project: CheckerAdapter, imported: (name: Node) => SymbolRef | "unknown" | undefined) {
    this.adapter = adapter
    this.project = project
    this.imported = imported
  }

  private readonly read = new Map<Node, readonly TypeRef[] | undefined>()
  private readonly words = new Map<number, string | undefined>()
  /** {@link typeInWords}, asked once: the types of a package share their methods. */
  inWords(member: SymbolRef): string | undefined {
    const id = this.adapter.symbolId(member)
    if (!this.words.has(id)) this.words.set(id, typeInWords(this.adapter, member))
    return this.words.get(id)
  }

  /** The member `name` of each type that `owner` can have, where a package declares each. */
  members(owner: Node, name: string): readonly SymbolRef[] | undefined {
    return this.membersOf(this.typesOf(owner), name)
  }

  private membersOf(types: readonly TypeRef[] | undefined, name: string): readonly SymbolRef[] | undefined {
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
    if (!this.read.has(at)) this.read.set(at, this.readTypesOf(at))
    return this.read.get(at)
  }

  private readTypesOf(at: Node): readonly TypeRef[] | undefined {
    const { expression, name, arguments: args } = at as unknown as Parts
    switch (at.kind) {
      case SyntaxKind.Identifier: {
        const imported = this.imported(at)
        if (imported !== undefined) return imported === "unknown" ? undefined : this.typesOfSymbols([imported])
        const value = valueOfConst(this.project, at)
        return value === undefined ? undefined : this.typesOf(value)
      }
      case SyntaxKind.PropertyAccessExpression:
        return this.typesOfSymbols(this.members(expression!, textOf(name) ?? ""))
      case SyntaxKind.CallExpression:
        return this.written(this.typesOf(expression!)?.flatMap((type) => {
          // `update(ref, f)` is not `update(f)(ref)`: a signature that has no place for each argument says nothing of the call.
          const shapes = certain(() => this.adapter.callSignatures(type)).map((signature) => certain(() => this.adapter.signatureShape(signature)))
          // A list that is spread can be empty.
          const given = args!.filter(({ kind }) => kind !== SyntaxKind.SpreadElement).length
          const fitting = shapes.filter((shape) => certain(() => shape.rest) || certain(() => shape.parameters).length >= given)
          return fitting.length === 0 ? [undefined] : fitting.map((shape) => certain(() => shape.returnType))
        }))
      default:
        return undefined
    }
  }

  private typesOfSymbols(symbols: readonly SymbolRef[] | undefined): readonly TypeRef[] | undefined {
    return this.written(symbols?.map((symbol) => certain(() => this.adapter.typeOfSymbol(symbol))))
  }
}

/** What a `const` is given, where `name` is one. */
function valueOfConst(adapter: CheckerAdapter, name: Node): Node | undefined {
  const symbol = name.kind === SyntaxKind.Identifier ? certain(() => adapter.symbolAt(name)) : undefined
  const declaration = symbol === undefined ? undefined : certain(() => adapter.primaryDeclaration(symbol))
  const isConst = declaration?.kind === SyntaxKind.VariableDeclaration && declaration.parent !== undefined && bindingKind(declaration.parent) === "const"
  return isConst ? (declaration as unknown as Parts).initializer : undefined
}

/** Whether the import `symbol` gets from the packages what they export under that name. A declaration file of the project that passes it on can give it another
 * name than the file that runs does (`export { made as asked } from "pkg"`), so each step on the way stands in a source of the project, up to a package.
 * From there on the packages say it (`packages-alone.ts`). */
export function comesFromPackage(adapter: CheckerAdapter, symbol: SymbolRef, isInstalled: (path: string) => boolean): boolean {
  const isSource = (path: string): boolean => !isInstalled(path) && !DECLARATION_FILE.test(path)
  const isAll = (of: SymbolRef | undefined, is: (path: string) => boolean): of is SymbolRef => {
    const paths = of === undefined ? [] : adapter.declarationPaths(of)
    return paths.length > 0 && paths.every(is)
  }
  /** A package, or a source of the project whose every `export * from` leads to one: that form leaves no step. */
  const passesOn = (specifier: Node, seen: ReadonlySet<string> = new Set()): boolean => {
    const module = certain(() => adapter.symbolAt(specifier))
    if (isAll(module, isInstalled)) return true
    if (!isAll(module, isSource)) return false
    const key = adapter.declarationPaths(module).join("\n")
    return seen.has(key) || certain(() => adapter.declarationsOf(module)).every((file) => children(file).every((statement) => {
      const { exportClause, moduleSpecifier } = statement as unknown as Parts
      return statement.kind !== SyntaxKind.ExportDeclaration || exportClause !== undefined || moduleSpecifier === undefined || passesOn(moduleSpecifier, new Set([...seen, key]))
    }))
  }
  /** `undefined`: the next step stands in the same file. */
  const specifierOf = (declaration: Node): Node | "unknown" | undefined => {
    let at: Node | undefined = declaration
    while (at !== undefined && !STEPS.has(at.kind)) at = at.parent
    if (at === undefined) return "unknown"
    const { moduleSpecifier, moduleReference, expression } = at as unknown as Parts
    if (at.kind === SyntaxKind.ImportEqualsDeclaration) return (moduleReference as unknown as Parts).expression ?? "unknown" // `import a = b.c`: nobody asked where `b` is from.
    return at.kind === SyntaxKind.ExportAssignment ? (expression?.kind === SyntaxKind.Identifier ? undefined : "unknown") : moduleSpecifier
  }

  const seen = new Set<number>()
  for (let at: SymbolRef | undefined = symbol; at !== undefined && !seen.has(adapter.symbolId(at)); at = adapter.aliasedSymbol(at)) {
    if (isAll(at, isInstalled)) return true
    if (!isAll(at, isSource) || !adapter.symbolFacts(at).has("alias")) return false
    seen.add(adapter.symbolId(at))
    const alias = at
    const specifiers = certain(() => adapter.declarationsOf(alias)).map(specifierOf)
    if (specifiers.some((specifier) => specifier === "unknown" || (specifier !== undefined && !passesOn(specifier)))) return false
  }
  return false
}
const DECLARATION_FILE = /\.d\.(?:[^/]+\.)?[cm]?ts$/i
const STEPS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ImportDeclaration, SyntaxKind.ExportDeclaration, SyntaxKind.ImportEqualsDeclaration, SyntaxKind.ExportAssignment])
