import { refuse } from "../diagnostics.ts"
import { spanOf } from "../span.ts"
import type { Diagnostic } from "@ts-lean/tsir"
import { declarationGroups, settle } from "@ts-lean/tsir"
import type { TsirTypeDecl, TsirField, TypeId } from "@ts-lean/tsir"
import type { ClassDeclaration, EnumDeclaration, InterfaceDeclaration, Node, SourceFile, TypeAliasDeclaration } from "../tsapi.ts"
import type { SymbolRef } from "../tsapi.ts"
import { CheckerPanicError, InfiniteLiteralTypeError, SyntaxKind, certain } from "../tsapi.ts"
import { dependentNonFiniteMessage, firstNonFiniteLiteral, nonFiniteLiteralMessage } from "../literal-range.ts"
import { dataClassOf, registerDataClassRecord, serviceTable } from "../adapters/effect-types.ts"
import { accessorRefusal } from "../ownership/realm.ts"
import { caches, checkpointTypeMap, declarationSpan, declareType, mapType, noteDeclSite, retractType, rollbackTypeMap } from "./context.ts"
import type { CheckerType, TypeMapContext } from "./context.ts"
import { TYPE_CODES, isDiagnostic, typeDiagnostic } from "./codes.ts"
import type { TypeDiagnosticCode } from "./codes.ts"
import { declIdOrRefusal, declRefs, inexactNameRefusal, isGenericDeclaration, isRealmMember, symbolKeyRefusal, literalValue, mapPropertyField, nonPositiveDeclarations, passthroughField, propertyShape, recordField, typeRefs } from "./naming.ts"
import { declarationNames, declaredName, symbolKeyOf } from "./names.ts"
import { exactPropertyName } from "./exact-text.ts"
import { mapAliasTargetNode } from "./alias-target.ts"
import { orderedProperties } from "./member-order.ts"
import { callableObjectRefusal, callableShape, inheritedFieldRefusal, notADictionary, unsettledRecords } from "./structural.ts"
import { constructsNothing, isAmbientClass, isErrorClassShape, isRecordClassRefusal, recordClassShape } from "./class-shape.ts"
import type { RecordClassShape } from "./class-shape.ts"
import { chooseVariants } from "./map-type.ts"
import { knowOtherModules } from "./other-modules.ts"
import type { Reach } from "./other-modules.ts"

/** Pre-pass: collect the named top-level declarations (interfaces, enums,
 * type aliases, classes) of the mapped files into the context caches, so
 * later `mapType` calls resolve `ref`s. Recursive declarations work: the decl
 * id is registered before the fields map. Only top-level declarations are
 * collected (v0 scope). `reach` says which imports lead to the types of other
 * modules: all, or those of the type declarations when only these are mapped. */
export function collectTypeDecls(
  ctx: TypeMapContext,
  files?: readonly SourceFile[],
  reach: Reach = "module",
): ReadonlyMap<string, TsirTypeDecl> {
  // A declaration whose type is out of the checker's reach must not end the extraction of the project in an uncaught panic.
  // Two causes are known: it spells a numeric literal past the double range, or names something that does (`type U = T |
  // string` with `type T = 1e999`: T-CHK-35, C09.35), and any other contained checker panic that reaches one of the
  // `certain` reads of this collection (T-CHK-13, C09.37). The pass that hit it is rolled back, the declaration is set aside,
  // and the collection runs again without it; the set-aside declarations are refused once the pass succeeds, `TSL-E218`
  // for the infinite literal (decided by class) and `TSL-E241` naming the query for any other panic. Each retry sets one more
  // declaration aside, so the loop ends. Only a `CheckerPanicError` is caught here: any other error is a defect and is thrown.
  const aside = new Map<string, SetAside>()
  knowOtherModules(ctx, reach)
  const checkpoint = checkpointTypeMap(ctx)
  for (;;) {
    const progress: CollectProgress = { current: undefined }
    try {
      const collected = collectTypeDeclsOnce(ctx, files, aside, progress)
      // A union refused by this pass after an object type claimed one of its variants (T-P2-77: positivity, a transitive
      // refusal) left that object on a record the checker path no longer gives it: the pass runs again with the union
      // unclaimable, so the object maps as if the union were never declared, whichever was declared first, and a name the
      // union took is free (T-P6-208). Each retry makes at least one more union unclaimable, so the loop ends.
      const refusedClaims = [...caches(ctx).claimedUnions].filter((id) => !caches(ctx).decls.has(id) && !caches(ctx).unclaimableUnions.has(id))
      if (refusedClaims.length > 0) {
        rollbackTypeMap(ctx, checkpoint)
        for (const id of refusedClaims) caches(ctx).unclaimableUnions.add(id)
        continue
      }
      // An object read before the declaration with its fields was mapped is at a record of its own, while a value of its type
      // is at that declaration: the pass runs again with what this one found (T-P6-208). The record of an object is settled
      // once those of the objects in it are, so each retry settles one more level of nesting and the loop ends.
      const unsettled = unsettledRecords(ctx)
      if (unsettled.size > 0) {
        rollbackTypeMap(ctx, checkpoint)
        for (const [id, record] of unsettled) caches(ctx).settledRecords.set(id, record)
        continue
      }
      for (const declaration of aside.values()) refuseUnreadableDeclaration(ctx, declaration)
      return collected
    } catch (error) {
      const culprit = progress.current
      if (!(error instanceof CheckerPanicError) || culprit === undefined) throw error
      const key = declarationKey(culprit.statement, culprit.file)
      if (aside.has(key)) throw error
      rollbackTypeMap(ctx, checkpoint)
      // The declaration set aside may be the one an earlier pass settled a record at (T-P6-208).
      caches(ctx).settledRecords.clear()
      aside.set(key, { ...culprit, panic: error })
    }
  }
}

/** The declaration the collection is working on, so a panic out of a pass names the one to set aside. */
interface CollectProgress {
  current: WorkedOn | undefined
}

interface WorkedOn {
  readonly statement: Node
  readonly file: SourceFile
  /** The parts of an enum, once they are read. */
  readonly parts?: readonly Node[] | undefined
}

/** A declaration the collection set aside, and the contained panic that did it. */
interface SetAside extends WorkedOn {
  readonly panic: CheckerPanicError
}

/** Cache the refusal of a declaration under each of its names, so every reference to it re-refuses. */
function cacheRefusal(ctx: TypeMapContext, statement: Node, refusal: Diagnostic): void {
  for (const name of declarationNames(statement)) caches(ctx).aliases.set(name, refusal)
}

/** Cache the id of a declaration under each of its names. */
function cacheId(ctx: TypeMapContext, statement: Node, id: TypeId): void {
  for (const name of declarationNames(statement)) caches(ctx).ids.set(name, id)
}

const declarationKey = (statement: Node, file: SourceFile): string => `${file.fileName}:${statement.getStart(file)}:${statement.getEnd()}`

/** The refusal of a declaration the collection set aside: located at the statement, so the lowering's outcome for it is refused
 * with it (`surfaceTypeRefusals`). The infinite literal is `TSL-E218`; any other contained panic is `TSL-E241` naming the query.
 * A later reference to the name resolves to the refusal (the `aliases` entry every published refusal leaves), so a type that
 * only names the set-aside declaration is refused with it and never maps around it. */
function refuseUnreadableDeclaration(ctx: TypeMapContext, { statement, file, parts, panic }: SetAside): void {
  const name = (statement as unknown as { readonly name?: { readonly text?: unknown } }).name?.text
  const label = typeof name === "string" ? name : "this declaration"
  const literal = panic instanceof InfiniteLiteralTypeError ? firstNonFiniteLiteral(statement) : undefined
  const diagnostic =
    // A declaration that spells the literal is refused at it (T-CHK-35); one that depends on it names the carrier (T-CHK-39).
    literal !== undefined
      ? refuse("TSL-E218", literal, file, nonFiniteLiteralMessage(literal, label), ctx.repoRoot)
      : panic instanceof InfiniteLiteralTypeError
      ? refuse("TSL-E218", statement, file, dependentNonFiniteMessage(ctx.adapter, statement, label, panic.message), ctx.repoRoot)
      : refuse("TSL-E241", statement, file, `the collection of the type declaration ${label} failed: ${panic.message}`, ctx.repoRoot)
  caches(ctx).diagnostics.push(diagnostic)
  if (typeof name === "string" && !(panic instanceof InfiniteLiteralTypeError)) {
    cacheRefusal(ctx, statement, diagnostic)
    caches(ctx).unreadable.add(name)
    // T-CHK-47 (C09.50): a set-aside enum is refused by no pass, so a type that names its members (`Mixed.A`, `Mixed.A |
    // Mixed.B`, `Mixed.A | "z"`) would map as the bare string literals. Its declarations are recorded as pass 3 records a
    // refused enum's, with no checker read (this runs after the pass succeeded): the parts the collection read before the
    // panic, or, when the panic is of that very read, every enum another file can merge with it.
    if (statement.kind === SyntaxKind.EnumDeclaration) {
      for (const part of parts ?? mergeableEnums(ctx, name)) caches(ctx).refusedEnums.add(part)
    }
  }
}

/** The parts of an enum: the enum declarations of its symbol, whichever file each is in (T-P6-200). */
function enumPartsOf(ctx: TypeMapContext, symbol: SymbolRef): readonly EnumDeclaration[] {
  return certain(() => ctx.adapter.declarationsOf(symbol)).filter((part) => part.kind === SyntaxKind.EnumDeclaration) as unknown as readonly EnumDeclaration[]
}

/** The enums of one name in the program that can be a part of an enum of the module, read from the syntax alone: the statements
 * of a file, and those of its `declare module` and `declare global` blocks (a namespace's enum is another enum). The one place
 * an enum is refused by its name (T-P6-205): the checker could not say which enums are its parts, and a part left out is
 * admitted at its members. */
function mergeableEnums(ctx: TypeMapContext, name: string): readonly Node[] {
  const augmented = (statement: Node): readonly Node[] => {
    if (statement.kind !== SyntaxKind.ModuleDeclaration) return []
    const block = statement as unknown as { readonly name: Node; readonly body?: { readonly statements?: readonly Node[] } }
    return block.name.kind === SyntaxKind.StringLiteral || declarationNames(statement).includes("global") ? block.body?.statements ?? [] : []
  }
  return ctx.sourceFiles
    .flatMap((file) => (file.statements ?? []).flatMap((statement) => [statement, ...augmented(statement)]))
    .filter((statement) => statement.kind === SyntaxKind.EnumDeclaration && declarationNames(statement).includes(name))
}

function collectTypeDeclsOnce(
  ctx: TypeMapContext,
  files: readonly SourceFile[] | undefined,
  aside: ReadonlyMap<string, SetAside>,
  progress: CollectProgress,
): ReadonlyMap<string, TsirTypeDecl> {
  type Gathered = {
    kind: SyntaxKind
    declaration: InterfaceDeclaration | EnumDeclaration | ClassDeclaration | TypeAliasDeclaration
    file: SourceFile
    name: string
    id: TypeId
    type: CheckerType
    /** The parts of an enum, whichever file each is in (T-P6-200). */
    parts: readonly EnumDeclaration[] | undefined
  }
  const gathered: Gathered[] = []
  for (const file of files ?? [ctx.sourceFile]) {
    for (const statement of file.statements ?? []) {
      // The RPC AST types statements as a branded base, so per-kind shapes
      // are recovered with the generated declaration interfaces.
      const kind = statement.kind
      const declaration =
        kind === SyntaxKind.InterfaceDeclaration ? (statement as InterfaceDeclaration) :
        kind === SyntaxKind.EnumDeclaration ? (statement as EnumDeclaration) :
        kind === SyntaxKind.ClassDeclaration ? (statement as ClassDeclaration) :
        kind === SyntaxKind.TypeAliasDeclaration ? (statement as TypeAliasDeclaration) :
        undefined
      if (declaration === undefined) continue
      // A declaration that spells `1e999` is asked like any other (T-CHK-39, C09.40): the checker answers for a literal in a key
      // position it reads (`Omit<I, 1e999>`, `{ [k in 1e999]: X }`), and a query it cannot answer is an `InfiniteLiteralTypeError`
      // out of `certain`, which sets the declaration aside below and refuses it `TSL-E218` at the literal.
      if (aside.has(declarationKey(statement, file))) continue
      progress.current = { statement, file }
      const nameNode = declaration.name
      if (nameNode === undefined) continue
      const nameSymbol = certain(() => ctx.adapter.symbolAt(nameNode))
      if (nameSymbol === undefined) continue
      // Read before any other query about the enum, so a panic of one refuses the parts of other files too.
      const parts = kind === SyntaxKind.EnumDeclaration ? enumPartsOf(ctx, nameSymbol) : undefined
      progress.current = { statement, file, parts }
      // The identifier, as the lowering names the declaration: the symbol of a default export is named `default` (T-P6-148).
      const name = declaredName(ctx.adapter.symbolName(nameSymbol), statement)
      const type = certain(() => ctx.adapter.typeAt(nameNode))
      if (type === undefined) continue
      // A declaration of a file outside the repository root has no id (an id's
      // module is a relative path): it is refused, never given an absolute one (C09.18).
      const declared = declIdOrRefusal(ctx, file, name, declaration)
      if (isDiagnostic(declared)) {
        caches(ctx).diagnostics.push(declared)
        continue
      }
      gathered.push({
        kind,
        declaration,
        file,
        name,
        id: declared,
        type,
        parts,
      })
    }
  }

  progress.current = undefined

  // Pass 1 — names: every interface and enum enters the symbol cache before
  // any mapping, so references from other declarations and alias targets
  // resolve to refs regardless of processing order. An interface with an
  // index signature is no record: it maps in pass 5, as the type literal of
  // the same members (T-P6-327), or caches its refusal (classes: pass 4).
  const dictionaries: Gathered[] = []
  const namedAliases = caches(ctx).namedAliases
  for (const entry of gathered) {
    progress.current = { statement: entry.declaration, file: entry.file }
    if (entry.kind === SyntaxKind.TypeAliasDeclaration && !isGenericDeclaration(entry.declaration)) {
      namedAliases.add(entry.name)
    }
    if (entry.kind === SyntaxKind.InterfaceDeclaration) {
      if (isGenericDeclaration(entry.declaration)) {
        // A generic interface is not one record: every instantiation maps
        // at its use site, to its own named declaration (T-P0-31, T-P6-13).
        // Registering the name would make `Role<"admin">` resolve to the
        // default-constraint shape.
        continue
      }
      // An interface with a call or construct signature (its own or inherited through `extends`) is refused by kind (T-CHK-29):
      // its record would hold the properties only and drop the signature. The refusal is cached under the name, so every
      // reference site (a parameter, a field, a return type, an alias, an intersection member) re-refuses with it.
      const callable = callableObjectRefusal(ctx, callableShape(ctx, entry.type, true), entry.declaration, `interface ${entry.name}`)
      if (callable !== undefined) {
        cacheRefusal(ctx, entry.declaration, callable)
        caches(ctx).diagnostics.push(callable)
        continue
      }
      const indexInfos = certain(() => ctx.adapter.indexInfos(entry.type))
      if (indexInfos.length === 0) {
        cacheId(ctx, entry.declaration, entry.id)
        continue
      }
      const unlike = notADictionary(ctx, indexInfos, certain(() => ctx.adapter.properties(entry.type)).length)
      if (unlike === undefined) {
        dictionaries.push(entry)
        continue
      }
      const refusal = typeDiagnostic(ctx, "TSL-E104", entry.declaration, unlike)
      cacheRefusal(ctx, entry.declaration, refusal)
      // T-P0-28: the refusal is a located diagnostic of the module, not
      // only a cache entry.
      caches(ctx).diagnostics.push(refusal)
    }
    if (entry.kind === SyntaxKind.EnumDeclaration) {
      caches(ctx).ids.set(entry.name, entry.id)
    }
    // A tagged data class (`Data.TaggedError`/`TaggedClass`/`Class`,
    // `Schema.TaggedError`; EL-COMP-011 §6) is the record of its declared data
    // fields, registered like an interface (T-P5-02).
    if (entry.kind === SyntaxKind.ClassDeclaration) {
      const data = dataClassOf(ctx.adapter, entry.declaration)
      if (data !== undefined && !data.hasMembers) cacheId(ctx, entry.declaration, entry.id)
    }
  }


  // Pass 3 — enums: member names and initializers come from the declaration
  // syntax (the enum type handle's property relation is unreliable here).
  // The declaration holds the VALUES, as the enum of a literal union does
  // (T-P6-194): a value of the type is one of them, never a member's name.
  // Every part of a merged enum is read for each of them, the parts another
  // file declares included (T-P6-200): the values are those of all the parts,
  // and a part that is refused refuses the others as if it were in them.
  // Non-string enums register their parts as refused, so a type of the enum
  // or of a member of it re-refuses at the field site.
  for (const { parts, ...entry } of gathered) {
    if (parts === undefined) continue
    progress.current = { statement: entry.declaration, file: entry.file, parts }
    // A part a contained panic set aside sets this one aside with the same panic, so no part is declared alone.
    for (const { statement, panic } of aside.values()) {
      if (parts.some((part) => part === statement)) throw panic
    }
    const values = new Set<string>()
    let stringOnly = true
    for (const part of parts) {
      for (const member of part.members) {
        const initializer = (member as { initializer?: Node }).initializer
        if (initializer === undefined) {
          stringOnly = false
          break
        }
        const initType = certain(() => ctx.adapter.typeAt(initializer))
        const value = initType === undefined ? undefined : literalValue(ctx, initType)
        if (typeof value === "string") values.add(value)
        else stringOnly = false
      }
    }
    if (stringOnly) {
      declareType(ctx, { k: "enum", id: entry.id, name: entry.name, members: [...values] }, entry.declaration, true)
    } else {
      // T-CHK-26: the refused enum leaves `ids` (pass 2 registered every enum name), so no reference
      // site resolves it to a `ref` whose declaration is absent; the name refuses by kind instead.
      if (caches(ctx).ids.get(entry.name) === entry.id) caches(ctx).ids.delete(entry.name)
      for (const part of parts) caches(ctx).refusedEnums.add(part)
      caches(ctx).diagnostics.push(
        typeDiagnostic(ctx, "TSL-E114", entry.declaration, `enum ${entry.name}`),
      )
    }
  }

  // Pass 4 — classes, before any alias target or record field is mapped. The Effect adapter's are set aside: tagged data
  // classes (records, pass 1 and pass 5) and service classes (ports, not value types; EL-COMP-011 §5/§6, T-P5-02). A user
  // class (T-P6-05) is the record the class lowering admits it as (`recordClassShape`, the one predicate both read): the
  // record of its readonly fields, under the lowering's id `t:<file>#<Class>` (pass 5 declares it); its methods are the
  // lowering's functions `Class.method` over `self` of that record. A class outside the shape is refused TSL-E107 naming
  // the lowering's own code, and the refusal is cached under the name, so every reference site (a parameter, a field, a
  // return type, an alias) re-refuses with it instead of mapping the instance type structurally (its methods as function
  // fields). An ambient class has no lowering verdict (its outcome is `typeOnly`) and a class merged with an interface has
  // members its own body does not declare: each keeps the declaration-level refusal alone, as before T-P6-05.
  // The service table is the whole project's (not one declaration's), so no declaration is "current" while it is built: a
  // panic reading a port is kept against that port (`byDeclaration` throws for it), and the class asking about it below is
  // the one set aside.
  progress.current = undefined
  const services = serviceTable(ctx.adapter, ctx.sourceFiles)
  const recordClasses = new Map<Node, RecordClassShape>()
  // Each cached class refusal and its class: an alias whose target maps to one is refused at the alias (pass 5).
  const classRefusals = new Map<Diagnostic, { readonly id: TypeId; readonly name: string }>()
  // Declaration merging joins the declarations of one symbol in one module scope: an interface of the class's name in its
  // file, or two default exports, whatever each is called (`export default class A` and `export default interface B`).
  const mergeKeys = (file: SourceFile, statement: Node): readonly string[] => declarationNames(statement).map((name) => `${file.fileName}#${name}`)
  const interfaceNames = new Set(gathered.filter((entry) => entry.kind === SyntaxKind.InterfaceDeclaration).flatMap((entry) => mergeKeys(entry.file, entry.declaration)))
  // An interface a contained panic set aside is not gathered, and still merges with its class (T-P6-102).
  const asideInterfaces = new Set((files ?? [ctx.sourceFile]).flatMap((file) => file.statements
    .filter((statement) => statement.kind === SyntaxKind.InterfaceDeclaration && aside.has(declarationKey(statement, file)))
    .flatMap((statement) => mergeKeys(file, statement))))
  for (const entry of gathered) {
    progress.current = { statement: entry.declaration, file: entry.file }
    if (entry.kind !== SyntaxKind.ClassDeclaration) continue
    if (dataClassOf(ctx.adapter, entry.declaration) !== undefined || services.byDeclaration.has(entry.declaration)) continue
    const keys = mergeKeys(entry.file, entry.declaration)
    if (keys.some((key) => asideInterfaces.has(key))) {
      // Its record would be admitted without the interface's fields: the class is refused with the interface.
      caches(ctx).diagnostics.push(refuse("TSL-E241", entry.declaration, entry.file, `the collection of the interface merged with class ${entry.name} failed`, ctx.repoRoot))
      continue
    }
    if (isAmbientClass(entry.declaration) || keys.some((key) => interfaceNames.has(key))) {
      caches(ctx).diagnostics.push(typeDiagnostic(ctx, "TSL-E107", entry.declaration, `class ${entry.name} (an ambient or merged class is outside v0 records)`))
      continue
    }
    const shape = recordClassShape(entry.file, entry.declaration, ctx)
    // An error class (T-P6-06) has no record: its instance is the modelled error value `new` builds (T-P6-17), which no type
    // position names, exactly as the lib's `Error` type is not mapped to it. Its type is refused at every use.
    if (isErrorClassShape(shape)) {
      const refusal = typeDiagnostic(ctx, "TSL-E107", entry.declaration, `class ${entry.name} extends ${shape.error}: its instance is the modelled error value, which only \`new\` builds (a type position does not name it)`)
      cacheRefusal(ctx, entry.declaration, refusal)
      caches(ctx).diagnostics.push(refusal)
      classRefusals.set(refusal, { id: entry.id, name: entry.name })
      continue
    }
    // A class that spells a literal past the double range is refused by the lowering TSL-E218 unless an older cause decides it
    // (T-CHK-39, `olderCauseOrNonFinite`): outside the shape, that cause; inside it, the literal (a field type refused for
    // another cause refuses this record in pass 5 with it).
    if (isRecordClassRefusal(shape) || firstNonFiniteLiteral(entry.declaration) !== undefined) {
      const cause = isRecordClassRefusal(shape) ? `${shape.code} ${shape.detail}` : "TSL-E218 spells a numeric literal that is not a finite double"
      const refusal = typeDiagnostic(ctx, "TSL-E107", entry.declaration, `class ${entry.name}: ${cause}`)
      cacheRefusal(ctx, entry.declaration, refusal)
      caches(ctx).diagnostics.push(refusal)
      classRefusals.set(refusal, { id: entry.id, name: entry.name })
      continue
    }
    cacheId(ctx, entry.declaration, entry.id)
    caches(ctx).recordClasses.set(entry.id, { name: entry.name, fields: new Set(shape.fields.map((field) => field.key)), getters: new Set(shape.getters.map((getter) => getter.key)) })
    recordClasses.set(entry.declaration, shape)
  }

  // Pass 5 — aliases: the target is mapped once here and cached under the
  // alias name (collection-position refusals surface as diagnostics and
  // cache entries). Aliases are transparent: they never become decls.
  // The union an alias declares, and the records of its variants, are chosen
  // before any of them maps (`chooseVariants`, T-P6-208), so an alias refers
  // to a union declared after it as to an interface.
  const refused = new Map<TypeId, Diagnostic>()
  // A generic alias has no one target (T-P6-13): its body maps at each use, with the use's type arguments
  // (`namedInstanceRecord`), so mapping it here would only refuse its unbound parameters (TSL-E111) at its declaration.
  const aliasEntries = gathered.filter((entry) => entry.kind === SyntaxKind.TypeAliasDeclaration && !isGenericDeclaration(entry.declaration))
  for (const entry of aliasEntries) {
    progress.current = { statement: entry.declaration, file: entry.file }
    chooseVariants(ctx, entry.name, entry.id, entry.declaration)
  }
  for (const entry of aliasEntries) {
    progress.current = { statement: entry.declaration, file: entry.file }
    // The gathered union is narrowed by the kind guard of the caller.
    const targetNode = (entry.declaration as TypeAliasDeclaration).type
    const mapped = targetNode === undefined ? undefined : mapAliasTargetNode(ctx, targetNode, entry.declaration, 1, entry.name)
    const refusedClass = mapped !== undefined && isDiagnostic(mapped) ? classRefusals.get(mapped) : undefined
    if (refusedClass !== undefined) {
      // The target re-refuses with a refused class's own diagnostic, located at the class: the alias is refused at its own
      // statement, as an alias of a refused record is (the transitive refusal below), so its outcome is not `typeOnly`.
      // Worded so the census groups every such alias as one construct (`type <name> depends on the refused class <name>`).
      const derived = typeDiagnostic(ctx, "TSL-E107", entry.declaration, `type ${entry.name} depends on the refused class ${refusedClass.name} (${refusedClass.id})`)
      caches(ctx).diagnostics.push(derived)
      caches(ctx).aliases.set(entry.name, derived)
    } else if (mapped !== undefined) {
      if (isDiagnostic(mapped)) caches(ctx).diagnostics.push(mapped)
      else caches(ctx).aliases.set(entry.name, mapped)
    }
    // A union alias is a declaration under its own id: its statement is its site (T-P0-27).
    if (caches(ctx).decls.has(entry.id)) noteDeclSite(ctx, entry.id, entry.declaration, true)
    // A union that does not map leaves its name, so whatever maps from here on is refused as it is; what referred to it before
    // is refused as a dependent below (T-P6-208).
    if (mapped !== undefined && isDiagnostic(mapped)) {
      refused.set(entry.id, mapped)
      caches(ctx).ids.delete(entry.name)
      caches(ctx).refusedUnions.set(entry.name, mapped)
    }
  }

  // `interface D { [k: string]: V }` is the type that `type D = { [k: string]: V }` is (T-P6-327).
  for (const entry of dictionaries) {
    progress.current = { statement: entry.declaration, file: entry.file }
    const mapped = mapType(ctx, entry.type, entry.declaration, 1)
    if (isDiagnostic(mapped)) {
      cacheRefusal(ctx, entry.declaration, mapped)
      caches(ctx).diagnostics.push(mapped)
    } else {
      for (const name of declarationNames(entry.declaration)) caches(ctx).aliases.set(name, mapped)
    }
  }

  // Pass 5 — interfaces: fields map against the (already registered) decl
  // ids, so self-references resolve to refs. A record whose field cannot be
  // mapped is REFUSED as a whole (T-P0-28): emitting it without the field
  // would make every proof about the record a proof about another type.
  const interfaces: Gathered[] = []
  for (const entry of gathered) {
    progress.current = { statement: entry.declaration, file: entry.file }
    const data = entry.kind === SyntaxKind.ClassDeclaration ? dataClassOf(ctx.adapter, entry.declaration) : undefined
    const recordClass = recordClasses.get(entry.declaration)
    if (entry.kind !== SyntaxKind.InterfaceDeclaration && recordClass === undefined && (data === undefined || data.hasMembers)) continue
    if (isGenericDeclaration(entry.declaration)) continue
    if (caches(ctx).aliases.has(entry.name)) continue
    interfaces.push(entry)
    const fields: TsirField[] = []
    let failure: Diagnostic | undefined
    const label = data === undefined && recordClass === undefined ? "interface" : "class"
    // The declared data fields, when only they are the record: a data class's instance type also carries the Error/Pipeable
    // members of its base (§6), and a record class's carries its methods, which are functions over `self` (T-P6-05).
    const ownFields = data?.fields ?? (recordClass === undefined ? undefined : new Set(recordClass.fields.map((field) => field.key)))
    for (const prop of orderedProperties(ctx.adapter, entry.type, data)) {
      if (ownFields !== undefined && !ownFields.has(ctx.adapter.symbolName(prop))) continue
      if (isRealmMember(ctx.adapter, prop)) {
        failure = refuse("TSL-E310", entry.declaration, ctx.sourceFile, accessorRefusal(entry.name, ctx.adapter.symbolName(prop)), ctx.repoRoot)
        break
      }
      const symbolKey = symbolKeyOf(ctx.adapter, prop)
      if (symbolKey !== undefined) {
        failure = symbolKeyRefusal(ctx, entry.declaration, `${label} ${entry.name} is refused: `, symbolKey)
        break
      }
      const fieldName = exactPropertyName(ctx.adapter, ctx, prop)
      if (fieldName === undefined) {
        failure = inexactNameRefusal(ctx, entry.declaration, `${label} ${entry.name} is refused: `)
        break
      }
      const propType = certain(() => ctx.adapter.typeOfSymbol(prop))
      const mapped =
        propType === undefined
          ? typeDiagnostic(ctx, "TSL-E116", entry.declaration, `no type found for property ${fieldName}`)
          : mapPropertyField(ctx, propertyShape(ctx.adapter, prop), propType, entry.declaration, 1, data === undefined && recordClass === undefined && passthroughField(ctx, prop))
      if (isDiagnostic(mapped)) {
        // Located at THIS record: a field type refused at collection (a callable interface, T-CHK-29) comes back from the
        // cache located at its own declaration, which would attribute the record's refusal to the other declaration.
        failure = { ...mapped, span: spanOf(entry.declaration, ctx.sourceFile, ctx.repoRoot), message: `${label} ${entry.name} is refused, field ${fieldName}: ${mapped.message}` }
        break
      }
      fields.push(recordField(ctx, fieldName, mapped, prop, propType!))
    }
    if (failure === undefined && ownFields !== undefined && fields.length !== ownFields.size) {
      failure = typeDiagnostic(ctx, "TSL-E116", entry.declaration, `class ${entry.name}: a declared data field has no property on the instance type`)
    }
    if (failure !== undefined) {
      refused.set(entry.id, failure)
      caches(ctx).diagnostics.push(failure)
      continue
    }
    // A record class's fields in its shape's order: a subclass's base fields first, then its own (T-P6-06), whatever order
    // the checker lists the instance type's properties in.
    if (recordClass !== undefined) {
      const order = recordClass.fields.map((field) => field.key)
      fields.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))
    }
    declareType(ctx, { k: "record", id: entry.id, name: entry.name, fields, exact: true, ...(recordClass !== undefined && constructsNothing(recordClass) ? { noConstruction: true as const } : {}) }, entry.declaration, true)
    if (data !== undefined) registerDataClassRecord(ctx, entry.id, data)
  }

  progress.current = undefined

  // Strict positivity of recursive groups (T-P0-29): a reference that closes
  // a cycle through a Map/Set value or a function type refuses the
  // declaration that holds it, with TSL-E109 at its source statement (a
  // synthesized member of a union group reports at the union's alias).
  const anchorOf = new Map<string, Gathered>()
  for (const entry of gathered) anchorOf.set(entry.id, entry)
  const groups = declarationGroups(caches(ctx).decls)
  for (const [rawId, reason] of nonPositiveDeclarations(caches(ctx).decls)) {
    const id = rawId as TypeId
    if (refused.has(id)) continue
    const decl = caches(ctx).decls.get(id)!
    const group = groups.get(id) ?? [id]
    const anchor = anchorOf.get(id) ?? group.map((member) => anchorOf.get(member)).find((entry) => entry !== undefined)
    if (anchor === undefined) continue
    const diagnostic = typeDiagnostic(ctx, "TSL-E109", anchor.declaration, `${decl.name} ${reason}`)
    refused.set(id, diagnostic)
    caches(ctx).diagnostics.push(diagnostic)
  }

  // A field the object may inherit from `Object.prototype` (T-P6-144), in the records whose mapping does not ask: an interface
  // or a class (alone or merged) at its statement, and the type literal of an alias where it is spelled (the alias that names
  // it is refused as its dependent below). The variants of a named union and an intersection never reach this pass with such a
  // field: `mapDiscriminatedUnion` and `mapIntersection` refuse it while they map (T-P6-147).
  for (const decl of [...caches(ctx).decls.values()]) {
    if (decl.k !== "record" || refused.has(decl.id)) continue
    const label = `${decl.name} is refused: `
    const refusal = decl.fields.map((field) => inheritedFieldRefusal(ctx, field, ctx.sourceFile, label)).find((r) => r !== undefined)
    if (refusal === undefined) continue
    const diagnostic: Diagnostic = { ...refusal, span: declarationSpan(ctx, decl.id) ?? refusal.span }
    refused.set(decl.id, diagnostic)
    caches(ctx).diagnostics.push(diagnostic)
  }

  // Transitive refusal (T-P0-28): anything that mentions a refused type is
  // refused with the root cause's code, to a fixpoint — a declaration, an
  // interface or an alias, never silently emitted around a hole.
  const nameOf = new Map<TypeId, Gathered>(interfaces.map((entry) => [entry.id, entry]))
  // The type of the source that a synthesized declaration was refused for: nobody knows the synthesized one by its name.
  const causes = new Map<TypeId, TypeId>()
  const refuseDependent = (id: TypeId, at: Node, label: string, on: TypeId): void => {
    const dependency = causes.get(on) ?? on
    const root = refused.get(dependency)!
    const code = (root.code in TYPE_CODES ? root.code : "TSL-E116") as TypeDiagnosticCode
    const derived: Diagnostic = {
      ...typeDiagnostic(ctx, code, at, `${label} is refused because it depends on ${dependency}, which is refused (${root.code})`),
      code: root.code,
    }
    refused.set(id, derived)
    caches(ctx).diagnostics.push(derived)
  }
  // A union that an alias declares is a declaration of the source too. When what it depends on was refused at the alias itself (a
  // variant of it, a synthesized member of its group), that is its message.
  const unionOf = new Map<TypeId, Gathered>(aliasEntries.map((entry) => [entry.id, entry]))
  const reportedAt = ({ declaration }: Gathered): boolean => {
    const { start, end } = spanOf(declaration, ctx.sourceFile, ctx.repoRoot)
    return caches(ctx).diagnostics.some(({ span }) => span.start === start && span.end === end)
  }
  const dependents = [
    ...[...caches(ctx).decls.values()].map((decl) => ({ id: decl.id, decl, entry: undefined })),
    ...[...gathered.filter((entry) => entry.kind === SyntaxKind.TypeAliasDeclaration), ...dictionaries].map((entry) => ({ id: entry.id, decl: undefined, entry })),
  ]
  const named = new Map<TypeId, (typeof dependents)[number][]>()
  for (const one of dependents) named.set(one.id, [...(named.get(one.id) ?? []), one])
  settle(dependents, ({ id, decl, entry }, reads) => {
    const isRefused = (ref: TypeId): boolean => {
      named.get(ref)?.forEach(reads)
      return refused.has(ref)
    }
    if (decl !== undefined) {
      if (refused.has(id)) return false
      const dependency = declRefs(decl).find(isRefused)
      if (dependency === undefined) return false
      const source = nameOf.get(id)
      const union = unionOf.get(id)
      if (union !== undefined && !reportedAt(union)) {
        refuseDependent(id, union.declaration, `type alias ${union.name}`, dependency)
      } else if (source === undefined) {
        // A synthesized declaration (union, inline record): no source
        // statement of its own, so it carries the root cause without a
        // second diagnostic.
        refused.set(id, refused.get(dependency)!)
        causes.set(id, causes.get(dependency) ?? dependency)
      } else {
        refuseDependent(id, source.declaration, `interface ${source.name}`, dependency)
      }
      return true
    }
    const target = caches(ctx).aliases.get(entry.name)
    if (target === undefined || isDiagnostic(target)) return false
    if (isRefused(id)) {
      // The alias IS a refused union declaration (same id): it carries that
      // refusal, no second diagnostic.
      caches(ctx).aliases.set(entry.name, refused.get(id)!)
      return false
    }
    const dependency = typeRefs(target).find(isRefused)
    if (dependency === undefined) return false
    refuseDependent(id, entry.declaration, `${entry.kind === SyntaxKind.InterfaceDeclaration ? "interface" : "type alias"} ${entry.name}`, dependency)
    caches(ctx).aliases.set(entry.name, refused.get(id)!)
    return true
  })
  // Publish the refusals: the declaration leaves the decl table and the
  // name resolves to the refusal at every later reference site.
  for (const [name, id] of [...caches(ctx).ids]) if (refused.has(id)) caches(ctx).ids.delete(name)
  // Nor is an instantiation a reference to it: a later use maps the type again, and is refused by what refused it (T-P6-208).
  for (const [type, id] of [...caches(ctx).instances]) if (refused.has(id)) caches(ctx).instances.delete(type)
  for (const [id, diagnostic] of refused) {
    retractType(ctx, id, diagnostic)
    const entry = nameOf.get(id)
    if (entry !== undefined) {
      caches(ctx).ids.delete(entry.name)
      cacheRefusal(ctx, entry.declaration, diagnostic)
    }
  }
  return caches(ctx).decls
}
