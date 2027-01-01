import { declEdges, declarationGroups, isRecursive } from "@ts-lean/tsir"
import type { Diagnostic, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import type { CheckerAdapter, Node, SourceFile, SymbolRef } from "../tsapi.ts"
import { CheckerPanicError, SyntaxKind, certain } from "../tsapi.ts"
import { spanOf } from "../span.ts"
import { ownerCollection } from "./classes.ts"
import { TYPE_CODES, isDiagnostic, typeDiagnostic } from "./codes.ts"
import type { TypeDiagnosticCode } from "./codes.ts"
import { caches } from "./context.ts"
import type { CheckerType, ClassMember, RefusedType, TypeMapContext } from "./context.ts"
import { membersKey, unionsByMembers } from "./union-aliases.ts"

/* The types that stay in the module that declares them (T-P6-413, EL-COMP-018).
 *
 * TypeScript compares types by shape, so an object type of another module is mapped where it is used, and the Lean type of its
 * shape is one for the program. A declaration that reaches itself has no such shape: Lean compares it by name. It stays in its
 * module, and so does every declaration that reaches one. A use of such a type in another module is a reference to it.
 *
 * A module knows these declarations before it maps a type of its own, so no order of the uses decides anything. They come from the
 * collection that each module runs once per program (`ownerCollection`). */

/** What a module gives the modules that use its types. */
interface ModuleTypes {
  /** The declarations that stay in the module, and those of the module that they reach. */
  readonly decls: ReadonlyMap<string, TsirTypeDecl>
  /** Those that a name of the module refers to. */
  readonly named: ReadonlySet<TypeId>
  /** The interfaces, by the id of their checker symbol. */
  readonly bySymbol: ReadonlyMap<number, TypeId>
  /** The other types that are at one, by their checker id: a type literal, an instantiation of a generic. */
  readonly byType: ReadonlyMap<number, TypeId>
  /** The unions that an alias declares, by their members (`membersKey`). */
  readonly unions: ReadonlyMap<string, TypeId>
  readonly variantRecords: ReadonlyMap<number, readonly { readonly union: TypeId; readonly record: TypeId }[]>
  /** Of all its unions: one that a staying declaration holds is met below it. */
  readonly classMembers: ReadonlyMap<TypeId, readonly ClassMember[]>
  readonly refused: readonly (RefusedType & { readonly type: number; readonly members: string | undefined })[]
}

/** What of a module is followed to other modules: its type declarations, or all of it. */
export type Reach = "types" | "module"

/** The modules that a module names, in all of it and in its type declarations, and whether one of these asks for the type of a value. */
interface Imports {
  readonly module: ReadonlySet<SourceFile>
  readonly types: ReadonlySet<SourceFile>
  readonly valueTypes: boolean
}

/** What is known of the modules of one loaded program. */
interface ProgramModules {
  readonly types: Map<string, ModuleTypes | undefined>
  readonly imports: Map<SourceFile, Imports>
  /** The modules that each module leads to. */
  readonly reached: Readonly<Record<Reach, Map<SourceFile, ReadonlySet<SourceFile>>>>
  /** The modules whose imports or types the checker failed to read. */
  readonly failed: Map<SourceFile, CheckerPanicError>
}

const programs = new WeakMap<CheckerAdapter, ProgramModules>()

function programModules(adapter: CheckerAdapter): ProgramModules {
  let known = programs.get(adapter)
  if (known === undefined) programs.set(adapter, (known = { types: new Map(), imports: new Map(), reached: { types: new Map(), module: new Map() }, failed: new Map() }))
  return known
}

/** Gives the module being mapped the types that stay in the modules it reaches. Asked once, before its own types are collected. */
export function knowOtherModules(ctx: TypeMapContext, reach: Reach): void {
  const own = caches(ctx)
  const { foreign } = own
  // By name: two modules may declare one union, and which of them names it in this one does not depend on the order of the imports.
  const reached = [...reachedFrom(ctx, ctx.sourceFile, reach)].sort((a, b) => (a.fileName < b.fileName ? -1 : 1))
  const given = reached.filter((file) => file !== ctx.sourceFile).map((file) => {
    if (onCycle(ctx, file)) foreign.cyclic.add(file)
    return typesOf(ctx, file)
  })
  const { failed } = programModules(ctx.adapter)
  foreign.failed = [ctx.sourceFile, ...reached].flatMap((file) => failed.get(file) ?? [])[0]
  for (const types of given) {
    if (types === undefined) continue
    for (const [id, decl] of types.decls) {
      foreign.ids.add(id)
      own.decls.set(id, decl)
    }
    for (const id of types.named) foreign.named.add(id)
    for (const [symbol, id] of types.bySymbol) foreign.bySymbol.set(symbol, id)
    for (const [type, id] of types.byType) foreign.byType.set(type, id)
    for (const [members, id] of types.unions) foreign.unions.set(members, id)
    for (const [type, variants] of types.variantRecords) own.variantRecords.set(type, [...(own.variantRecords.get(type) ?? []), ...variants])
    for (const [union, members] of types.classMembers) own.classMembers.set(union, members)
    for (const refusal of types.refused) {
      foreign.refusedTypes.set(refusal.type, refusal)
      if (refusal.members !== undefined) foreign.refusedUnions.set(refusal.members, refusal)
    }
  }
}

/** The declaration of another module that an object type or a union is at. `undefined` for any other type. When the checker failed to
 * read what a module gives, a type declared outside this one may stay in its module: the failure is that of the type. */
export function typeOfAnotherModule(ctx: TypeMapContext, type: CheckerType): TsirType | undefined {
  const { foreign } = caches(ctx)
  // The elements of an array are asked for on their own.
  if (foreign.failed !== undefined && !certain(() => ctx.adapter.typeFacts(type).has("array")) && homeOf(ctx, type).file !== ctx.sourceFile) throw foreign.failed
  let id = foreign.byType.get(ctx.adapter.typeId(type))
  if (id === undefined && foreign.bySymbol.size > 0) {
    const symbol = certain(() => ctx.adapter.typeSymbol(type))
    id = symbol === undefined ? undefined : foreign.bySymbol.get(ctx.adapter.symbolId(symbol))
  }
  return id === undefined ? undefined : { k: "ref", decl: id }
}

/** The refusal of a type at a use, which names the module of the type: that of its own module when that module refuses it, and that of
 * the recursion when the module is on a cycle of modules whose types name each other. */
export function refusedAtUse(ctx: TypeMapContext, type: CheckerType, at: Node, refusal: Diagnostic): Diagnostic {
  const refused = refusedByItsModule(ctx, type)
  if (refused !== undefined) return refusalOf(ctx, refused, at)
  if (refusal.code !== "TSL-E118") return refusal
  const { symbol, file } = homeOf(ctx, type)
  if (symbol === undefined || file === undefined || !caches(ctx).foreign.cyclic.has(file)) return refusal
  return typeDiagnostic(ctx, "TSL-E118", at, `recursive type ${ctx.adapter.symbolName(symbol)} of ${spanOf(file, file, ctx.repoRoot).file}, a module on a cycle of modules whose types name each other: put the types of the cycle in one module`)
}

/** The name that a type has, or the literal that spells it, and the file of its declaration. */
function homeOf(ctx: TypeMapContext, type: CheckerType): { readonly symbol?: SymbolRef | undefined; readonly file?: SourceFile | undefined } {
  const symbol = certain(() => ctx.adapter.aliasSymbol(type) ?? ctx.adapter.typeSymbol(type))
  const declaration = symbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(symbol))
  return { symbol, file: declaration === undefined ? undefined : certain(() => ctx.adapter.sourceFileOf(declaration)) }
}

/** Whether a module leads to itself through the types it imports: no Lean module can import itself. */
const onCycle = (ctx: TypeMapContext, file: SourceFile): boolean => reachedFrom(ctx, file, "types").has(file)

function refusedByItsModule(ctx: TypeMapContext, type: CheckerType): RefusedType | undefined {
  const { refusedTypes, refusedUnions } = caches(ctx).foreign
  const known = refusedTypes.get(ctx.adapter.typeId(type))
  if (known !== undefined) return known
  const members = membersKey(ctx, certain(() => ctx.adapter.unionParts(type)))
  return members === undefined ? undefined : refusedUnions.get(members.key)
}

const refusalOf = (ctx: TypeMapContext, { name, module, cause }: RefusedType, at: Node): Diagnostic => ({
  ...typeDiagnostic(ctx, cause.code in TYPE_CODES ? (cause.code as TypeDiagnosticCode) : "TSL-E116", at, `type ${name} is refused by its module ${module}: ${cause.message}`),
  code: cause.code,
})

/** What `file` gives, or nothing: it is on a cycle of modules whose types name each other, its collection is under way, or the checker
 * failed on it. A use of its recursive type is then refused as the type is met. */
function typesOf(ctx: TypeMapContext, file: SourceFile): ModuleTypes | undefined {
  const { types } = programModules(ctx.adapter)
  const key = `${ctx.repoRoot}\u0000${file.fileName}`
  if (types.has(key)) return types.get(key)
  if (onCycle(ctx, file)) {
    types.set(key, undefined)
    return undefined
  }
  const owner = ownerCollection(ctx, file)
  // Under way: a global type leads from `file` back here, and no import says so. What it gives is read when it is done.
  if (!owner.done) return undefined
  const found = unlessPanic(() => {
    // A declaration that the collection set aside: which others stay in the module is not known.
    if (caches(owner.ctx).unreadable.size > 0) throw new CheckerPanicError(`the types of ${spanOf(file, file, ctx.repoRoot).file}`)
    return read(owner.ctx)
  }, (panic) => void programModules(ctx.adapter).failed.set(file, panic))
  types.set(key, found)
  return found
}

const TYPE_DECLARATIONS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.InterfaceDeclaration, SyntaxKind.TypeAliasDeclaration, SyntaxKind.ClassDeclaration])
/** The statements that name types for the type declarations of the module: `namespace N { type T = … }`, `import T = N.T`. */
const NAMES_OF_TYPES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ModuleDeclaration, SyntaxKind.ImportEqualsDeclaration])

/** What the collection of a module found that stays in it. */
function read(ctx: TypeMapContext): ModuleTypes {
  const { adapter } = ctx
  const own = caches(ctx)
  const staying = stayingDeclarations(own.decls)
  const stays = (id: string | undefined): id is TypeId => id !== undefined && staying.has(id)
  const decls = new Map<string, TsirTypeDecl>()
  const reach = (id: string): void => {
    const decl = own.decls.get(id)
    if (decl === undefined || decls.has(id) || own.foreign.ids.has(id)) return
    decls.set(id, decl)
    for (const edge of declEdges(decl)) reach(edge.id)
  }
  for (const id of own.decls.keys()) if (stays(id)) reach(id)

  const bySymbol = new Map<number, TypeId>()
  const refused: ModuleTypes["refused"][number][] = []
  for (const statement of ctx.sourceFile.statements ?? []) {
    if (!TYPE_DECLARATIONS.has(statement.kind)) continue
    const nameNode = (statement as unknown as { readonly name?: Node }).name
    if (nameNode === undefined) continue
    const name = textOf(nameNode)
    const id = own.ids.get(name)
    if (stays(id)) {
      const symbol = certain(() => adapter.symbolAt(nameNode))
      if (symbol !== undefined) bySymbol.set(adapter.symbolId(symbol), id)
    }
    const cause = own.refusedUnions.get(name) ?? own.aliases.get(name)
    if (cause === undefined || !isDiagnostic(cause)) continue
    const type = certain(() => adapter.typeAt(nameNode))
    if (type === undefined) continue
    const members = membersKey(ctx, certain(() => adapter.unionParts(type)))?.key
    refused.push({ name, module: spanOf(ctx.sourceFile, ctx.sourceFile, ctx.repoRoot).file, cause, type: adapter.typeId(type), members })
  }
  return {
    decls,
    named: new Set([...own.ids.values()].filter(stays)),
    bySymbol,
    byType: new Map([...own.declared].filter(([, id]) => stays(id))),
    unions: new Map(unionsByMembers(ctx).flatMap(([members, alias]) => {
      const id = own.ids.get(alias)
      return stays(id) ? [[members, id] as const] : []
    })),
    variantRecords: new Map([...own.variantRecords].map(([type, variants]) => [type, variants.filter(({ union }) => stays(union))] as const)),
    classMembers: own.classMembers,
    refused,
  }
}

/** The declarations that have no canonical shape: those that reach themselves, and those that reach one of them. */
function stayingDeclarations(decls: ReadonlyMap<string, TsirTypeDecl>): ReadonlySet<string> {
  const groups = declarationGroups(decls)
  const usedBy = new Map<string, string[]>()
  for (const [id, decl] of decls) {
    for (const edge of declEdges(decl)) {
      const users = usedBy.get(edge.id)
      if (users === undefined) usedBy.set(edge.id, [id])
      else users.push(id)
    }
  }
  const staying = new Set([...decls.keys()].filter((id) => isRecursive(decls, groups, id)))
  // A set also visits what is added to it on the way, once.
  for (const id of staying) for (const user of usedBy.get(id) ?? []) staying.add(user)
  return staying
}

/** The modules that a module leads to through its imports: itself only when it is on a cycle of them. */
function reachedFrom(ctx: TypeMapContext, file: SourceFile, reach: Reach): ReadonlySet<SourceFile> {
  const reached = programModules(ctx.adapter).reached[reach]
  const known = reached.get(file)
  if (known !== undefined) return known
  // The type of a value (`typeof x`, a class field without a type) is that of an expression, which may lead through any import.
  const named = (from: SourceFile): Iterable<SourceFile> => {
    const imports = importsOf(ctx, from)
    return reach === "types" && imports.valueTypes ? reachedFrom(ctx, from, "module") : imports[reach]
  }
  const found = new Set(named(file))
  for (const module of found) for (const next of named(module)) found.add(next)
  reached.set(file, found)
  return found
}

function importsOf(ctx: TypeMapContext, file: SourceFile): Imports {
  const { imports } = programModules(ctx.adapter)
  let known = imports.get(file)
  if (known === undefined) {
    known = unlessPanic(() => readImports(ctx, file), (panic) => {
      programModules(ctx.adapter).failed.set(file, panic)
      return { types: new Set(), module: new Set(), valueTypes: false }
    })
    imports.set(file, known)
  }
  return known
}

/** The modules that the imports of `file` name: of a name, those that declare it, through any re-export; of a namespace, the module
 * and all that it exports again. */
function readImports(ctx: TypeMapContext, file: SourceFile): Imports {
  const { adapter } = ctx
  const names: Node[] = []
  const byName = new Map<string, readonly SourceFile[]>()
  for (const statement of file.statements ?? []) {
    if (statement.kind !== SyntaxKind.ImportDeclaration) continue
    const { importClause, moduleSpecifier } = statement as unknown as { readonly moduleSpecifier: Node; readonly importClause?: { readonly name?: Node; readonly namedBindings?: Node } }
    if (importClause?.name !== undefined) names.push(importClause.name)
    const bindings = importClause?.namedBindings
    if (bindings?.kind === SyntaxKind.NamespaceImport) byName.set(textOf((bindings as unknown as { readonly name: Node }).name), exportedModules(ctx, moduleSpecifier))
    else for (const element of (bindings as unknown as { readonly elements?: readonly { readonly name: Node }[] } | undefined)?.elements ?? []) names.push(element.name)
  }
  const symbols = names.length === 0 ? [] : certain(() => adapter.symbolsAt(names))
  for (const [i, name] of names.entries()) {
    const symbol = symbols[i]
    const target = symbol === undefined ? undefined : certain(() => adapter.canonicalSymbol(symbol))
    const declarations = target === undefined ? [] : certain(() => adapter.declarationsOf(target))
    byName.set(textOf(name), declarations.flatMap((declaration) => ownFile(ctx, certain(() => adapter.sourceFileOf(declaration)))))
  }
  const spelled = spelledBy(file)
  const modulesOf = (specifiers: readonly Node[]): readonly SourceFile[] => specifiers.flatMap((specifier) => exportedModules(ctx, specifier))
  return {
    module: new Set([...modulesOf(spelled.inPlace), ...[...byName.values()].flat()]),
    types: new Set([...modulesOf(spelled.inTypes), ...[...spelled.names].flatMap((name) => byName.get(name) ?? [])]),
    valueTypes: spelled.valueTypes,
  }
}

const textOf = (name: Node): string => (name as unknown as { readonly text: string }).text

/** `file` when it is a module of the program: one of a package, or of declarations alone, declares nothing in Lean. */
const ownFile = (ctx: TypeMapContext, file: SourceFile | undefined): readonly SourceFile[] =>
  file !== undefined && !file.isDeclarationFile && ctx.sourceFiles.includes(file) ? [file] : []

/** The module a specifier names, and those it exports again. */
function exportedModules(ctx: TypeMapContext, specifier: Node, met = new Set<SourceFile>()): readonly SourceFile[] {
  const symbol = certain(() => ctx.adapter.symbolAt(specifier))
  const declaration = symbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(symbol))
  for (const file of ownFile(ctx, declaration as SourceFile | undefined)) {
    if (met.has(file)) continue
    met.add(file)
    for (const statement of file.statements ?? []) {
      const from = statement.kind === SyntaxKind.ExportDeclaration ? (statement as unknown as { readonly moduleSpecifier?: Node }).moduleSpecifier : undefined
      if (from !== undefined) exportedModules(ctx, from, met)
    }
  }
  return [...met]
}

/** What a module spells: the specifiers of the types it imports in place, and of its type declarations the identifiers and whether
 * one asks for the type of a value. The body of a method is no part of a type. */
function spelledBy(file: SourceFile): { readonly names: ReadonlySet<string>; readonly valueTypes: boolean; readonly inTypes: readonly Node[]; readonly inPlace: readonly Node[] } {
  const names = new Set<string>()
  const inTypes: Node[] = []
  const inPlace: Node[] = []
  let valueTypes = false
  const visit = (node: Node, inType: boolean): void => {
    const ofType = inType && node.kind !== SyntaxKind.Block
    if (node.kind === SyntaxKind.ImportType) {
      const { literal } = (node as unknown as { readonly argument: { readonly literal: Node } }).argument
      inPlace.push(literal)
      if (ofType) inTypes.push(literal)
    }
    if (ofType) {
      if (node.kind === SyntaxKind.Identifier) names.add(textOf(node))
      if (node.kind === SyntaxKind.TypeQuery || (node.kind === SyntaxKind.PropertyDeclaration && (node as unknown as { readonly type?: Node }).type === undefined)) valueTypes = true
    }
    node.forEachChild((child) => {
      if (child != null) visit(child, ofType)
    })
  }
  for (const statement of file.statements ?? []) visit(statement, TYPE_DECLARATIONS.has(statement.kind) || NAMES_OF_TYPES.has(statement.kind))
  return { names, valueTypes, inTypes, inPlace }
}

/** `ask()`, or `otherwise()` when the checker fails. */
function unlessPanic<T>(ask: () => T, otherwise: (panic: CheckerPanicError) => T): T {
  try {
    return ask()
  } catch (error) {
    if (!(error instanceof CheckerPanicError)) throw error
    return otherwise(error)
  }
}
