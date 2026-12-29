import type { Diagnostic } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import type { CheckerAdapter, Node, SourceFile, SymbolRef } from "../tsapi.ts"
import { certain } from "../tsapi.ts"
import { NATIVE_ERROR_CONSTRUCTORS } from "@ts-lean/tsir/builtins"
import { caches, createTypeMapContext } from "./context.ts"
import type { CheckerType, TypeMapContext } from "./context.ts"
import { isDiagnostic, typeDiagnostic } from "./codes.ts"
import { declIdOrRefusal } from "./naming.ts"
import { callableShape } from "./structural.ts"
import { collectTypeDecls } from "./collect.ts"
import { importedRecordClasses } from "./context.ts"
import { isErrorClassShape, isRecordClassRefusal, programClassOf, recordClassShape, topLevelOf } from "./class-shape.ts"
import { dataClassOf, serviceTable } from "../adapters/effect-types.ts"

/** The type collection of one program module in a context of its own (T-P6-47): the same `collectTypeDecls(ctx, [file])`
 * the module's lowering runs, so its verdict on each of its classes is the one that module emits. `done` is false while
 * the collection runs (a class of a module whose collection is under way is met on an import cycle). */
interface OwnerCollection {
  readonly ctx: TypeMapContext
  done: boolean
  /** Whether the collection met a module whose collection was under way (it, or one it led to, names a class of a module
   * on the stack): an import cycle. Such a run refuses every class of the cycle it meets, so a refusal it decides may be
   * one the module's own lowering does not make. An admission it decides the lowering makes too (it refuses only more). */
  cyclic: boolean
}

/** The owner collections under way, per checker adapter, innermost last. */
const collectingByAdapter = new WeakMap<CheckerAdapter, OwnerCollection[]>()

function collectingOf(adapter: CheckerAdapter): OwnerCollection[] {
  let stack = collectingByAdapter.get(adapter)
  if (stack === undefined) collectingByAdapter.set(adapter, (stack = []))
  return stack
}

/** The owner collections, per checker adapter (one per loaded program), by repository root and module file. A collection
 * is a function of the program alone, so it is run at most once per program, whichever module asks first. */
const ownerCollections = new WeakMap<CheckerAdapter, Map<string, OwnerCollection>>()

export function ownerCollection(ctx: TypeMapContext, file: SourceFile): OwnerCollection {
  let byFile = ownerCollections.get(ctx.adapter)
  if (byFile === undefined) ownerCollections.set(ctx.adapter, (byFile = new Map()))
  const key = `${ctx.repoRoot}\u0000${file.fileName}`
  const found = byFile.get(key)
  if (found !== undefined) return found
  const owner: OwnerCollection = {
    ctx: createTypeMapContext({ adapter: ctx.adapter, sourceFile: file, sourceFiles: ctx.sourceFiles, repoRoot: ctx.repoRoot, ...(ctx.maxDepth === undefined ? {} : { maxDepth: ctx.maxDepth }) }),
    done: false,
    cyclic: false,
  }
  byFile.set(key, owner)
  const collecting = collectingOf(ctx.adapter)
  collecting.push(owner)
  try {
    collectTypeDecls(owner.ctx, [file], "types")
  } catch (error) {
    byFile.delete(key)
    throw error
  } finally {
    collecting.pop()
  }
  owner.done = true
  return owner
}

/** The top-level statements of a module, as a set (T-P6-66): asked once per name-cache hit, so a membership test is a lookup. */
const topLevelStatementsOf = new WeakMap<SourceFile, ReadonlySet<Node>>()

/** Whether `symbol` is declared by a top-level statement of the module whose types this context collects (T-P6-66). Its name
 * caches (`ids`, `aliases`, `namedAliases`, `unreadable`) are filled from those statements only, so a symbol
 * declared only inside a namespace or a function of the module, or in another module, is never one of their entries,
 * whatever name it shares with one: keyed by declaration, not name. An enum member is declared by no statement, so it is
 * never one either (its enum may be refused: `refusedEnumUse`). */
export function isOwnTopLevel(ctx: TypeMapContext, symbol: SymbolRef): boolean {
  let statements = topLevelStatementsOf.get(ctx.sourceFile)
  if (statements === undefined) topLevelStatementsOf.set(ctx.sourceFile, (statements = new Set(ctx.sourceFile.statements ?? [])))
  const own = statements
  return certain(() => ctx.adapter.declarationsOf(symbol)).some((declaration) => own.has(declaration))
}

/** The refusal of a type whose symbol is an enum the collection refused, or a member of one (T-P6-205): decided by the enum's
 * declaration, so another enum, or a member of another, that shares a name is not met. The checker gives a type of a
 * one-member enum the member as its symbol, and gives a member the enum of the file that declares it, without the parts of
 * other files: `refusedEnums` holds every part. */
export function refusedEnumUse(ctx: TypeMapContext, symbol: SymbolRef, at: Node): Diagnostic | undefined {
  const { adapter } = ctx
  const refused = caches(ctx).refusedEnums
  if (refused.size === 0) return undefined
  const member = adapter.symbolFacts(symbol).has("enumMember")
  const owner = member ? certain(() => adapter.parentSymbol(symbol)) : symbol
  if (owner === undefined || !certain(() => adapter.declarationsOf(owner)).some((declaration) => refused.has(declaration))) return undefined
  const name = adapter.symbolName(owner)
  return typeDiagnostic(ctx, "TSL-E114", at, member ? `enum member ${name}.${adapter.symbolName(symbol)}` : `enum ${name}`)
}

/** Whether a name-cache entry for `name` is the declaration of `symbol` (T-P6-66): the name is cached, and the symbol is the
 * module's top-level declaration it was cached from. A name no cache holds asks the checker nothing. */
export function ownsNameKey(ctx: TypeMapContext, name: string, symbol: SymbolRef): boolean {
  const cached = caches(ctx)
  if (!cached.ids.has(name) && !cached.aliases.has(name) && !cached.namedAliases.has(name)) return false
  return isOwnTopLevel(ctx, symbol)
}

/** A class declared inside a namespace or a function of THIS module (T-P6-66): the module's collection makes records of its
 * top-level classes only, so such a class has none. It is refused TSL-E107, never mapped to the record of a top-level class
 * that shares its name (keyed by declaration, not name; T-P6-47 refuses the same class met from another module). */
export function ownNestedClassType(ctx: TypeMapContext, type: CheckerType, typeSymbol: SymbolRef, at: Node): Diagnostic | undefined {
  const adapter = ctx.adapter
  if (!adapter.symbolFacts(typeSymbol).has("class")) return undefined
  const program = programClassOf(ctx, typeSymbol)
  if (program === undefined || program.file !== ctx.sourceFile) return undefined
  const { declaration, file } = program
  if (topLevelOf(file).statements.has(declaration)) return undefined
  // A tagged data class is the record of its data fields wherever it is declared (EL-COMP-011 §6). A service class needs no
  // test here: the service table holds top-level declarations only.
  if (dataClassOf(adapter, declaration) !== undefined) return undefined
  // `typeof C` (the class value) has construct signatures; an instance type has none.
  if (callableShape(ctx, type, true).constructs > 0) return undefined
  const name = (declaration as unknown as { readonly name?: { readonly text?: string } }).name?.text ?? adapter.symbolName(typeSymbol)
  return typeDiagnostic(ctx, "TSL-E107", at, `class ${name} of this module is declared inside a function or a namespace: a class record is a top-level class of its module, which this class is not`)
}

/** T-P6-47: the type of an instance of a user class declared in ANOTHER module of the program is what the class's own
 * module decides for it, the class lowering's verdict (`recordClassShape`, then its record in pass 5): a reference to the
 * record `t:<file>#<Class>` that module declares, or TSL-E107 naming the code that module refuses the class with. Never a
 * structural record of the instance type, which reads its methods as own data fields (they are on the prototype) and maps
 * a class the lowering refuses. `undefined` for any other type: not a class instance type (`typeof C` has construct
 * signatures), a class of this module (its own collection decides it, pass 4), a library or ambient class, an Effect
 * adapter class (a tagged data class or a service, EL-COMP-011 §5/§6). */
export function importedClassType(ctx: TypeMapContext, type: CheckerType, typeSymbol: SymbolRef, at: Node): TsirType | Diagnostic | undefined {
  const adapter = ctx.adapter
  if (!adapter.symbolFacts(typeSymbol).has("class")) return undefined
  // A type's symbol is the class's own (never an import alias): no canonical resolution is needed.
  const program = programClassOf(ctx, typeSymbol)
  if (program === undefined || program.file === ctx.sourceFile) return undefined
  const { declaration, file } = program
  if (dataClassOf(adapter, declaration) !== undefined || serviceTable(adapter, ctx.sourceFiles).byDeclaration.has(declaration)) return undefined
  // `typeof C` (the class value) has construct signatures; an instance type has none.
  if (callableShape(ctx, type, true).constructs > 0) return undefined
  const name = (declaration as unknown as { readonly name?: { readonly text?: string } }).name?.text
  // An anonymous class (`export default class { … }`) has no name to key a record by, in its module or here.
  if (name === undefined) return typeDiagnostic(ctx, "TSL-E107", at, "an anonymous class of another module: a class record is keyed by the class's name, and this class has none")
  // The module's collection keys a record by a TOP-LEVEL class's name (`t:<file>#<Class>`): a class declared in a function
  // or a namespace there is not that record, even when a top-level class of its module shares its name (keyed by
  // declaration, not name). It has no record of its own, so it is refused, never mapped to the other class's record.
  if (!(file.statements ?? []).some((statement) => statement === declaration)) {
    return typeDiagnostic(ctx, "TSL-E107", at, `class ${name} of another module is declared inside a function or a namespace there: a class record is a top-level class of its module, which this class is not`)
  }
  const id = declIdOrRefusal(ctx, file, name, at)
  if (isDiagnostic(id)) return id
  const refused = (detail: string): Diagnostic => typeDiagnostic(ctx, "TSL-E107", at, `class ${name} of another module (${id}): ${detail}`)
  const owner = ownerCollection(ctx, file)
  if (!owner.done) {
    // Every collection from that one to the innermost is on the cycle.
    const collecting = collectingOf(adapter)
    for (const member of collecting.slice(collecting.indexOf(owner))) member.cyclic = true
    return refused("its module's types are being collected, so this use is on an import cycle with it, which a Lean import cannot be")
  }
  const ownerCaches = caches(owner.ctx)
  const members = ownerCaches.recordClasses.get(id)
  if (members !== undefined && ownerCaches.decls.has(id)) {
    let known = importedRecordClasses.get(adapter)
    if (known === undefined) importedRecordClasses.set(adapter, (known = new Map()))
    known.set(`${ctx.repoRoot}\u0000${id}`, members)
    return { k: "ref", decl: id }
  }
  const shape = recordClassShape(file, declaration, ctx)
  if (isErrorClassShape(shape)) return refused(`it extends ${shape.error}: its instance is the modelled error value, which only \`new\` builds (a type position does not name it)`)
  if (isRecordClassRefusal(shape)) return refused(`${shape.code} ${shape.detail}`)
  const cause = ownerCaches.aliases.get(name)
  // Named by its code alone: the cause is reported at the class in its own module, and a cause that is itself such a refusal
  // (two classes whose records name each other) would otherwise nest the whole chain in the message.
  if (cause !== undefined && isDiagnostic(cause)) {
    return refused(owner.cyclic ? `its record is refused (${cause.code}) where its module's records and this module's name each other, an import cycle` : `its module refuses its record (${cause.code})`)
  }
  return refused("its module declares no record for it (an ambient or merged class is outside v0 records)")
}
