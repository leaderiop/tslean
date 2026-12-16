import { createHash } from "node:crypto"
import { refuse } from "./diagnostics.ts"
import { spanOf } from "./span.ts"
import type { Diagnostic, SourceSpan } from "@ts-lean/tsir"
import { holdsUnknown } from "./unknown-holders.ts"
import { TYPEOF_TAGS, UNKNOWN_TYPE, declEdges, declarationGroups, idName, typeofTagOfMember, unaliased, variantName } from "@ts-lean/tsir"
import type { TypeofTag } from "@ts-lean/tsir"
import type { TsirTag, TsirType, TsirTypeDecl, TsirField, TsirVariant, TypeId } from "@ts-lean/tsir"
import type {
  CheckerAdapter,
  IntersectionTypeNode,
  ClassDeclaration,
  EnumDeclaration,
  InterfaceDeclaration,
  Node,
  PropertySignatureDeclaration,
  SignatureRef,
  SourceFile,
  SymbolRef,
  TupleTypeNode,
  TypeAliasDeclaration,
  TypeLiteralNode,
  TypeRef,
  UnionTypeNode,
  VariableStatement,
} from "./tsapi.ts"
import type { TupleElementKind, TypeFacts, TypeNode } from "./tsapi.ts"
import { CheckerPanicError, InfiniteLiteralTypeError, SyntaxKind, certain } from "./tsapi.ts"
import { findEmbeddedDiagnostic } from "./lower/context.ts"
import { dependentNonFiniteMessage, firstNonFiniteLiteral, nonFiniteLiteralMessage } from "./literal-range.ts"
import { cookQuotedLiteral, exactLiteralText, staticPropertyKey } from "./lower/literal-text.ts"
import { dataClassOf, dataClassOfType, mapEffectType, registerDataClassRecord, serviceTable } from "./adapters/effect.ts"
import { isEsDeclaration, isEsGlobalAt, isEsLibraryPath } from "./origin.ts"
import { NATIVE_ERROR_CONSTRUCTORS, REGEXP_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import { accessorRefusal } from "./ownership/realm.ts"
import { encodeTypeInstance } from "./mono.ts"

/** A checker type: the adapter's `TypeRef` (kept under its old name for the
 * unmigrated `lower/expr.ts`, `call-flows.ts`, `effect.ts` and `mono.ts`). */
export type CheckerType = TypeRef

/** Everything the mapper needs per run: the checker adapter, the file whose
 * types are being mapped (diagnostic spans), the repository root (spans), and
 * the project's source files (named declarations of imported files are
 * collected too). The mapper's caches (declarations, ids, aliases, ...) are
 * NOT part of this interface: they live in a private `TypeMapCaches` that only
 * `createTypeMapContext` attaches, are read through `declarations(ctx)` and
 * `declarationDiagnostics(ctx)`, and are rolled back only through the mapper's
 * own checkpoint (T-CHK-02, D-09). */
export interface TypeMapContext {
  readonly adapter: CheckerAdapter
  readonly sourceFile: SourceFile
  readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string
  /** The instantiated declaration's type parameters, by the checker's symbol
   * id → concrete mapped type, set while lowering one monomorphized instance
   * (T-P0-19). Keyed by symbol, never by name (T-P0-54): a generic lambda in
   * the body declares its OWN `T`, which the outer instance's `T` binding
   * must not replace. Mutable: lowerFunctionLike swaps it for the duration of
   * an instance body and restores it afterwards. */
  typeBindings?: ReadonlyMap<number, TsirType> | undefined
  /** The checker's own instantiation of a conditional type of the monomorphized instance being lowered (T-P6-15): a
   * conditional in the generic declaration's signature stays deferred on its type parameter, and only the checker's
   * resolved signature at the instance's call sites holds what it resolves to. Set beside `typeBindings` for the duration
   * of one instance body; `undefined` outside an instance. */
  instantiateConditional?: ((type: CheckerType) => ConditionalInstantiation) | undefined
  readonly maxDepth?: number
}

/** What the checker resolves a deferred conditional type to at one monomorphized instance (T-P6-15): the type its call
 * sites agree on; `ambiguous` when two call sites of the instance resolve it to different types (the instance key maps
 * their type arguments alike, the checker does not); `undefined` when the instance's signature does not hold it. */
export type ConditionalInstantiation =
  | { readonly k: "resolved"; readonly type: CheckerType }
  | { readonly k: "ambiguous" }
  | undefined

/** One step back in the mapper's undo journal. */
type Undo = () => void

/** A position in the undo journal: the state of every cache when `checkpoint()` took it. */
interface JournalMark {
  readonly position: number
  /** False once a rollback to an earlier mark undid the writes this one stands after (its state is gone). */
  alive: boolean
}

/** The mapper's undo journal (T-CHK-45, C09.48): every write to a journaled cache appends the step that undoes it, a
 * checkpoint is a position, and a rollback replays the steps back to that position. A checkpoint costs O(1) and a
 * rollback the writes made since, where the copy it replaces cost the size of every cache, once per top-level
 * declaration (N x M on a module of N types and M declarations). */
class UndoJournal {
  readonly #steps: Undo[] = []
  /** The marks a rollback may still reach, by ascending position. */
  readonly #marks: JournalMark[] = []

  record(undo: Undo): void {
    // Before the first checkpoint nothing can roll back, so nothing is kept.
    if (this.#marks.length > 0) this.#steps.push(undo)
  }

  mark(): JournalMark {
    const mark: JournalMark = { position: this.#steps.length, alive: true }
    this.#marks.push(mark)
    return mark
  }

  /** Undo every write made since `mark`. Marks taken after it, past its position, are dead from now on: the copy-based
   * checkpoint could restore one of those again, the journal cannot, so that is an error rather than a wrong state. */
  rollback(mark: JournalMark): void {
    if (!mark.alive) throw new Error("TypeMapCheckpoint was undone by a rollback to an earlier checkpoint")
    while (this.#steps.length > mark.position) this.#steps.pop()!()
    while (this.#marks.length > 0 && this.#marks[this.#marks.length - 1]!.position > mark.position) this.#marks.pop()!.alive = false
  }
}

/** Puts `key` back at the place its insertion `rank` gives it: every key inserted after it moves behind it again, so a
 * rolled-back table iterates in exactly the order it had (the declarations' order reaches the program). */
function reorderAfter<K>(keys: Iterable<K>, ranks: ReadonlyMap<K, number>, key: K, rank: number, move: (key: K) => void): void {
  const later: K[] = []
  for (const other of keys) if (other !== key && ranks.get(other)! > rank) later.push(other)
  for (const other of later) move(other)
}

/** A `Map` whose writes are journaled. A rollback restores the entries AND their iteration order. */
class JournaledMap<K, V> extends Map<K, V> {
  readonly #journal: UndoJournal
  readonly #ranks = new Map<K, number>()
  #nextRank = 0
  readonly #changed: ((key: K, before: V | undefined, after: V | undefined) => void) | undefined

  constructor(journal: UndoJournal, changed?: (key: K, before: V | undefined, after: V | undefined) => void) {
    super()
    this.#journal = journal
    this.#changed = changed
  }

  override set(key: K, value: V): this {
    const had = super.has(key)
    const before = super.get(key)
    if (had && Object.is(before, value)) return this
    this.#put(key, value, had ? undefined : this.#nextRank++)
    this.#journal.record(had ? () => this.#put(key, before as V, undefined) : () => this.#remove(key))
    return this
  }

  override delete(key: K): boolean {
    if (!super.has(key)) return false
    const before = super.get(key) as V
    const rank = this.#ranks.get(key)!
    this.#remove(key)
    this.#journal.record(() => {
      this.#put(key, before, rank)
      reorderAfter(super.keys(), this.#ranks, key, rank, (other) => {
        const value = super.get(other) as V
        super.delete(other)
        super.set(other, value)
      })
    })
    return true
  }

  override clear(): void {
    for (const key of [...super.keys()]) this.delete(key)
  }

  /** The insertion rank of `key`: ascending ranks are the iteration order. */
  rankOf(key: K): number | undefined {
    return this.#ranks.get(key)
  }

  /** Write without journaling; `rank` is set for a new key only. */
  #put(key: K, value: V, rank: number | undefined): void {
    const before = super.get(key)
    if (rank !== undefined) this.#ranks.set(key, rank)
    super.set(key, value)
    this.#changed?.(key, before, value)
  }

  #remove(key: K): void {
    const before = super.get(key)
    super.delete(key)
    this.#ranks.delete(key)
    this.#changed?.(key, before, undefined)
  }
}

/** A `Set` whose writes are journaled, like `JournaledMap`. */
class JournaledSet<V> extends Set<V> {
  readonly #journal: UndoJournal
  readonly #ranks = new Map<V, number>()
  #nextRank = 0

  constructor(journal: UndoJournal) {
    super()
    this.#journal = journal
  }

  override add(value: V): this {
    if (super.has(value)) return this
    this.#ranks.set(value, this.#nextRank++)
    super.add(value)
    this.#journal.record(() => {
      super.delete(value)
      this.#ranks.delete(value)
    })
    return this
  }

  override delete(value: V): boolean {
    if (!super.has(value)) return false
    const rank = this.#ranks.get(value)!
    super.delete(value)
    this.#ranks.delete(value)
    this.#journal.record(() => {
      super.add(value)
      this.#ranks.set(value, rank)
      reorderAfter(super.values(), this.#ranks, value, rank, (other) => {
        super.delete(other)
        super.add(other)
      })
    })
    return true
  }

  override clear(): void {
    for (const value of [...super.values()]) this.delete(value)
  }
}

/** A declaration's site (T-P0-27): the span the declaration is reported at, and whether it is the declaration's own
 * top-level statement (a named type), which no other site replaces. */
interface DeclSite {
  readonly span: SourceSpan
  readonly statement: boolean
}

/** The mapper's caches. One class owns them so that a checkpoint and a
 * rollback cover ALL of them, and a new cache is added in one place. Every
 * cache but `diagnostics` (append-only, rolled back by its length) writes
 * through one undo journal (T-CHK-45). */
class TypeMapCaches {
  readonly #journal = new UndoJournal()
  /** Indexes over `decls` and `ids`, kept in step by every write and every undo (T-CHK-45): the lookups a lowering makes per
   * object literal or object type (`plainObject`, `namedRecordOf`, `variantRecordOf`, `namedUnionOf`) ask them instead of
   * walking every declaration, which made a module of N types and M literals cost N x M. Not journaled themselves: they
   * are functions of the journaled tables. */
  /** Union tag fields by variant record: record id → union id → the union's tag field. */
  readonly #variantTags = new Map<string, Map<string, string>>()
  /** The ids of the registered unions. */
  readonly #unions = new Set<string>()
  /** The ids of the registered records by their field signature (`fieldSignature`). */
  readonly #recordsByShape = new Map<string, Set<string>>()
  /** How many names of `ids` map to each decl id (a decl is NAMED when the count is positive). */
  readonly #namedCount = new Map<TypeId, number>()
  /** Declaration cache: decl id → decl. */
  readonly decls: JournaledMap<string, TsirTypeDecl> = new JournaledMap<string, TsirTypeDecl>(this.#journal, (id, before, after) => {
    if (before !== undefined) this.#unindexDecl(id, before)
    if (after !== undefined) this.#indexDecl(id, after)
  })
  /** Declaration symbol name → decl id (recursive types ref their own decl id
   * instead of re-expanding). */
  readonly ids: Map<string, TypeId> = new JournaledMap<string, TypeId>(this.#journal, (_name, before, after) => {
    if (before !== undefined) {
      const count = this.#namedCount.get(before)! - 1
      if (count === 0) this.#namedCount.delete(before)
      else this.#namedCount.set(before, count)
    }
    if (after !== undefined) this.#namedCount.set(after, (this.#namedCount.get(after) ?? 0) + 1)
  })
  /** Alias expansions pre-computed at collect time, keyed by the alias
   * declaration's name: reference-site mapping reads this cache instead of
   * re-walking handle relations (unreliable across acquisition paths). */
  readonly aliases: Map<string, TsirType | Diagnostic> = new JournaledMap<string, TsirType | Diagnostic>(this.#journal)
  /** Names of the module's own non-generic type aliases, registered by
   * `collectTypeDecls` before any body maps (T-P0-29). A union type whose
   * alias symbol is in this set maps under that NAME, so a mutually
   * recursive union/interface group closes by declaration reference
   * whichever member is met first. */
  readonly namedAliases: Set<string> = new JournaledSet<string>(this.#journal)
  /** Enum names refused at collection (non-string members): mapping a
   * value of the enum type re-refuses with TSL-E114 at the field site. Holds the
   * enum name, its bare member names and its qualified `Enum.Member` keys (T-CHK-26). */
  readonly refusedEnums: Set<string> = new JournaledSet<string>(this.#journal)
  /** Names of the declarations the collection set aside after a contained checker panic (T-CHK-13): every reference to one,
   * whichever way its type is reached (an alias to a union, an intersection, an object), resolves to the refusal in `aliases`
   * and is never mapped around the hole. Empty unless a panic was contained, so the hot path reads nothing extra. */
  readonly unreadable: Set<string> = new JournaledSet<string>(this.#journal)
  /** Names a named union in flight chose for its variant records before registering them (T-P2-51): a union, or an enum,
   * mapped while it is in flight (a field of a later variant) must not choose one of them. A refused union's reservations
   * are rolled back with it. */
  readonly reservedNames: Set<string> = new JournaledSet<string>(this.#journal)
  /** The admitted record classes (T-P6-05): the record's id `t:<file>#<Class>` → the class name and the keys of its readonly
   * fields, the only members the record holds (a method is the function `Class.method` over `self`). */
  readonly recordClasses: Map<TypeId, RecordClassMembers> = new JournaledMap<TypeId, RecordClassMembers>(this.#journal)
  /** Checker type ids of the object types being expanded in place right now
   * (recursion guard of `mapObject`). */
  readonly expanding: Set<number> = new JournaledSet<number>(this.#journal)
  /** The instantiations of a generic interface being expanded in place right now (T-P0-31): checker type id → the
   * generic's symbol id and the instantiation's type arguments. Read to refuse polymorphic recursion. */
  readonly expandingInstances: Map<number, GenericInstance> = new JournaledMap<number, GenericInstance>(this.#journal)
  /** The declaration chosen for an instantiation of a generic interface that re-entered itself while it was being
   * expanded (T-P0-31): checker type id → the instantiation's declaration id, registered when the outer expansion ends. */
  readonly recursiveInstances: Map<number, TypeId> = new JournaledMap<number, TypeId>(this.#journal)
  /** The registered declarations of recursive generic instantiations (T-P0-31): checker type id → declaration id, so a
   * later mention of the same instantiation is a `ref`, never a second expansion. */
  readonly instances: Map<number, TypeId> = new JournaledMap<number, TypeId>(this.#journal)
  /** The union aliases the alias pass of `collectTypeDecls` has not mapped yet, in declaration order, each with the step
   * that maps it (T-P2-77). An anonymous object type that no collected union claims asks them (`pendingVariantRecordOf`),
   * so the record of a nested field does not depend on whether the union that has its shape as a variant is declared
   * before or after the alias that uses the field. Keyed by declaration id. Empty outside the alias
   * pass. */
  readonly pendingUnionAliases: Map<TypeId, () => void> =
    new JournaledMap<TypeId, () => void>(this.#journal)
  /** True while `pendingVariantRecordOf` maps a pending union alias on demand: an object type of THAT alias asks no further
   * pending alias, so one object costs at most one mapping per pending alias (nested trials would be exponential in the
   * number of union aliases whose variants hold tagged object fields no union claims). Not journaled: the trial resets it. */
  onDemandTrial = false
  /** The unions whose variant record an object type has claimed (`variantRecordOf`, T-P2-77). After a collection pass,
   * one that the pass refused (positivity, a transitive refusal) makes `collectTypeDecls` run the pass again with it
   * unclaimable. */
  readonly claimedUnions: Set<TypeId> = new JournaledSet<TypeId>(this.#journal)
  /** Unions refused by an earlier collection pass after an object type claimed one of their variants (T-P2-77): no object
   * type claims them, in either declaration order, as the checker path does not once the refusal has removed them. Not
   * journaled: it outlives the rollback of the pass that found them. */
  readonly unclaimableUnions: Set<TypeId> = new Set<TypeId>()
  /** The unions a member type literal is a variant of (T-P2-82): the checker symbol id of a registered union's member →
   * the ids of the unions that registered it. A value of `N` narrowed to a member has the type of `N`'s own member (the
   * same declaration, hence the same symbol), so it is `N`'s variant record even when a union declared earlier has a
   * member of the same shape. The symbol, not the type object, keys it: the checker may hand out a distinct type object
   * per acquisition path. */
  readonly memberUnions: Map<number, readonly TypeId[]> = new JournaledMap<number, readonly TypeId[]>(this.#journal)
  /** Where each registered declaration comes from (T-P0-27, EL-COMP-005 §2): decl id → its site ({@link noteDeclSite}).
   * Kept beside `decls`, never in a declaration: the mapper compares declarations by content (an instantiation mapped
   * twice, a re-mapped union), and a span is a location, not content. */
  readonly sites: Map<string, DeclSite> = new JournaledMap<string, DeclSite>(this.#journal)
  /** Declaration-level refusals collected during `collectTypeDecls`:
   * classes, non-string enums, positivity, unresolvable aliases. */
  readonly diagnostics: Diagnostic[] = []

  #indexDecl(id: string, decl: TsirTypeDecl): void {
    if (decl.k === "union") {
      this.#unions.add(id)
      for (const variant of decl.variants) {
        let unions = this.#variantTags.get(variant.record)
        if (unions === undefined) this.#variantTags.set(variant.record, (unions = new Map()))
        unions.set(id, decl.tagField)
      }
    } else if (decl.k === "record") {
      const signature = fieldSignature(decl.fields)
      let records = this.#recordsByShape.get(signature)
      if (records === undefined) this.#recordsByShape.set(signature, (records = new Set()))
      records.add(id)
    }
  }

  #unindexDecl(id: string, decl: TsirTypeDecl): void {
    if (decl.k === "union") {
      this.#unions.delete(id)
      for (const variant of decl.variants) {
        const unions = this.#variantTags.get(variant.record)
        unions?.delete(id)
        if (unions?.size === 0) this.#variantTags.delete(variant.record)
      }
    } else if (decl.k === "record") {
      const signature = fieldSignature(decl.fields)
      const records = this.#recordsByShape.get(signature)
      records?.delete(id)
      if (records?.size === 0) this.#recordsByShape.delete(signature)
    }
  }

  /** True when some name of `ids` maps to `id`. */
  isNamed(id: TypeId): boolean {
    return this.#namedCount.has(id)
  }

  /** The registered unions, in no particular order. */
  *unions(): Iterable<TsirTypeDecl> {
    for (const id of this.#unions) yield this.decls.get(id)!
  }

  /** The place of a declaration in the order `decls` iterates them. */
  rankOf(id: string): number {
    return this.decls.rankOf(id)!
  }

  /** The registered records whose fields have this signature, in no particular order. */
  *recordsShaped(signature: string): Iterable<TsirTypeDecl> {
    for (const id of this.#recordsByShape.get(signature) ?? []) yield this.decls.get(id)!
  }

  /** The ids of the registered unions that have `record` as a variant. */
  unionsWithVariant(record: string): Iterable<string> {
    return this.#variantTags.get(record)?.keys() ?? []
  }

  /** The tag fields of the registered unions that have `record` as a variant. */
  variantTagFields(record: string): ReadonlySet<string> {
    const unions = this.#variantTags.get(record)
    return unions === undefined ? new Set() : new Set(unions.values())
  }

  checkpoint(): TypeMapCheckpoint {
    const snapshot: CheckpointData = { owner: this, mark: this.#journal.mark(), atDiagnostics: this.diagnostics.length }
    return snapshot as unknown as TypeMapCheckpoint
  }

  /** Restore every cache IN PLACE: a `Map` handed out by `declarations(ctx)`
   * stays the live one. */
  rollback(checkpoint: TypeMapCheckpoint): void {
    const cp = checkpoint as unknown as CheckpointData
    if (cp.owner !== this) throw new Error("TypeMapCheckpoint belongs to another TypeMapContext")
    this.#journal.rollback(cp.mark)
    this.diagnostics.length = cp.atDiagnostics
  }
}

interface CheckpointData {
  readonly owner: TypeMapCaches
  readonly mark: JournalMark
  readonly atDiagnostics: number
}

declare const checkpointBrand: unique symbol
/** An opaque token of the mapper's state, from `checkpointTypeMap`. */
export type TypeMapCheckpoint = { readonly [checkpointBrand]: true }

const cachesOf = new WeakMap<TypeMapContext, TypeMapCaches>()

function caches(ctx: TypeMapContext): TypeMapCaches {
  const found = cachesOf.get(ctx)
  if (found === undefined) throw new Error("TypeMapContext not created by createTypeMapContext")
  return found
}

/** The only constructor of a `TypeMapContext`: it attaches the private caches. */
export function createTypeMapContext(input: {
  readonly adapter: CheckerAdapter
  readonly sourceFile: SourceFile
  readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string
  readonly typeBindings?: ReadonlyMap<number, TsirType>
  readonly maxDepth?: number
}): TypeMapContext {
  const ctx: TypeMapContext = {
    adapter: input.adapter,
    sourceFile: input.sourceFile,
    sourceFiles: input.sourceFiles,
    repoRoot: input.repoRoot,
    ...(input.typeBindings === undefined ? {} : { typeBindings: input.typeBindings }),
    ...(input.maxDepth === undefined ? {} : { maxDepth: input.maxDepth }),
  }
  cachesOf.set(ctx, new TypeMapCaches())
  return ctx
}

/** The declarations the mapper has registered so far: the live table, read-only. */
export function declarations(ctx: TypeMapContext): ReadonlyMap<string, TsirTypeDecl> {
  return caches(ctx).decls
}

/** The span of the registered declaration `id` (T-P0-27, EL-COMP-005 §2): the top-level statement of a named type, and
 * for a synthesized one the earliest site in the module's source at which the mapper mapped a type to it, registering it
 * or re-using it ({@link noteDeclSite}, {@link noteReusedSites}).
 * Undefined for an id the mapper has not registered, or one it met only at nodes of other files. */
export function declarationSpan(ctx: TypeMapContext, id: string): SourceSpan | undefined {
  return caches(ctx).decls.has(id) ? caches(ctx).sites.get(id)?.span : undefined
}

/** The declaration-level refusals `collectTypeDecls` recorded, read-only. */
export function declarationDiagnostics(ctx: TypeMapContext): readonly Diagnostic[] {
  return caches(ctx).diagnostics
}

/** The tag fields of the registered unions that have the record `record` as a variant (a literal of the variant record
 * may carry the tag, which the union's constructor writes): an index the mapper keeps, not a walk of every declaration. */
export function variantTagFields(ctx: TypeMapContext, record: string): ReadonlySet<string> {
  return caches(ctx).variantTagFields(record)
}

/** The members of an admitted record class (T-P6-05): its name and the keys of the readonly fields its record holds. */
export interface RecordClassMembers {
  readonly name: string
  readonly fields: ReadonlySet<string>
  /** T-P6-09: the keys of its `get` accessors (each the function `Class.key` over `self`, not a field). */
  readonly getters: ReadonlySet<string>
}

/** The admitted record class whose record `decl` names, or `undefined` when `decl` names no such record (T-P6-05). A
 * member of the class's TypeScript type outside `fields` (a method) is not a field of the record: a read of it must be
 * refused, and an object value carrying it is not exact at the record (its key set is wider). */
export function recordClassOf(ctx: TypeMapContext, decl: string): RecordClassMembers | undefined {
  // A record class of another module (T-P6-47) is known by the program, not by this module's caches: its getters and
  // methods are as much outside its record here as in its own module.
  return caches(ctx).recordClasses.get(decl as TypeId) ?? importedRecordClasses.get(ctx.adapter)?.get(`${ctx.repoRoot}\u0000${decl}`)
}

/** The one writer outside the mapper (the Effect library adapter's data-class
 * records): registers a declaration, idempotent by id; a rollback undoes it. */
export function registerDeclaration(ctx: TypeMapContext, decl: TsirTypeDecl): void {
  caches(ctx).decls.set(decl.id, decl)
}

/** Records `at` as a site of the declaration `id` (T-P0-27). A named declaration's own top-level statement
 * (`statement`) is its site for good. Any other site (where the mapper maps a type to a synthesized declaration: an
 * inline object type, a literal union, a variant member, a generic instantiation, registered there or re-used,
 * {@link noteReusedSites}) is kept when it is the earliest in source order of
 * those met so far (the smaller start, then the smaller end), so the order the mapper happens to visit types in does
 * not decide which one a declaration reports. A node of another file is no site: a declaration of this module is
 * reported in its own file (EL-COMP-005 §2). Journaled like `decls`: a rollback forgets the sites it undoes. */
function noteDeclSite(ctx: TypeMapContext, id: string, at: Node, statement = false): void {
  const sites = caches(ctx).sites
  const known = sites.get(id)
  if (known?.statement === true) return
  const file = certain(() => ctx.adapter.sourceFileOf(at))
  if (file?.fileName !== ctx.sourceFile.fileName) return
  const start = at.getStart(ctx.sourceFile)
  const end = at.getEnd()
  if (!statement && known !== undefined && (known.span.start < start || (known.span.start === start && known.span.end <= end))) return
  sites.set(id, { span: spanOf(at, ctx.sourceFile, ctx.repoRoot), statement })
}

/** True when `decl` is not synthesized: a type the module's own source declares by name (an interface, enum, class or
 * union alias, pinned at its statement; the collection reads only top-level statements, so every pinned declaration
 * has such a name), or a variant record of such a union (spanned at its member type node). */
function isNamedDeclaration(ctx: TypeMapContext, decl: TsirTypeDecl): boolean {
  const declared = declaredTypeNames(ctx.sourceFile)
  if (declared.has(decl.name)) return true
  if (decl.k !== "record") return false
  for (const union of caches(ctx).unionsWithVariant(decl.id)) {
    const name = caches(ctx).decls.get(union)?.name
    if (name !== undefined && declared.has(name)) return true
  }
  return false
}

/** Notes `at` as a site of every synthesized declaration that `type` reaches (T-P0-27): the ref itself and, through it,
 * every synthesized declaration its content refers to, stopping at a named one, as a fresh mapping of the type at `at`
 * notes them. A path of the mapper that answers a type with an already-registered declaration (the instances cache, an
 * unnamed union met again, an alias expansion) calls it, so the earliest site never depends on which site the mapper
 * met first. Every declaration of the mapper is its own module's (the collection reads that file only); a ref to a
 * built-in (`lib:`) has no declaration here and is skipped. */
function noteReusedSites(ctx: TypeMapContext, type: TsirType, at: Node): void {
  const seen = new Set<string>()
  const visitDecl = (id: string): void => {
    if (seen.has(id)) return
    seen.add(id)
    const decl = caches(ctx).decls.get(id)
    if (decl === undefined || isNamedDeclaration(ctx, decl)) return
    noteDeclSite(ctx, id, at)
    if (decl.k === "union") for (const variant of decl.variants) visitDecl(variant.record)
    else visitValue(decl)
  }
  const visitValue = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) visitValue(item)
      return
    }
    if (typeof value !== "object" || value === null) return
    const node = value as { readonly k?: unknown; readonly decl?: unknown }
    if (node.k === "ref" && typeof node.decl === "string") {
      visitDecl(node.decl)
      return
    }
    for (const item of Object.values(value)) visitValue(item)
  }
  visitValue(type)
}

/** Registers `decl` (a new declaration, or a re-mapping of one with the same id) and notes `at` as its site. */
function declareType(ctx: TypeMapContext, decl: TsirTypeDecl, at: Node, statement = false): void {
  caches(ctx).decls.set(decl.id, decl)
  noteDeclSite(ctx, decl.id, at, statement)
}

/** Removes the declaration `id` and its site (a refusal after registration). */
function retractType(ctx: TypeMapContext, id: string): void {
  caches(ctx).decls.delete(id)
  caches(ctx).sites.delete(id)
}

/** The mapper's whole cache state, as an opaque token. */
export function checkpointTypeMap(ctx: TypeMapContext): TypeMapCheckpoint {
  return caches(ctx).checkpoint()
}

/** Restore the state `checkpointTypeMap` took, in place, in EVERY cache. */
export function rollbackTypeMap(ctx: TypeMapContext, checkpoint: TypeMapCheckpoint): void {
  caches(ctx).rollback(checkpoint)
}

const usableMapping = (mapped: TsirType | Diagnostic): TsirType | undefined =>
  "code" in mapped ? undefined : findEmbeddedDiagnostic(mapped) === undefined ? mapped : undefined

/** Map `type` and leave nothing behind: EVERY mapper cache (decls, ids,
 * aliases, namedAliases, refusedEnums, expanding, declaration diagnostics) is
 * rolled back. Undefined when the mapping is a diagnostic or embeds one. A
 * result that refers to declarations the mapping registered is only
 * resolvable until the rollback; a caller that must relate it to those
 * declarations maps inside `withDetachedMapper`. */
export function mapTypeDetached(ctx: TypeMapContext, type: CheckerType, at: Node): TsirType | undefined {
  return withDetachedMapper(ctx, (mapper) => mapper.map(type, at))
}

/** A scratch session over one mapper: the mappings made through it (and the
 * declarations they register) stay visible through `declarations(ctx)` until
 * `withDetachedMapper` returns, then every cache is rolled back. For a caller
 * that relates several mapped types to each other and to their declarations
 * (`call-flows.ts`). */
export interface DetachedMapper {
  /** `mapTypeDetached` without the per-call rollback: the session's one rollback undoes it. */
  map(type: CheckerType, at: Node): TsirType | undefined
}

export function withDetachedMapper<A>(ctx: TypeMapContext, use: (mapper: DetachedMapper) => A): A {
  const checkpoint = checkpointTypeMap(ctx)
  let open = true
  try {
    return use({
      map(type, at) {
        if (!open) throw new Error("DetachedMapper used after its session ended")
        // The scratch session serves the call-flow relation (what a callee outside the program may do with a value): an
        // `unknown` there is the callee's, never an inspection the program makes, so it stays unmapped as before T-P0-45.
        const mapped = usableMapping(mapType(ctx, type, at, 0))
        return mapped !== undefined && holdsUnknown(mapped, declarations(ctx)) ? undefined : mapped
      },
    })
  } finally {
    open = false
    rollbackTypeMap(ctx, checkpoint)
  }
}

const TYPE_CODES = {
  // The one code of the statement block a TYPE can be refused with: a function type whose rest parameter is a tuple
  // (T-P0-67). Same title and hint as the registry row (`diagnostics.ts`).
  "TSL-E230": {
    title: "This statement form is outside the verified subset",
    hint: "Restructure with the supported statement forms (let/const, if, switch, loops, try).",
  },
  "TSL-E100": {
    title: "A value typed `any` cannot be verified",
    hint: "Replace `any` with the concrete type the value carries.",
  },
  "TSL-E101": {
    title: "A value typed `unknown` is used other than by an inspection",
    hint: "Inspect the value (`typeof`, `Array.isArray`, `=== null`, `Object.hasOwn`/`keys`/`values`) or narrow it to a concrete type before any other use.",
  },
  "TSL-E102": {
    title: "A symbol-typed value is outside the verified subset",
    hint: "Use a string or numeric representation instead of `symbol`.",
  },
  "TSL-E103": {
    title: "The union is not discriminated",
    hint: "Give every member the same string-literal tag property (prefer `_tag`).",
  },
  "TSL-E104": {
    title: "Index signatures are outside `Record<string, V>`",
    hint: "Use an explicit interface, or `Record<string, V>` with a mappable value type.",
  },
  "TSL-E105": {
    title: "This conditional type does not resolve to a supported shape",
    hint: "Replace the conditional with the concrete type each branch produces.",
  },
  "TSL-E106": {
    title: "This mapped type does not resolve to a supported shape",
    hint: "Write the mapped-out object type explicitly.",
  },
  "TSL-E107": {
    title: "Class types are outside the verified subset",
    hint: "Use an interface plus plain functions instead of a class.",
  },
  "TSL-E108": {
    title: "This intersection is not a merge of object types",
    hint: "Merge the fields into one interface, or drop the non-object member.",
  },
  "TSL-E109": {
    title: "A type recursing through Map or Set breaks positivity",
    hint: "Recursion must go through a named interface, array or option.",
  },
  "TSL-E110": {
    title: "String-mapped types are outside the verified subset",
    hint: "Use `string` or a string-literal union instead.",
  },
  "TSL-E111": {
    title: "This type parameter is not instantiated",
    hint: "Supply type arguments so the checker sees a concrete type.",
  },
  "TSL-E112": {
    title: "This generic instantiation is outside the verified subset",
    hint: "Use one of the supported generic types (Array, Map, Set, Record) or register the library model.",
  },
  "TSL-E113": {
    title: "A map key must be a primitive type",
    hint: "Use `string`, `number`, `boolean` or a string-literal union as the key type.",
  },
  "TSL-E114": {
    title: "Enums with non-string members are outside the verified subset",
    hint: "Use a string enum (`enum X { A = \"a\" }`) or a string-literal union.",
  },
  "TSL-E115": {
    title: "Tuples with rest or optional members are outside the verified subset",
    hint: "Use a fully specified fixed-length tuple, or an array.",
  },
  "TSL-E116": {
    title: "This type reference does not resolve to a declared type",
    hint: "Declare the type in a project file included by the tsconfig.",
  },
  "TSL-E117": {
    title: "This union mixes literal and object members",
    hint: "Split the union: object members become a discriminated union, literals stay separate.",
  },
  "TSL-E118": {
    title: "This type nests deeper than the mapper supports",
    hint: "Name intermediate types with interfaces or type aliases.",
  },
  "TSL-E119": { title: "Reserved.", hint: "Do not emit." },
  "TSL-E120": { title: "Reserved.", hint: "Do not emit." },
  "TSL-E123": {
    title: "A type that admits both null and undefined is outside the verified subset",
    hint: "Use `T | undefined` or `T | null`: the model has one absent value per type, and null and undefined are different values (`null === undefined` is false).",
  },
} as const

export type TypeDiagnosticCode = keyof typeof TYPE_CODES

/** The registered title and hint of a type-block code, for a diagnostic another pass builds with it (the `unknown` use
 * check, T-P0-45). */
export function typeCodeText(code: TypeDiagnosticCode): { readonly title: string; readonly hint: string } {
  return TYPE_CODES[code]
}

/** Where the `any` of a TSL-E100 refusal comes from (ADR-EL-006 clause (d), T-P6-04): never a reason to admit it, only
 * what the message names, so the census separates a written `any` from an untyped JavaScript binding.
 * - `explicit`: an `any` type node written in TypeScript at the mapped site (an annotation, a field, a return type);
 * - `jsdoc`: a JSDoc `*` or `any` in a JavaScript file (the checker reparses it into the site's annotation);
 * - `declarationFile`: the value read or called is declared only in declaration files (`JSON.parse`, `new Map()`); the
 *   mapper never maps a site inside a declaration file (it lowers project modules only);
 * - `implicit`: a JavaScript parameter with no annotation (under `checkJs` and `noImplicitAny` this is TS7006, so no
 *   admitted project reaches the mapper with it; `allowJs` without `checkJs` is refused at the project, TSL-E007);
 * - `implicitVariable`: a variable declared with neither a type nor an initializer (`let y`), in TypeScript or
 *   JavaScript: its declared type is the checker's evolving `any`, which `noImplicitAny` admits when every use is typed;
 * - `indirect`: no `any` is written at the site; it is reached through another declaration (an inferred type, a
 *   type reference whose declaration holds it);
 * - `error`: the checker's error type (an unresolved name, a compiler-only intrinsic), which carries the `any` bit. */
export type AnyOrigin = "explicit" | "jsdoc" | "declarationFile" | "implicit" | "implicitVariable" | "indirect" | "error"

/** The detail of the TSL-E100 message per origin: the census construct key (no " (", ": ", "; " or " — " inside). */
export const ANY_ORIGIN_TEXT: Readonly<Record<AnyOrigin, string>> = {
  explicit: "explicit `any`",
  jsdoc: "`any` written in JSDoc",
  declarationFile: "`any` from a declaration file",
  implicit: "implicit `any` of an untyped JavaScript binding",
  implicitVariable: "implicit `any` of a variable declared without a type or an initializer",
  indirect: "`any` reached through another declaration",
  error: "the checker's error type",
}

const DECLARATION_FILE = /\.d\.(?:[^./]+\.)?[cm]?ts$/
const JAVASCRIPT_FILE = /\.[cm]?jsx?$/

/** The binding kinds whose annotation (`type`) is the written type of the value at their name. */
const ANNOTATED_BINDINGS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.Parameter,
  SyntaxKind.VariableDeclaration,
  SyntaxKind.PropertySignature,
  SyntaxKind.PropertyDeclaration,
])

/** The function-likes whose annotation (`type`) is their written return type. */
const FUNCTION_LIKES: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.FunctionExpression,
  SyntaxKind.ArrowFunction,
  SyntaxKind.MethodDeclaration,
  SyntaxKind.MethodSignature,
  SyntaxKind.GetAccessor,
])

/** The value expressions whose `any` may come from the declaration of the name they read or call. */
const VALUE_EXPRESSIONS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.Identifier,
  SyntaxKind.PropertyAccessExpression,
  SyntaxKind.ElementAccessExpression,
  SyntaxKind.CallExpression,
  SyntaxKind.NewExpression,
])

/** An `any` written as a type: the keyword, or JSDoc's `*`, anywhere under `node`. */
function writesAny(node: Node): boolean {
  if (node.kind === SyntaxKind.AnyKeyword || node.kind === SyntaxKind.JSDocAllType) return true
  let found = false
  node.forEachChild((child) => {
    if (!found && writesAny(child)) found = true
    return found ? true : undefined
  })
  return found
}

/** Classify the `any` (or error type) `facts` describes at `at`. Syntax, plus one symbol read for a value expression:
 * the origin names where the `any` is visible from the site; it never changes the refusal. */
export function anyOrigin(ctx: TypeMapContext, facts: TypeFacts, at: Node): AnyOrigin {
  if (!facts.has("any")) return "error"
  const adapter = ctx.adapter
  const fileName = (certain(() => adapter.sourceFileOf(at)) ?? ctx.sourceFile).fileName
  const javaScript = JAVASCRIPT_FILE.test(fileName)
  const written: AnyOrigin = javaScript ? "jsdoc" : "explicit"
  // A binding (the declaration, or its name) or a function-like (its return): the annotation, or none.
  const parent = at.kind === SyntaxKind.Identifier ? certain(() => adapter.parentOf(at)) : undefined
  const binding = ANNOTATED_BINDINGS.has(at.kind) || FUNCTION_LIKES.has(at.kind)
    ? at
    : parent !== undefined && ANNOTATED_BINDINGS.has(parent.kind) && (parent as { readonly name?: Node }).name === at
      ? parent
      : undefined
  if (binding !== undefined) {
    const annotation = (binding as { readonly type?: Node }).type
    if (annotation !== undefined) return writesAny(annotation) ? written : "indirect"
    // An untyped JavaScript parameter; a variable with nothing to infer from (`let y`, the evolving `any`).
    if (javaScript && binding.kind === SyntaxKind.Parameter) return "implicit"
    const initializer = (binding as { readonly initializer?: Node }).initializer
    return binding.kind === SyntaxKind.VariableDeclaration && initializer === undefined ? "implicitVariable" : "indirect"
  }
  // A value expression: a callee or a name declared only in declaration files.
  if (VALUE_EXPRESSIONS.has(at.kind)) {
    const named = at.kind === SyntaxKind.CallExpression || at.kind === SyntaxKind.NewExpression ? (at as { readonly expression?: Node }).expression : at
    const symbol = named === undefined ? undefined : certain(() => adapter.symbolAt(named))
    const paths = symbol === undefined ? [] : adapter.declarationPaths(symbol)
    return paths.length > 0 && paths.every((path) => DECLARATION_FILE.test(path)) ? "declarationFile" : "indirect"
  }
  // A type node, or a type declaration whose member the mapper refused at the declaration (a field typed `any`): the
  // `any` it writes.
  return writesAny(at) ? written : "indirect"
}

function typeDiagnostic(
  ctx: TypeMapContext,
  code: TypeDiagnosticCode,
  at: Node,
  detail: string,
): Diagnostic {
  const registered = TYPE_CODES[code]
  const start = at.getStart(ctx.sourceFile)
  const position = ctx.sourceFile.getLineAndCharacterOfPosition(start)
  const root = ctx.repoRoot.endsWith("/") ? ctx.repoRoot : `${ctx.repoRoot}/`
  const file = ctx.sourceFile.fileName.startsWith(root)
    ? ctx.sourceFile.fileName.slice(root.length)
    : ctx.sourceFile.fileName
  return {
    code,
    category: "error",
    message: detail === "" ? registered.title : `${registered.title}: ${detail}`,
    span: {
      file,
      start,
      end: at.getEnd(),
      line: position.line + 1,
      column: position.character + 1,
    },
    hint: registered.hint,
  }
}

const isDiagnostic = <T>(value: T | Diagnostic): value is Diagnostic =>
  (value as Diagnostic).code !== undefined

/** The absent values (`undefined`, `null`) a mapped type can hold as a VALUE
 * (`void` is `undefined`). */
function absentKinds(type: TsirType): ReadonlySet<"undef" | "null"> {
  switch (type.k) {
    case "undef":
    case "void":
      return new Set<"undef" | "null">(["undef"])
    case "null":
      return new Set<"undef" | "null">(["null"])
    case "option": {
      const kinds = new Set(absentKinds(type.some))
      if (type.none === "both") {
        kinds.add("undef")
        kinds.add("null")
      } else kinds.add(type.none)
      return kinds
    }
    default:
      return new Set()
  }
}

const capitalize = (s: string): string => (s === "" ? s : s.charAt(0).toUpperCase() + s.slice(1))

/** Deterministic synthesized declaration name (SUB-R-154 discipline: the same
 * shape always yields the same name; never a checker type id). */
const synthesizedName = (kind: string, parts: readonly string[]): string =>
  `${kind}${parts.map(capitalize).join("")}`

/** The repository-relative file of a declaration, or `undefined` when the file
 * is not under the repository root: a type id names its module by a relative
 * path (`RelPath` forbids an absolute one), so such a file has no id (C09.18). */
function relativeDeclFile(ctx: TypeMapContext, sourceFile: SourceFile): string | undefined {
  const root = ctx.repoRoot.endsWith("/") ? ctx.repoRoot : `${ctx.repoRoot}/`
  return sourceFile.fileName.startsWith(root) ? sourceFile.fileName.slice(root.length) : undefined
}

/** The id of the declaration `name` of `sourceFile`: a file outside the repository
 * root is refused with a located TSL-E116 at `at`, never given an absolute-path id
 * (the one id constructor: there is no throwing variant). */
function declIdOrRefusal(ctx: TypeMapContext, sourceFile: SourceFile, name: string, at: Node): TypeId | Diagnostic {
  const file = relativeDeclFile(ctx, sourceFile)
  if (file === undefined) {
    return typeDiagnostic(ctx, "TSL-E116", at, `${name} is declared in a file outside the repository root, so it has no declaration id`)
  }
  return `t:${file}#${name}`
}

/** Canonical rendering: object keys sorted, so the text never depends on the
 * insertion order of a property (never a plain `JSON.stringify`). */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`
  }
  return JSON.stringify(value)
}

/** THE identity of an anonymous record (T-CHK-11, C09.9): its fields ordered by
 * name, each `(name, mapped type, optional)` with the mapped type compared
 * structurally (a `ref` by declaration id, so a nested anonymous record by its
 * own identity; `readonly` is part of an array's or tuple's type), plus the
 * exactness flag. Two anonymous types share a declaration iff their keys are equal. */
function recordKey(fields: readonly TsirField[], exact: boolean): string {
  const sorted = [...fields].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return canonicalJson({ exact, fields: sorted.map((f) => [f.name, f.type, f.optional]) })
}

/** A synthesized declaration's name: the field-name spelling, then `-` and a
 * digest of the structural key. `-` is no character of a TypeScript identifier,
 * so no user declaration can spell the name (the Lean name goes through the
 * injective `declName`). The digest is a function of the key alone: never a
 * counter, never the order of traversal. */
const structuralName = (base: string, key: string): string =>
  `${base}-${createHash("sha256").update(key).digest("hex").slice(0, 12)}`

/** The id and name of the anonymous record with these fields, or a refusal when
 * the id would be an existing, different declaration (a digest collision: never merged). */
function anonymousRecordIdentity(
  ctx: TypeMapContext,
  kind: "Record" | "Merged" | "Services",
  parts: readonly string[],
  fields: readonly TsirField[],
  at: Node,
): { readonly id: TypeId; readonly name: string } | Diagnostic {
  const key = recordKey(fields, true)
  const name = structuralName(synthesizedName(kind, parts), key)
  const id = declIdOrRefusal(ctx, ctx.sourceFile, name, at)
  if (isDiagnostic(id)) return id
  const existing = caches(ctx).decls.get(id)
  if (existing !== undefined && !(existing.k === "record" && recordKey(existing.fields, existing.exact) === key)) {
    return typeDiagnostic(ctx, "TSL-E108", at, `${name}: two different structural types have the same identity digest`)
  }
  return { id, name }
}

/** The one way an anonymous record is registered: by {@link recordKey}. The first
 * registration of a key wins and every later one with an equal key is that
 * declaration. Also the services record of an Effect requirement set (T-CHK-11):
 * its fields are the port keys, each typed by the port's operations record. */
export function registerAnonymousRecord(
  ctx: TypeMapContext,
  kind: "Record" | "Merged" | "Services",
  parts: readonly string[],
  fields: readonly TsirField[],
  at: Node,
): { readonly id: TypeId } | Diagnostic {
  const identity = anonymousRecordIdentity(ctx, kind, parts, fields, at)
  if (isDiagnostic(identity)) return identity
  if (!caches(ctx).decls.has(identity.id)) {
    caches(ctx).decls.set(identity.id, { k: "record", id: identity.id, name: identity.name, fields, exact: true })
  }
  noteDeclSite(ctx, identity.id, at)
  return { id: identity.id }
}

/** The type names the module's own source declares (interfaces, enums, classes, aliases), read from the syntax alone: a
 * pure function of the source, known before any type maps, so a synthesized name that spells one of them is never used,
 * whatever order the two are met in (T-P2-51). */
const declaredTypeNamesOf = new WeakMap<SourceFile, ReadonlySet<string>>()

function declaredTypeNames(sourceFile: SourceFile): ReadonlySet<string> {
  let names = declaredTypeNamesOf.get(sourceFile)
  if (names === undefined) {
    const found = new Set<string>()
    for (const statement of sourceFile.statements ?? []) {
      const kind = statement.kind
      if (kind !== SyntaxKind.InterfaceDeclaration && kind !== SyntaxKind.EnumDeclaration && kind !== SyntaxKind.ClassDeclaration && kind !== SyntaxKind.TypeAliasDeclaration) continue
      const text = (statement as unknown as { readonly name?: { readonly text?: unknown } }).name?.text
      if (typeof text === "string") found.add(text)
    }
    declaredTypeNamesOf.set(sourceFile, (names = found))
  }
  return names
}

/** THE identity of a synthesized declaration whose readable name is a concatenation (`Enum` + members, `<alias>` + tag),
 * which is not injective (`"a" | "bC"` and `"aB" | "c"` both spell `EnumABC`; tags `a` and `A` both spell `ShA`; T-P2-51).
 * The readable `base` is kept when no user declaration of the module spells it, no name in `pending` (chosen but not yet
 * registered) is it, and its id is free or holds the declaration `owns` accepts (the same shape, registered before). Any
 * other case takes the structural name `base-<digest of key>`, which no TypeScript identifier spells and which is a
 * function of the shape alone; a different declaration already at THAT id is a digest collision, refused TSL-E108. */
function synthesizedIdentity(
  ctx: TypeMapContext,
  base: string,
  key: string,
  owns: (existing: TsirTypeDecl) => boolean,
  pending: ReadonlySet<string>,
  at: Node,
): { readonly id: TypeId; readonly name: string } | Diagnostic {
  if (!declaredTypeNames(ctx.sourceFile).has(base) && !pending.has(base)) {
    const id = declIdOrRefusal(ctx, ctx.sourceFile, base, at)
    if (isDiagnostic(id)) return id
    const existing = caches(ctx).decls.get(id)
    if (existing === undefined || owns(existing)) return { id, name: base }
  }
  const name = structuralName(base, key)
  const id = declIdOrRefusal(ctx, ctx.sourceFile, name, at)
  if (isDiagnostic(id)) return id
  const existing = caches(ctx).decls.get(id)
  if (existing !== undefined && !owns(existing)) {
    return typeDiagnostic(ctx, "TSL-E108", at, `${name}: two different structural types have the same identity digest`)
  }
  return { id, name }
}

/** Records `union` as a union every member type literal of `members` is a variant of (`memberUnions`, T-P2-82). */
function registerMemberUnion(ctx: TypeMapContext, members: readonly CheckerType[], union: TypeId): void {
  for (const member of members) {
    const key = memberKey(ctx, member)
    if (key === undefined) continue
    const known = caches(ctx).memberUnions.get(key) ?? []
    if (!known.includes(union)) caches(ctx).memberUnions.set(key, [...known, union])
  }
}

/** The key of a type in `memberUnions`: the id of its own checker symbol (a type literal's), when it has one. */
function memberKey(ctx: TypeMapContext, type: CheckerType): number | undefined {
  // A panic refuses (`certain`), never a fall back to the shape rule. The name keeps the line's text unique (the panic sweep
  // keys a wrap by its text, lower-panic.test.ts).
  const literalSymbol = certain(() => ctx.adapter.typeSymbol(type))
  return literalSymbol === undefined ? undefined : ctx.adapter.symbolId(literalSymbol)
}

/** True when the union `unionId` is registered with the record `record` as its variant `tag`: the record a re-mapping of
 * that named union may keep (T-P2-51). */
function isVariantOf(ctx: TypeMapContext, unionId: TypeId, tag: TsirTag, record: TypeId): boolean {
  const union = caches(ctx).decls.get(unionId)
  return union?.k === "union" && union.variants.some((v) => v.tag === tag && v.record === record)
}

/** Registers the variant records of a mapped union. A named union's record overwrites only its own earlier one (a
 * re-mapping); a record id that a different declaration took while the union's members mapped (a nested mapping of another
 * named union, or a synthesized enum) is refused TSL-E108, never overwritten (T-P2-51). An unnamed union's records are
 * structural: the first registration of a key wins. Nothing is written when the result is a refusal. */
function registerVariantRecords(
  ctx: TypeMapContext,
  namedId: TypeId | undefined,
  variants: readonly TsirVariant[],
  memberDecls: readonly TsirTypeDecl[],
  at: Node,
  memberSites: readonly Node[],
): Diagnostic | undefined {
  if (namedId !== undefined) {
    for (const [index, decl] of memberDecls.entries()) {
      const existing = caches(ctx).decls.get(decl.id)
      if (existing !== undefined && !isVariantOf(ctx, namedId, variants[index]!.tag, decl.id)) {
        return typeDiagnostic(ctx, "TSL-E108", at, `${decl.name}: the variant record's name was taken by another declaration while the union mapped`)
      }
    }
  }
  for (const [index, decl] of memberDecls.entries()) {
    if (namedId !== undefined || !caches(ctx).decls.has(decl.id)) caches(ctx).decls.set(decl.id, decl)
    noteDeclSite(ctx, decl.id, memberSites[index] ?? at)
    caches(ctx).reservedNames.delete(decl.name)
  }
  return undefined
}

/** A checker property as the mapper reads it: its name and its optionality. */
const propertyShape = (adapter: CheckerAdapter, prop: SymbolRef): { readonly name: string; readonly optional: boolean } => ({
  name: adapter.symbolName(prop),
  optional: adapter.symbolFacts(prop).has("optional"),
})

/** Maps one property as a record field. Optional properties carry
 * `| undefined` in their declared type even under exactOptionalPropertyTypes
 * (the checker adds it); v0 keeps optional-ness on the field flag alone, so
 * the nullable arm is stripped — and an optional field whose remaining type
 * is a record ref stays wrapped in an option so absence stays observable. */
function mapPropertyField(
  ctx: TypeMapContext,
  prop: { readonly name: string; readonly optional: boolean },
  propType: CheckerType,
  at: Node,
  depth: number,
  unknownField = true,
): TsirType | Diagnostic {
  const optional = prop.optional
  // A field typed `unknown`, required or optional (`x?: unknown` is `unknown`, whose non-nullable part is `{}`), is the
  // carrier `TsLean.Unknown` in that field: the record stores the value and passes it through (T-P0-46, the passthrough
  // slice of H-14's one construct; T-P0-79 admitted the required field of an anonymous record first). An optional one is
  // the carrier under the field's own flag (`Option TsLean.Unknown`, `none` = the key is absent): a key present with
  // `undefined` is `some` of the carrier's `undefined`, so the record keeps the difference that
  // `exactOptionalPropertyTypes` cannot remove from `unknown` (its value type already admits `undefined`). What the program does with such a record (built, passed,
  // returned, read field by field) is the uses pass's judgement (`lower/unknown-uses.ts`): a read of an optional
  // `unknown` field, and every use of the value that does not inspect it, stay TSL-E101 there. `unknownField` is false
  // where the record is no plain record (a generic instance, a data class, a record class) or the ES library declares
  // the field or none spells it (`Error`'s `cause`, a mapped type's property, `passthroughField`): TSL-E101 at the type.
  if (ctx.adapter.typeFacts(propType).has("unknown")) {
    if (unknownField) return UNKNOWN_TYPE
    return typeDiagnostic(ctx, "TSL-E101", at, `\`unknown\` in field \`${prop.name}\` of a generic instance, a class, a built-in or a mapped type: a stored \`unknown\` value is passed through only in a field a plain record of the program declares (an interface, an alias or an object type, T-P0-46)`)
  }
  // `x?: T | null` is absent-or-null-or-T: a `null` value and a missing key are
  // different (`o.x === undefined` is false for `null`), but the field flag
  // plus the option's single `none` cannot tell them apart (TSL-E123).
  if (optional && certain(() => ctx.adapter.unionParts(propType)).some((part) => ctx.adapter.typeFacts(part).has("null"))) {
    return typeDiagnostic(ctx, "TSL-E123", at, `optional field \`${prop.name}\` also admits null`)
  }
  const declared = optional ? (certain(() => ctx.adapter.nonNullable(propType)) ?? propType) : propType
  const mapped = mapType(ctx, declared, at, depth)
  if (isDiagnostic(mapped)) return mapped
  // A field that holds an `unknown` value further down (a list of it, a record holding it) is a passthrough too (T-P0-46);
  // the uses pass judges the shapes a binding may hold. Not in a generic instance or a class (`unknownField` false).
  if (!unknownField && holdsUnknown(mapped, declarations(ctx))) return typeDiagnostic(ctx, "TSL-E101", at, `\`unknown\` in field \`${prop.name}\` of a generic instance, a class, a built-in or a mapped type: a stored \`unknown\` value is passed through only in a field a plain record of the program declares (an interface, an alias or an object type, T-P0-46)`)
  return optional && mapped.k === "ref" ? { k: "option", some: mapped, none: "undef" } : mapped
}

/** May the property `prop` hold the `unknown` carrier (T-P0-46)? Only when a declaration spells it and the ES library
 * declares none of it. A built-in's `unknown` member (`Error`'s `cause?: unknown`) belongs to a value the model builds
 * natively or not at all (an error value, T-P6-06), never to a plain record the program passes through; a property no
 * declaration spells is synthesized by a mapped type (`Pick<I, K>` of a key `I` lacks, whose type the checker reports
 * as `unknown`; `Record<"a", unknown>`), the conservative side (ADR-EL-012): refused. */
function passthroughField(ctx: TypeMapContext, prop: SymbolRef): boolean {
  return ctx.adapter.declarationPaths(prop).length > 0 && !isEsDeclaration(ctx.adapter, prop)
}

/** A string the checker API hands back (a literal type's value, a property
 * name) is UTF-8 on the wire: a lone surrogate of the source arrives as
 * U+FFFD (measured: `"\uD801"` arrives as three U+FFFD), so a string holding
 * U+FFFD does not determine the source's code units (T-P2-47). Such a
 * string is never used as it stands: it is recovered from the node that
 * determines it (`exactStringLiteralOf`, `exactPropertyName`, T-P2-48) or
 * refused — a literal tag or member compared against the exact units of an
 * expression literal would otherwise silently disagree. */
export function checkerTextIsExact(s: string): boolean {
  return !s.includes("\uFFFD")
}

/** The checker API's image of an exact string: every lone surrogate becomes
 * three U+FFFD (its three WTF-8 bytes, each an invalid UTF-8 sequence to the
 * API's decoder), everything else is unchanged — a leading U+FEFF included
 * (measured on typescript@7.0.2: `"\uD800"`, `"\uDC00"` and `"\uFFFD\uFFFD\uFFFD"`
 * are three literal types, each reported as three U+FFFD; `"\uFEFFa"` keeps
 * its BOM). A recovered string must have this image of the checker's own. */
export function checkerImage(s: string): string {
  let out = ""
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && s.charCodeAt(i + 1) >= 0xdc00 && s.charCodeAt(i + 1) <= 0xdfff) {
      out += s.slice(i, i + 2)
      i++
    } else if (c >= 0xd800 && c <= 0xdfff) out += "\uFFFD\uFFFD\uFFFD"
    else out += s[i]
  }
  return out
}

/** Per adapter (one per checker): string literal type id → the exact value of
 * the source literals of that type, `null` when two literals of one type
 * disagree. A literal EXPRESSION has the fresh type, a declared member or tag
 * the regular one; both denote the same value (`literalTypeIds`). */
const exactLiteralIndexes = new WeakMap<CheckerAdapter, Map<number, string | null>>()

/** Whether a string-literal node is an expression (its checker type is its
 * own literal type), not a name, a module specifier or a literal type's
 * inner node — there the checker answers the type of what the node names. */
function isLiteralExpression(adapter: CheckerAdapter, node: Node): boolean {
  const parent = certain(() => adapter.parentOf(node))
  if (parent === undefined) return false
  if (parent.kind === SyntaxKind.LiteralType || parent.kind === SyntaxKind.ExternalModuleReference) return false
  const view = parent as unknown as { readonly name?: Node; readonly propertyName?: Node; readonly moduleSpecifier?: Node }
  return view.name !== node && view.propertyName !== node && view.moduleSpecifier !== node
}

/** The index of every string literal the project's source spells whose
 * checker image is inexact (`checkerTextIsExact`): a literal type node
 * (`kind: "\uD801"`, a union member) and a literal expression (`"\uD801" as
 * const`, an inferred tag argument) are typed by the checker as exactly
 * their own literal, so the checker's type id names their cooked source
 * value. The checker keeps the exact units (distinct lone surrogates are
 * distinct types); only the API's report of the value is lossy. Built once
 * per checker, on the first inexact literal met. */
function exactLiteralIndex(ctx: TypeMapContext): Map<number, string | null> {
  const adapter = ctx.adapter
  const cached = exactLiteralIndexes.get(adapter)
  if (cached !== undefined) return cached
  const index = new Map<number, string | null>()
  const record = (id: number | undefined, exact: string): void => {
    if (id === undefined) return
    const seen = index.get(id)
    index.set(id, seen === undefined || seen === exact ? exact : null)
  }
  for (const sf of ctx.sourceFiles) {
    const nodes: Node[] = []
    const values: string[] = []
    const visit = (node: Node): void => {
      if (node.kind === SyntaxKind.LiteralType) {
        const literal = (node as unknown as { readonly literal: Node }).literal
        if (literal.kind === SyntaxKind.StringLiteral || literal.kind === SyntaxKind.NoSubstitutionTemplateLiteral) {
          const exact = exactLiteralText(sf, literal)
          if (!checkerTextIsExact(checkerImage(exact))) {
            nodes.push(node)
            values.push(exact)
          }
        }
        return
      }
      if ((node.kind === SyntaxKind.StringLiteral || node.kind === SyntaxKind.NoSubstitutionTemplateLiteral) && isLiteralExpression(adapter, node)) {
        const exact = exactLiteralText(sf, node)
        if (!checkerTextIsExact(checkerImage(exact))) {
          nodes.push(node)
          values.push(exact)
        }
      }
      node.forEachChild(visit)
    }
    sf.forEachChild(visit)
    if (nodes.length === 0) continue
    const types = certain(() => adapter.typesAt(nodes))
    for (const [i, type] of types.entries()) {
      const exact = values[i]!
      // Only a string literal type whose reported value IS the image of the
      // node's cooked text is that node's literal.
      if (type === undefined || certain(() => adapter.stringLiteralText(type)) !== checkerImage(exact)) continue
      for (const id of certain(() => adapter.literalTypeIds(type))) record(id, exact)
    }
  }
  exactLiteralIndexes.set(adapter, index)
  return index
}

/** The exact value of a string literal type: the checker's value when it is
 * exact, else the cooked text of the source literals of that type
 * (`exactLiteralIndex`); `undefined` when no source literal determines it
 * (T-P2-48). Not a string literal type → `undefined`. */
export function exactStringLiteralOf(ctx: TypeMapContext, type: CheckerType): string | undefined {
  const value = certain(() => ctx.adapter.stringLiteralText(type))
  if (value === undefined) return undefined
  if (checkerTextIsExact(value)) return value
  const exact = exactLiteralIndex(ctx).get(ctx.adapter.typeId(type))
  return exact === null || exact === undefined || checkerImage(exact) !== value ? undefined : exact
}

/** The exact name of a property symbol: the checker's name when it is exact,
 * else the cooked text of the name node of EVERY declaration of the symbol
 * (a quoted name, or a computed name whose expression is a string literal
 * type — only with a mapping context), which must agree and have the
 * checker's name as image; `undefined` otherwise — a mapped type's property
 * has no declaration (T-P2-48). */
export function exactPropertyName(adapter: CheckerAdapter, ctx: TypeMapContext | undefined, prop: SymbolRef): string | undefined {
  const propName = adapter.symbolName(prop)
  if (checkerTextIsExact(propName)) return propName
  const declarations = certain(() => adapter.declarationsOf(prop))
  // A declaration handle that does not resolve leaves the name undetermined.
  if (declarations.length !== adapter.declarationPaths(prop).length) return undefined
  let found: string | undefined
  for (const declaration of declarations) {
    const name = (declaration as unknown as { readonly name?: Node }).name
    if (name === undefined) return undefined
    const sf = certain(() => adapter.sourceFileOf(declaration))
    let exact: string | undefined
    if (name.kind === SyntaxKind.StringLiteral || name.kind === SyntaxKind.NoSubstitutionTemplateLiteral) {
      exact = sf === undefined ? undefined : exactLiteralText(sf, name)
    } else if (name.kind === SyntaxKind.ComputedPropertyName && ctx !== undefined) {
      const expression = (name as unknown as { readonly expression: Node }).expression
      const type = certain(() => adapter.typeAt(expression))
      exact = type === undefined ? undefined : exactStringLiteralOf(ctx, type)
    }
    if (exact === undefined || (found !== undefined && found !== exact)) return undefined
    found = exact
  }
  return found !== undefined && checkerImage(found) === propName ? found : undefined
}

/** Is `prop` a realm member (spec 007 §10, T-BUG-05/T-P3-12): a `get`/`set`
 * accessor, or named `valueOf`, `toString` or the well-known
 * `[Symbol.toPrimitive]` (late-bound as `__@toPrimitive@<n>` by the
 * checker)? Read from the symbol's own flags/name, never from source text.
 * A member declared only in the ES lib (`Map.prototype.size`; the realm.ts
 * header) is excluded — modelled built-ins are not user data types; a member
 * with no declaration (synthetic) is treated as user code, the conservative
 * (over-refusing, never under-refusing) side of ADR-EL-012. */
function isRealmMember(adapter: CheckerAdapter, prop: SymbolRef): boolean {
  const facts = adapter.symbolFacts(prop)
  const name = adapter.symbolName(prop)
  const isAccessorOrNamed =
    facts.has("getAccessor") ||
    facts.has("setAccessor") ||
    name === "valueOf" ||
    name === "toString" ||
    name.startsWith("__@toPrimitive@")
  if (!isAccessorOrNamed) return false
  const paths = adapter.declarationPaths(prop)
  return paths.length === 0 || paths.some((path) => !isEsLibraryPath(path))
}

/** The refusal of a property whose exact name is unknown (`exactPropertyName`). */
function inexactNameRefusal(ctx: TypeMapContext, at: Node, where: string): Diagnostic {
  return typeDiagnostic(ctx, "TSL-E100", at, `${where}a property name holds U+FFFD, which the checker also reports for a lone surrogate, and no declaration of the property spells it (a mapped or synthesized property), so its exact code units are unknown`)
}

/** A string literal type whose exact value is unknown: its checker value is
 * inexact and no source literal of the type determines it. */
function inexactStringLiteral(ctx: TypeMapContext, type: CheckerType): boolean {
  return certain(() => ctx.adapter.stringLiteralText(type)) !== undefined && exactStringLiteralOf(ctx, type) === undefined
}

function literalValue(ctx: TypeMapContext, type: CheckerType): string | number | boolean | undefined {
  if (certain(() => ctx.adapter.stringLiteralText(type)) !== undefined) return exactStringLiteralOf(ctx, type)
  const value = certain(() => ctx.adapter.literalValue(type))
  return typeof value === "number" || typeof value === "boolean" ? value : undefined
}

/** A number literal type that is not a member of a TypeScript `enum` (T-P6-21). */
function numberLiteralMember(ctx: TypeMapContext, type: CheckerType): boolean {
  return !ctx.adapter.typeFacts(type).has("enum") && typeof literalValue(ctx, type) === "number"
}

function literalParts(ctx: TypeMapContext, parts: readonly CheckerType[]): readonly (string | number | boolean)[] | undefined {
  const values: (string | number | boolean)[] = []
  for (const part of parts) {
    const value = literalValue(ctx, part)
    if (value === undefined) return undefined
    values.push(value)
  }
  return values
}

/** The type arguments of a reference type: the adapter's panic-contained query. */
export function typeArgumentsOf(ctx: TypeMapContext, type: CheckerType): readonly CheckerType[] | undefined {
  return certain(() => ctx.adapter.typeArguments(type))
}

const isMapKey = (t: TsirType): boolean =>
  t.k === "num" || t.k === "str" || t.k === "bool" ||
  (t.k === "lit" && typeof t.value !== "object")

/** Whether a mapped TsirType tree contains a `ref` to `id`. */
function refsDecl(type: TsirType, id: string): boolean {
  switch (type.k) {
    case "ref": return type.decl === id
    case "array": return refsDecl(type.elem, id)
    case "tuple": return type.elems.some((e) => refsDecl(e, id))
    case "option": return refsDecl(type.some, id)
    case "map": return refsDecl(type.key, id) || refsDecl(type.value, id)
    case "set": return refsDecl(type.elem, id)
    case "fn": return type.params.some((p) => refsDecl(p, id)) || refsDecl(type.result, id)
    case "lib": return type.args.some((a) => refsDecl(a, id))
    default: return false
  }
}

/** Every decl id a mapped type mentions. */
function typeRefs(type: TsirType): TypeId[] {
  switch (type.k) {
    case "ref": return [type.decl]
    case "array": return typeRefs(type.elem)
    case "tuple": return type.elems.flatMap(typeRefs)
    case "option": return typeRefs(type.some)
    case "map": return [...typeRefs(type.key), ...typeRefs(type.value)]
    case "set": return typeRefs(type.elem)
    case "fn": return [...type.params.flatMap(typeRefs), ...typeRefs(type.result)]
    case "lib": return type.args.flatMap(typeRefs)
    default: return []
  }
}

/** The decl ids a declaration mentions (field types, variant records,
 * alias target). */
function declRefs(decl: TsirTypeDecl): TypeId[] {
  switch (decl.k) {
    case "record": return decl.fields.flatMap((f) => typeRefs(f.type))
    case "union": return decl.variants.map((v) => v.record)
    case "alias": return typeRefs(decl.target)
    default: return []
  }
}

const isGenericDeclaration = (declaration: Node): boolean =>
  ((declaration as unknown as { typeParameters?: readonly Node[] }).typeParameters?.length ?? 0) > 0

/** Declarations whose recursion is not strictly positive in v0: a reference
 * that closes a cycle (it targets a member of its own component) through a
 * Map/Set value or a function type. The reason names the offending edge. */
function nonPositiveDeclarations(decls: ReadonlyMap<string, TsirTypeDecl>): ReadonlyMap<string, string> {
  const groups = declarationGroups(decls)
  const found = new Map<string, string>()
  for (const id of [...decls.keys()].sort()) {
    const group = groups.get(id)!
    for (const edge of declEdges(decls.get(id)!)) {
      if (edge.blocked && group.includes(edge.id) && !found.has(id)) {
        found.set(id, edge.id === id ? "recurses through a Map/Set/function position" : `is mutually recursive with ${edge.id} through a Map/Set/function position`)
      }
    }
  }
  return found
}

function propertyNameOf(adapter: CheckerAdapter, name: Node): string {
  // Remote handles serve data fields through a proxy get-trap: direct
  // access works while `in` checks report the property absent. Some
  // acquisition paths hand back handles whose `text` is not served at all
  // (schema-wrapped types) — the source text via getText is the stable
  // fallback (T-P1-17). A quoted name is cooked from its source: the API's
  // `text` drops a leading U+FEFF (T-P2-47, T-P2-48).
  // A computed name is its expression's value, never its text (T-P2-50):
  // where one reaches here (an enum member `["X"]`, the only computed name an
  // enum admits) the expression is a string literal.
  const computed = name.kind === SyntaxKind.ComputedPropertyName ? (name as unknown as { readonly expression: Node }).expression : undefined
  const quoted = computed ?? name
  if (quoted.kind === SyntaxKind.StringLiteral || quoted.kind === SyntaxKind.NoSubstitutionTemplateLiteral) {
    const sf = certain(() => adapter.sourceFileOf(quoted))
    if (sf !== undefined) return exactLiteralText(sf, quoted)
  }
  const text = (name as { text?: unknown }).text
  if (typeof text === "string") return text
  return certain(() => adapter.nodeText(name)).trim()
}

/** The declarations whose name is a type-naming site of `mapType`'s alias
 * lookup: an alias or an interface names itself. A variable's name names a
 * value, which is mapped by its checker type: a Schema constant `X` beside
 * `type X = typeof X.Type` (T-P1-17) as much as a `const T = 3` beside
 * `type T`. */
const ALIAS_NAMING_DECLARATIONS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.TypeAliasDeclaration,
  SyntaxKind.InterfaceDeclaration,
])

/** Whether `at` names a type, so its text may key the alias lookup (T-P2-78):
 * a type reference, or the name of one of the declarations above (the only
 * identifier child either has: type parameters, heritage clauses and members
 * are nodes of their own). A literal's text is its value and an expression's
 * text its own spelling: neither names a type, whatever alias the module
 * declares under that text. */
function namesAType(adapter: CheckerAdapter, at: Node): boolean {
  if (at.kind === SyntaxKind.TypeReference) return true
  if (at.kind !== SyntaxKind.Identifier) return false
  const parent = certain(() => adapter.parentOf(at))
  return parent !== undefined && ALIAS_NAMING_DECLARATIONS.has(parent.kind)
}

/** Maps a branded (or, at collect time, any) alias reference by decomposing
 * the alias declaration's type node syntactically: union and intersection
 * nodes yield member types, tuple nodes refuse rest/optional members
 * (TSL-E115), type-literal nodes map as anonymous records, type queries
 * resolve through their property symbol, and type references dispatch on the
 * referenced name with syntactic type arguments — the branded handle itself
 * hides predicates, properties and relations. Returns
 * undefined when the target cannot be decomposed, letting the caller fall
 * through. */

/** Collects the checker types of a syntactic type-argument list. */
function typeArgumentsOfNodes(
  ctx: TypeMapContext,
  nodes: readonly Node[],
): readonly CheckerType[] | undefined {
  const members: CheckerType[] = []
  for (const memberNode of nodes) {
    const memberType = certain(() => ctx.adapter.typeAt(memberNode))
    if (memberType === undefined) return undefined
    members.push(memberType)
  }
  return members
}

function mapAliasTargetNode(
  ctx: TypeMapContext,
  targetNode: TypeNode,
  at: Node,
  depth: number,
  nameHint?: string,
  sourceId?: number,
): TsirType | Diagnostic | undefined {
  if (targetNode.kind === SyntaxKind.UnionType || targetNode.kind === SyntaxKind.IntersectionType) {
    const unionNode = targetNode as UnionTypeNode
    const members = typeArgumentsOfNodes(ctx, (targetNode as UnionTypeNode | IntersectionTypeNode).types)
    if (members === undefined) return undefined
    if (targetNode.kind === SyntaxKind.UnionType && members.some((member) => ctx.adapter.typeFacts(member).has("union"))) {
      // A member naming another union alias (`QadiError = EvaluationError |
      // InvalidBoundedPermits`): `A | (B | C)` is `A | B | C`. The member
      // nodes no longer align with the parts, so the schema-text fallback
      // (which reads a member's node) is not offered (T-P5-02).
      const flat = members.flatMap((member) => certain(() => ctx.adapter.unionParts(member)))
      return mapUnion(ctx, flat, at, depth, nameHint)
    }
    return targetNode.kind === SyntaxKind.UnionType
      ? mapUnion(ctx, members, at, depth, nameHint, unionNode.types)
      : mapIntersection(ctx, members, at, depth)
  }
  if (targetNode.kind === SyntaxKind.TupleType) {
    const elements = (targetNode as TupleTypeNode).elements
    for (const element of elements) {
      if (element.kind === SyntaxKind.RestType || element.kind === SyntaxKind.OptionalType) {
        return typeDiagnostic(ctx, "TSL-E115", at, "tuple with rest or optional member")
      }
    }
    const members = typeArgumentsOfNodes(ctx, elements)
    if (members === undefined) return undefined
    const elems: TsirType[] = []
    for (const member of members) {
      const mapped = mapType(ctx, member, at, depth + 1)
      if (isDiagnostic(mapped)) return mapped
      elems.push(mapped)
    }
    return { k: "tuple", elems, readonly: false }
  }
  if (targetNode.kind === SyntaxKind.TypeLiteral) {
    const fields: TsirField[] = []
    for (const member of (targetNode as TypeLiteralNode).members) {
      if (member.kind !== SyntaxKind.PropertySignature) return undefined
      const signature = member as PropertySignatureDeclaration
      // A computed name is not its own text: its checker property carries the
      // name (the checker path below maps it, T-P2-48).
      if (signature.name.kind === SyntaxKind.ComputedPropertyName) return undefined
      const memberName = propertyNameOf(ctx.adapter, signature.name)
      const optional = signature.postfixToken?.kind === SyntaxKind.QuestionToken
      const propShape = { name: memberName, optional }
      // Decompose nestable member type nodes syntactically; only leaves fall
      // back to the checker handle.
      let mapped: TsirType | Diagnostic | undefined =
        mapAliasTargetNode(ctx, signature.type, at, depth + 1, memberName)
      if (mapped === undefined) {
        const memberType = certain(() => ctx.adapter.typeAt(signature.type))
        if (memberType === undefined) return undefined
        mapped = mapPropertyField(ctx, propShape, memberType, at, depth + 1)
      }
      if (isDiagnostic(mapped)) return mapped
      fields.push({ name: memberName, type: mapped, optional })
    }
    const registered = registerAnonymousRecord(ctx, "Record", fields.map((f) => f.name).sort(), fields, at)
    if (isDiagnostic(registered)) return registered
    return { k: "ref", decl: registered.id }
  }
  if (targetNode.kind === SyntaxKind.TypeQuery) {
    // `typeof value.Type` on a `Schema.Union([...])` const maps from the
    // call's SYNTAX: the schema wrapper hides the carried type from every
    // checker relation, so the member structs are read off the initializer
    // (T-P1-15). Anything but a literal-tagged member struct refuses.
    const query = targetNode as unknown as { exprName?: Node }
    const exprName: Node | undefined = query.exprName
    const exprText = qualifiedTextOf(exprName) ?? ""
    if (exprText.endsWith(".Type")) {
      const schemaCall = schemaConstTextOf(ctx, exprText.slice(0, -".Type".length))
      if (schemaCall !== undefined) {
        if (schemaCall.startsWith("Schema.Union(")) {
          return mapSchemaUnionMembers(ctx, schemaCall, at, depth, nameHint)
        }
        // Schema.Struct consts map to a single record ref.
        const record = mapSchemaTypeText(ctx, schemaCall, at, depth)
        if (record !== undefined && !isDiagnostic(record)) return record
      }
    }
    const symbol = exprName === undefined ? undefined : certain(() => ctx.adapter.symbolAt(exprName))
    const resolved = symbol === undefined ? undefined : certain(() => ctx.adapter.typeOfSymbol(symbol))
    if (resolved === undefined) return undefined
    return mapType(ctx, resolved, at, depth, nameHint)
  }
  if (targetNode.kind === SyntaxKind.TypeReference) {
    const reference = targetNode as unknown as {
      typeName?: Node
      typeArguments?: readonly Node[]
    }
    const typeName = reference.typeName
    const refSymbol = typeName === undefined ? undefined : certain(() => ctx.adapter.symbolAt(typeName))
    const refName = refSymbol === undefined ? undefined : ctx.adapter.symbolName(refSymbol)
    // Only the module's top-level enum is keyed by its name (T-P6-66): `Tones.Level` is not the refused top-level `Level`.
    if (refName !== undefined && caches(ctx).refusedEnums.has(refName) && isOwnTopLevel(ctx, refSymbol!)) {
      return typeDiagnostic(ctx, "TSL-E114", at, `enum ${refName}`)
    }
    // The name keys declared types only: an enum member (`Kind.Point`) shares its name with no declaration (T-P6-05).
    // Only a top-level declaration of the module is keyed by its name (T-P6-66): `NS.Point` is not the module's `Point`.
    if (refName !== undefined && caches(ctx).ids.has(refName) && !ctx.adapter.symbolFacts(refSymbol!).has("enumMember") && isOwnTopLevel(ctx, refSymbol!)) {
      return { k: "ref", decl: caches(ctx).ids.get(refName)! }
    }
    if (
      refName === "Map" || refName === "ReadonlyMap" || refName === "Set" ||
      refName === "ReadonlySet" || refName === "Record" || refName === "Array" ||
      refName === "ReadonlyArray"
    ) {
      const members = reference.typeArguments === undefined
        ? undefined
        : typeArgumentsOfNodes(ctx, reference.typeArguments)
      if (members === undefined) {
        return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without resolvable type arguments`)
      }
      if (refName === "Array" || refName === "ReadonlyArray") {
        if (members.length !== 1) {
          return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without exactly one element type`)
        }
        const elem = mapType(ctx, members[0]!, at, depth + 1)
        if (isDiagnostic(elem)) return elem
        return { k: "array", elem, readonly: refName === "ReadonlyArray" }
      }
      if (refName === "Set" || refName === "ReadonlySet") {
        if (members.length !== 1) {
          return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without exactly one element type`)
        }
        const elem = mapType(ctx, members[0]!, at, depth + 1)
        if (isDiagnostic(elem)) return elem
        return { k: "set", elem }
      }
      if (members.length !== 2) {
        return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without exactly two type arguments`)
      }
      const key = mapType(ctx, members[0]!, at, depth + 1)
      if (isDiagnostic(key)) return key
      if (!isMapKey(key)) {
        return typeDiagnostic(ctx, "TSL-E113", at, `${refName} key type ${ctx.adapter.typeText(members[0]!)}`)
      }
      const value = mapType(ctx, members[1]!, at, depth + 1)
      if (isDiagnostic(value)) return value
      return { k: "map", key, value }
    }
  }
  const resolved = certain(() => ctx.adapter.typeAt(targetNode))
  if (resolved === undefined || (sourceId !== undefined && ctx.adapter.typeId(resolved) === sourceId)) {
    return undefined
  }
  return mapType(ctx, resolved, at, depth, nameHint)
}


/** mapType: checker type → TsirType, or a registered E1xx refusal. */
export function mapType(
  ctx: TypeMapContext,
  type: CheckerType,
  at: Node,
  depth = 0,
  nameHint?: string,
): TsirType | Diagnostic {
  const maxDepth = ctx.maxDepth ?? 32
  if (depth > maxDepth) {
    return typeDiagnostic(ctx, "TSL-E118", at, "type nesting exceeded the mapper depth bound")
  }

  // Library adapter types first (T-P5-02, EL-COMP-011 §2/§10): `Effect`,
  // `Result`, `Option`, `Layer`, service tags, keyed on declaration origin.
  const adapted = mapEffectType(ctx, type, at, depth)
  if (adapted !== undefined) return adapted

  const adapter = ctx.adapter
  const facts = adapter.typeFacts(type)

  // Named declarations resolve to refs before anything else. The declaration
  // symbol name — not type-object identity — is the stable cache key: the
  // TS 7 checker hands out a distinct Type object per acquisition path, so
  // identity-keyed caches miss across call sites. Refused-enum member
  // literals re-refuse through the same name key.
  const typeSymbol = certain(() => adapter.typeSymbol(type))
  const typeName = typeSymbol === undefined ? undefined : adapter.symbolName(typeSymbol)
  // A class of another module of the program is keyed by its declaration, never by its name (T-P6-47): this module's name
  // caches hold only its own declarations, and one of them may share the class's name.
  const imported = typeSymbol === undefined ? undefined : importedClassType(ctx, type, typeSymbol, at)
  if (imported !== undefined) return imported
  // A class declared in a namespace or a function of this module has no record: it is refused, never mapped to the record of
  // the module's top-level class that shares its name (T-P6-66).
  const nested = typeSymbol === undefined ? undefined : ownNestedClassType(ctx, type, typeSymbol, at)
  if (nested !== undefined) return nested
  // The name keys declared types (interfaces, enums, classes, aliases): an enum member's type (`Kind.Point`) is the member,
  // whatever declaration shares its name (T-P6-05: a record class `Point` beside `enum Kind { Point = "Point" }`). The name
  // caches hold the module's TOP-LEVEL declarations only, so a type whose symbol is declared elsewhere (an interface or an
  // enum of a namespace of the module) is not their entry, whatever name it shares with one (T-P6-66).
  if (typeName !== undefined && ownsNameKey(ctx, typeName, typeSymbol!)) {
    const declared = !adapter.symbolFacts(typeSymbol!).has("enumMember")
    const declaredId = declared ? caches(ctx).ids.get(typeName) : undefined
    if (declaredId !== undefined) return { k: "ref", decl: declaredId }
    // A record refused at collection time (T-P0-28) re-refuses at every
    // reference site with its own code.
    const refusedRecord = declared ? caches(ctx).aliases.get(typeName) : undefined
    if (refusedRecord !== undefined && isDiagnostic(refusedRecord)) return refusedRecord
    if (caches(ctx).refusedEnums.has(typeName)) {
      return typeDiagnostic(ctx, "TSL-E114", at, `enum ${typeName}`)
    }
  }

  // A type that names a declaration the collection set aside (a contained panic) is refused with it, whichever way the type is
  // reached: its alias symbol is asked only when a declaration was set aside.
  if (caches(ctx).unreadable.size > 0) {
    const setAsideAlias = certain(() => adapter.aliasSymbol(type))
    const aliasName = setAsideAlias === undefined ? undefined : adapter.symbolName(setAsideAlias)
    const refusal = aliasName === undefined || !caches(ctx).unreadable.has(aliasName) || !isOwnTopLevel(ctx, setAsideAlias!) ? undefined : caches(ctx).aliases.get(aliasName)
    if (refusal !== undefined && isDiagnostic(refusal)) return refusal
  }

  // Alias references resolve through the reference site: the name node of
  // the alias declaration carries the alias name as plain text, keying the
  // expansion map collectTypeDecls filled in (the branded type handle hides
  // every relation, and node-handle symbols go stale after collection).
  let referenceName = propertyNameOf(ctx.adapter, at)
  if (referenceName === "") {
    // Some acquisition paths hand back handles whose `text` is not served
    // (schema-wrapped types): the source text is the stable fallback for
    // the alias-name lookup only (T-P1-17).
    referenceName = certain(() => adapter.nodeText(at)).trim()
  }
  // Only a site that names a type keys the lookup (T-P2-78): the text of a
  // literal is its value and that of an expression its own spelling, so `"x"`
  // or a parameter `T` read beside `type x`/`type T` took the alias.
  if (referenceName !== "" && namesAType(adapter, at)) {
    const aliased = caches(ctx).aliases.get(referenceName)
    if (aliased !== undefined) {
      if (!isDiagnostic(aliased)) noteReusedSites(ctx, aliased, at)
      return aliased
    }
  }

  // The checker gives an error type the `any` bit too: both refuse as `any` (ADR-EL-006 clause (d)), naming the origin.
  if (facts.has("any") || facts.has("error")) return typeDiagnostic(ctx, "TSL-E100", at, ANY_ORIGIN_TEXT[anyOrigin(ctx, facts, at)])
  // `unknown` is the one carrier `TsLean.Unknown` (T-P0-45, H-14): admitted here, judged at its uses. A declaration whose
  // `unknown` value is used other than by inspection is refused TSL-E101 naming the use (`lower/unknown-uses.ts`), and a
  // type declaration that stores one is refused at collection (a passthrough, T-P0-46).
  if (facts.has("unknown")) return UNKNOWN_TYPE
  if (facts.has("string")) return { k: "str" }
  if (facts.has("number")) return { k: "num" }
  if (facts.has("bigint")) return { k: "bigint" }
  if (facts.has("void")) return { k: "void" }
  if (facts.has("undefined")) return { k: "undef" }
  if (facts.has("null")) return { k: "null" }
  if (facts.has("never")) {
    return typeDiagnostic(ctx, "TSL-E116", at, "`never` is unresolvable in v0")
  }
  if (facts.has("esSymbol")) return typeDiagnostic(ctx, "TSL-E102", at, "`symbol`")
  // A template literal type (`${string}:${string}`, `id-${number}`) maps to `str` (T-P0-74): every value of it is a
  // string primitive, whatever its holes, and the type is erased at runtime, so `str` holds every value the program can
  // hold and the model computes on it as JavaScript does. The pattern is a refinement the model drops, as T-P6-21 drops
  // a number literal union's: a claim proven over `str` holds on the pattern's strings, and a result loses only what a
  // proof re-derives from the body. A union of it with another string-kind member never reaches here: `mapUnion`
  // refuses it TSL-E103, so no string belongs to two members. A string-mapped type (`Uppercase<string>`) stays refused.
  if (facts.has("templateLiteral")) return { k: "str" }
  if (facts.has("stringMapping")) {
    return typeDiagnostic(ctx, "TSL-E110", at, "string-mapped type")
  }
  if (facts.has("indexedAccess")) {
    return typeDiagnostic(ctx, "TSL-E116", at, "unresolved indexed-access type")
  }
  if (facts.has("conditional")) return mapConditional(ctx, type, at, depth, nameHint)
  if (facts.has("substitution") || facts.has("typeParameter")) {
    const symbolId = typeSymbol === undefined ? undefined : adapter.symbolId(typeSymbol)
    const bound = symbolId === undefined ? undefined : ctx.typeBindings?.get(symbolId)
    if (bound !== undefined) return bound
    return typeDiagnostic(ctx, "TSL-E111", at, unboundTypeParameterDetail(ctx, type, typeSymbol, at))
  }

  if (facts.has("literal")) {
    const value = literalValue(ctx, type)
    return value === undefined
      ? typeDiagnostic(ctx, "TSL-E100", at, adapter.stringLiteralText(type) !== undefined ? "unknown literal value: the checker reports U+FFFD, which it also reports for a lone surrogate, and no literal of the source spells this type, so its exact UTF-16 code units are unknown" : "unknown literal value")
      : { k: "lit", value }
  }

  // The `Enum` flag itself: an enum type that is not a union of its literal
  // members (literals are handled above, unions below).
  if (facts.has("enum") && !facts.has("union")) {
    // Collected string enums resolve through the symbol cache above; an
    // enum reaching this point was never collected (non-string or foreign).
    return typeDiagnostic(ctx, "TSL-E114", at, "enum is not a collectable string enum")
  }

  if (facts.has("union")) {
    // A union that IS a collected alias resolves by declaration reference
    // (T-P0-29): already registered (finished, or in flight further up the
    // stack: a recursive or mutually recursive occurrence) → `ref`; not yet
    // met → mapped under the alias name, which pre-registers it before its
    // member fields map. The checker prints and names the alias, so nothing
    // type-derived reaches the output.
    const aliasSymbol = certain(() => adapter.aliasSymbol(type))
    const aliasName = aliasSymbol === undefined ? undefined : adapter.symbolName(aliasSymbol)
    // Only the module's top-level alias is keyed by its name: an alias of a namespace that shares it is another union (T-P6-66).
    if (aliasName !== undefined && ownsNameKey(ctx, aliasName, aliasSymbol!)) {
      const declaredId = caches(ctx).ids.get(aliasName)
      if (declaredId !== undefined) return { k: "ref", decl: declaredId }
      if (caches(ctx).namedAliases.has(aliasName) === true) {
        return mapUnion(ctx, certain(() => adapter.unionParts(type)), at, depth, aliasName)
      }
    }
    return mapUnion(ctx, certain(() => adapter.unionParts(type)), at, depth, nameHint)
  }
  if (facts.has("intersection")) {
    return mapIntersection(ctx, certain(() => adapter.intersectionParts(type)), at, depth)
  }


  // Mapped instantiations are transparent wrappers around their first type
  // argument (schema-instance shapes travel this path); the unresolved
  // empty case refuses below in mapObject.
  if (facts.has("mapped")) {
    const args = typeArgumentsOf(ctx, type)
    if (args !== undefined && args.length > 0) {
      return mapType(ctx, args[0]!, at, depth)
    }
  }

  if (certain(() => facts.has("array"))) {
    const args = typeArgumentsOf(ctx, type)
    if (args === undefined || args.length !== 1) {
      return typeDiagnostic(ctx, "TSL-E112", at, "array without exactly one element type")
    }
    const elem = mapType(ctx, args[0]!, at, depth + 1)
    if (isDiagnostic(elem)) return elem
    return { k: "array", elem, readonly: certain(() => adapter.referenceName(type)) === "ReadonlyArray" }
  }

  if (certain(() => facts.has("tuple"))) {
    return mapTuple(ctx, type, at, depth)
  }

  return mapObject(ctx, type, at, depth)
}

/** The declarations whose own type parameter can reach `mapType` unbound, as a TSL-E111 detail names them (T-P6-16). A generic
 * type alias, interface or class has its parameters bound at each instantiation (T-P6-13) and its body is never mapped alone; a
 * call or construct signature, a constructor type, a mapped type and an `infer` clause are refused or resolved before their
 * parameter is mapped. A parameter of any other owner is named without its generic. */
const TYPE_PARAMETER_OWNERS: ReadonlyMap<SyntaxKind, string> = new Map([
  [SyntaxKind.FunctionDeclaration, "function"],
  [SyntaxKind.FunctionExpression, "function"],
  [SyntaxKind.ArrowFunction, "function"],
  [SyntaxKind.MethodDeclaration, "method"],
  [SyntaxKind.MethodSignature, "method"],
  [SyntaxKind.FunctionType, "function type"],
])

/** The most source text a TSL-E111 detail quotes for an anonymous generic. */
const OWNER_TEXT_LIMIT = 80

/**
 * The detail of a TSL-E111 refusal (T-P6-16): the type parameter no binding in force answers, and the generic it belongs to
 * (`type parameter \`U\` of method \`map\``; an anonymous generic is quoted, `of function type \`<T>(a: T) => T\``), so a
 * user sees which binding is missing. A substitution type (`NoInfer<T>`; the checker's form of `T` in a conditional's true
 * branch) has no symbol of its own: it is named by its text, and refused, never mapped through its constraint, which would
 * widen it (the task's pitfall). `symbol` is the type's own symbol: a type parameter's, and `undefined` for a substitution
 * (the checker gives a substitution type none).
 */
function unboundTypeParameterDetail(ctx: TypeMapContext, type: CheckerType, symbol: SymbolRef | undefined, at: Node): string {
  const adapter = ctx.adapter
  if (symbol === undefined) {
    // Its base is not read yet (T-P6-65 adds the adapter read): refused even where the base is bound, never widened.
    return `substitution type \`${certain(() => adapter.typeText(type, at))}\` is not mapped: its base type parameter is not read through a binding, and its constraint would widen it`
  }
  const name = adapter.symbolName(symbol)
  const declaration = certain(() => adapter.primaryDeclaration(symbol))
  const owner = declaration === undefined ? undefined : certain(() => adapter.parentOf(declaration))
  const kind = owner === undefined ? undefined : TYPE_PARAMETER_OWNERS.get(owner.kind)
  if (owner === undefined || kind === undefined) return `type parameter \`${name}\` is not bound here`
  const ownerName = (owner as { readonly name?: Node }).name
  if (ownerName !== undefined) return `type parameter \`${name}\` of ${kind} \`${propertyNameOf(adapter, ownerName)}\` is not bound here`
  const source = certain(() => adapter.nodeText(owner)).replace(/\s+/g, " ").trim()
  const quoted = source.length > OWNER_TEXT_LIMIT ? `${source.slice(0, OWNER_TEXT_LIMIT)}…` : source
  return `type parameter \`${name}\` of ${kind} \`${quoted}\` is not bound here`
}

/** A conditional type the checker left deferred (T-P6-15, ADR-EL-001). A conditional whose check type is concrete never
 * reaches here: the checker resolves it to its branch, distributing over a union member by member, and the mapper maps that
 * branch. A deferred one is resolved only by the checker's own instantiation at the monomorphized instance being lowered
 * (`instantiateConditional`); the front end never evaluates one. Otherwise it is refused TSL-E105, naming its check type. */
function mapConditional(ctx: TypeMapContext, type: CheckerType, at: Node, depth: number, nameHint?: string): TsirType | Diagnostic {
  const instantiated = ctx.instantiateConditional?.(type)
  if (instantiated?.k === "ambiguous") {
    return typeDiagnostic(ctx, "TSL-E105", at, `unresolved conditional type: the call sites of this instance resolve it to different types (check type ${checkTypeText(ctx, type, at)})`)
  }
  if (instantiated !== undefined && !ctx.adapter.typeFacts(instantiated.type).has("conditional")) {
    return mapType(ctx, instantiated.type, at, depth + 1, nameHint)
  }
  const deferred = instantiated?.type ?? type
  const alias = certain(() => ctx.adapter.aliasSymbol(deferred))
  const within = alias === undefined ? "" : ` of type alias \`${ctx.adapter.symbolName(alias)}\``
  return typeDiagnostic(ctx, "TSL-E105", at, `unresolved conditional type${within}: deferred on its check type ${checkTypeText(ctx, deferred, at)}`)
}

/** The check type of a conditional, as the checker prints it (`T`), for a refusal's detail. */
function checkTypeText(ctx: TypeMapContext, type: CheckerType, at: Node): string {
  const check = certain(() => ctx.adapter.conditionalCheckType(type))
  return check === undefined ? "(unreadable)" : `\`${certain(() => ctx.adapter.typeText(check, at))}\``
}

function mapUnion(
  ctx: TypeMapContext,
  parts: readonly CheckerType[],
  at: Node,
  depth: number,
  nameHint?: string,
  memberNodes?: readonly Node[],
): TsirType | Diagnostic {
  const rest: CheckerType[] = []
  let none: "undef" | "null" | "both" | undefined
  for (const part of parts) {
    const partFacts = ctx.adapter.typeFacts(part)
    if (partFacts.has("undefined")) none = none === "null" ? "both" : "undef"
    else if (partFacts.has("null")) none = none === "undef" ? "both" : "null"
    else rest.push(part)
  }
  if (rest.length === 0) {
    return none === "undef"
      ? { k: "undef" }
      : none === "null"
        ? { k: "null" }
        : typeDiagnostic(ctx, "TSL-E103", at, "union of only null and undefined")
  }
  if (none === "both") {
    // The option carries ONE absent value (spec 009: `T | undefined` and
    // `T | null` map to `option`; `none` says which). A type holding both
    // would identify them, and `null === undefined` is false (ECMA-262
    // §7.2.14), so `a === undefined` / `a === b` would answer wrongly: refuse.
    return typeDiagnostic(
      ctx,
      "TSL-E123",
      at,
      `${parts.map((p) => ctx.adapter.typeText(p)).join(" | ")}`,
    )
  }
  if (none !== undefined && rest.length === 1) {
    const some = mapType(ctx, rest[0]!, at, depth + 1)
    if (isDiagnostic(some)) return some
    // A type parameter bound to an absent-able type (`T | undefined` with
    // `T = number | null`, `T = null`, `T = void` under `| null`) reaches
    // here as a nested absent value the checker's own union never shows: the
    // Lean `Option` would then hold `null` and `undefined` as `none` and
    // `some none`, and an argument `null` is passed as the outer `none`
    // (`idU<number | null>(null) === undefined` answered true; TSL-E123).
    const inside = absentKinds(some)
    if (inside.size > 0 && [...inside].some((kind) => kind !== none)) {
      return typeDiagnostic(
        ctx,
        "TSL-E123",
        at,
        `${parts.map((p) => ctx.adapter.typeText(p)).join(" | ")}: \`${ctx.adapter.typeText(rest[0]!)}\` itself admits ${[...inside].map((k) => (k === "undef" ? "undefined" : "null")).join(" and ")} beneath the \`${none === "undef" ? "undefined" : "null"}\` absent value (an instantiated type parameter or \`void\`)`,
      )
    }
    return { k: "option", some, none }
  }
  if (none !== undefined) {
    const inner = mapUnion(ctx, rest, at, depth + 1, nameHint)
    if (isDiagnostic(inner)) return inner
    return { k: "option", some: inner, none }
  }

  // T-CHK-26: a union member that is a member literal of a refused enum (the checker flattens
  // `Many | undefined` into the enum's member literals) refuses by kind, like the enum itself. The
  // key is the owning enum's qualified member (`Many.A`), never the bare member name, so a member of
  // an accepted enum that shares its name with a refused enum's member still maps.
  for (const part of rest) {
    if (literalValue(ctx, part) === undefined) continue
    const partSymbol = certain(() => ctx.adapter.typeSymbol(part))
    if (partSymbol === undefined) continue
    const ownerSymbol = certain(() => ctx.adapter.parentSymbol(partSymbol))
    if (ownerSymbol === undefined) continue
    const qualified = `${ctx.adapter.symbolName(ownerSymbol)}.${ctx.adapter.symbolName(partSymbol)}`
    // The key holds the module's top-level enums only (T-P6-66): a member of a namespace's enum `Tones.Level` is not one.
    if (caches(ctx).refusedEnums.has(qualified) && isOwnTopLevel(ctx, ownerSymbol)) {
      return typeDiagnostic(ctx, "TSL-E114", at, `enum member ${qualified}`)
    }
  }

  // T-P6-08: members of two or more distinct `typeof` kinds, all primitive, are a sum discriminated by `typeof`.
  const typeofUnion = mapTypeofUnion(ctx, rest, at, depth)
  if (typeofUnion !== undefined) return typeofUnion

  // T-P6-21: a union of number literal types (`1 | -1 | 0`, the inferred result of a comparator; with `number` among
  // them the checker has already reduced it to `number`) is the number model: every member is a `JsNum` value
  // (ADR-EL-008), and the refinement dropped is what a proof re-derives from the body. Not an enum, so arithmetic on it
  // (`-cmp(a, b)`) keeps its number meaning. A member of a TypeScript `enum` keeps the enum's rules.
  if (rest.every((p) => numberLiteralMember(ctx, p))) return { k: "num" }

  const literals = literalParts(ctx, rest)
  if (literals !== undefined) {
    // `boolean` surfaces as the literal union `true | false` on this
    // checker; exactly that pair is the one non-string literal union with
    // a v0 form.
    if (literals.length === 2 && literals.every((v) => typeof v === "boolean")) {
      return { k: "bool" }
    }
    if (literals.every((v) => typeof v === "string")) {
      // Enums keep the T-P0-05 synthesized name (member-derived): the alias
      // nameHint is reserved for unions, where recursion needs the stable
      // self-ref name.
      // The name is a concatenation, so the identity is decided by the members (T-P2-51): an enum with the same name and
      // other members, or a user declaration of that name, sends this one to its structural name.
      const members = [...literals].sort()
      const membersKey = canonicalJson(members)
      const identity = synthesizedIdentity(
        ctx,
        synthesizedName("Enum", members),
        membersKey,
        (existing) => existing.k === "enum" && canonicalJson(existing.members) === membersKey,
        caches(ctx).reservedNames,
        at,
      )
      if (isDiagnostic(identity)) return identity
      if (!caches(ctx).decls.has(identity.id)) {
        caches(ctx).decls.set(identity.id, { k: "enum", id: identity.id, name: identity.name, members })
      }
      noteDeclSite(ctx, identity.id, at)
      return { k: "ref", decl: identity.id }
    }
    return typeDiagnostic(ctx, "TSL-E103", at, "non-string literal union has no enum form in v0")
  }

  if (rest.every((p) => ctx.adapter.typeFacts(p).has("object"))) {
    return mapDiscriminatedUnion(ctx, rest, at, depth, nameHint, memberNodes)
  }
  const hasObject = rest.some((p) => ctx.adapter.typeFacts(p).has("object"))
  if (rest.some((p) => inexactStringLiteral(ctx, p))) return typeDiagnostic(ctx, "TSL-E103", at, "a member's string literal holds U+FFFD, which the checker also reports for a lone surrogate, and no literal of the source spells it, so its exact UTF-16 code units are unknown")
  const hasLiteral = rest.some((p) => literalValue(ctx, p) !== undefined)
  if (hasObject && hasLiteral) {
    return typeDiagnostic(ctx, "TSL-E117", at, "union mixes literal and object members")
  }
  return typeDiagnostic(
    ctx,
    "TSL-E103",
    at,
    rest.map((p) => ctx.adapter.typeText(p)).join(" | "),
  )
}

/** The `typeof` kind of a union member when it is a primitive or a literal of one (`stringLike` holds template literal
 * and string-mapped types too: they map, or refuse, with their group). A member of a TypeScript `enum` has none: an
 * enum's members map by the enum's own rules (a string enum is one `enum` declaration, a mixed or numeric one is refused
 * `TSL-E114`), which this union must not bypass, even when the refused-enum check above could not read the member's
 * owner (a contained checker panic, T-CHK-04). */
function primitiveKind(ctx: TypeMapContext, part: CheckerType): TypeofTag | undefined {
  const facts = ctx.adapter.typeFacts(part)
  if (facts.has("enum")) return undefined
  if (facts.has("stringLike")) return "string"
  if (facts.has("numberLike")) return "number"
  if (facts.has("bigintLike")) return "bigint"
  if (facts.has("booleanLike")) return "boolean"
  return undefined
}

/** A union (no `null`/`undefined` left in it) whose members are all primitives or literals of them, of at least two
 * distinct `typeof` kinds (`string | number`, `string | boolean`, `"a" | "b" | number`), mapped to a `typeofUnion`
 * declaration (`tsir/0.7`, T-P6-08): one member per kind, each the mapping of that kind's parts alone (the existing
 * rules: `true | false` is `bool`, string literals are an `enum`, a union of number literals has no form and refuses).
 * `undefined` when the union is not of that shape (one kind, or a non-primitive member): the caller's rules apply.
 * Like an enum, it is a synthesized structural declaration of the module, named by its kinds (`StringOrNumber`); the
 * same members are the same declaration. */
function mapTypeofUnion(ctx: TypeMapContext, parts: readonly CheckerType[], at: Node, depth: number): TsirType | Diagnostic | undefined {
  const groups = new Map<TypeofTag, CheckerType[]>()
  for (const part of parts) {
    const kind = primitiveKind(ctx, part)
    if (kind === undefined) return undefined
    const group = groups.get(kind)
    if (group === undefined) groups.set(kind, [part])
    else group.push(part)
  }
  if (groups.size < 2) return undefined
  const members: TsirType[] = []
  for (const tag of TYPEOF_TAGS) {
    const group = groups.get(tag)
    if (group === undefined) continue
    // T-P6-21 maps a union of number literals alone to `number`; as the number member of a union of primitive kinds
    // (`"a" | 1 | 2`, `true | 1 | 2`) it keeps its refusal: that union's number member is `number` or one literal.
    if (tag === "number" && group.length > 1) return typeDiagnostic(ctx, "TSL-E103", at, "non-string literal union has no enum form in v0")
    const member = group.length === 1 ? mapType(ctx, group[0]!, at, depth + 1) : mapUnion(ctx, group, at, depth + 1)
    if (isDiagnostic(member)) return member
    const isEnum = (id: TypeId): boolean => caches(ctx).decls.get(id)?.k === "enum"
    if (typeofTagOfMember(member, isEnum) !== tag) {
      // Defensive (each kind's parts map to that kind by the rules above); no checker read, so no panic site.
      return typeDiagnostic(ctx, "TSL-E103", at, `the ${tag} members of a union of primitive members map to no ${tag} type`)
    }
    members.push(member)
  }
  const key = canonicalJson(members)
  const identity = synthesizedIdentity(
    ctx,
    [...groups.keys()].sort((a, b) => TYPEOF_TAGS.indexOf(a) - TYPEOF_TAGS.indexOf(b)).map(capitalize).join("Or"),
    key,
    (existing) => existing.k === "typeofUnion" && canonicalJson(existing.members) === key,
    caches(ctx).reservedNames,
    at,
  )
  if (isDiagnostic(identity)) return identity
  if (!caches(ctx).decls.has(identity.id)) {
    caches(ctx).decls.set(identity.id, { k: "typeofUnion", id: identity.id, name: identity.name, members })
  }
  noteDeclSite(ctx, identity.id, at)
  return { k: "ref", decl: identity.id }
}

/** The id and name of one variant's record. A union with a declared name (an
 * alias) names its variants after it; an unnamed union's variant is an
 * anonymous record, keyed by its fields (T-CHK-11): `{ kind: "x"; v: number[] }`
 * and `{ kind: "x"; v: string[] }` are two records. A named variant's readable
 * name `<alias><Tag>` is a concatenation (tags `a` and `A`, or `U` + `AB` and
 * `UA` + `B`, spell one name; T-P2-51): it is kept only when it is free, so a
 * collision takes the structural name keyed by the union and the tag. The
 * chosen name is reserved until {@link registerVariantRecords} registers it,
 * so neither a later variant of this union nor a declaration mapped while it
 * is in flight takes it. */
function variantRecordIdentity(
  ctx: TypeMapContext,
  nameHint: string | undefined,
  namedId: TypeId | undefined,
  tagValue: TsirTag,
  fields: readonly TsirField[],
  at: Node,
): { readonly id: TypeId; readonly name: string } | Diagnostic {
  if (nameHint === undefined || namedId === undefined) return anonymousRecordIdentity(ctx, "Record", [variantName(tagValue)], fields, at)
  const identity = synthesizedIdentity(
    ctx,
    `${nameHint}${capitalize(variantName(tagValue))}`,
    canonicalJson({ tag: tagValue, union: nameHint }),
    (existing) => isVariantOf(ctx, namedId, tagValue, existing.id),
    new Set([nameHint, ...caches(ctx).reservedNames]),
    at,
  )
  if (!isDiagnostic(identity)) caches(ctx).reservedNames.add(identity.name)
  return identity
}

/** The id and name of a mapped union: a named union is its alias name; an
 * unnamed one is keyed by its tag field and variant records (their ids are
 * structural), so two unnamed unions over the same tags and different payloads
 * are two declarations. */
function unionIdentity(
  ctx: TypeMapContext,
  nameHint: string | undefined,
  name: string,
  tagField: string,
  variants: readonly TsirVariant[],
  at: Node,
): { readonly id: TypeId; readonly name: string } | Diagnostic {
  const finalName = nameHint === undefined ? structuralName(name, canonicalJson({ tagField, variants })) : name
  const id = declIdOrRefusal(ctx, ctx.sourceFile, finalName, at)
  if (isDiagnostic(id)) return id
  if (nameHint === undefined) {
    const existing = caches(ctx).decls.get(id)
    if (existing !== undefined && !(existing.k === "union" && canonicalJson({ tagField: existing.tagField, variants: existing.variants }) === canonicalJson({ tagField, variants }))) {
      return typeDiagnostic(ctx, "TSL-E108", at, `${finalName}: two different structural types have the same identity digest`)
    }
  }
  return { id, name: finalName }
}

function mapDiscriminatedUnion(
  ctx: TypeMapContext,
  members: readonly CheckerType[],
  at: Node,
  depth: number,
  nameHint?: string,
  memberNodes?: readonly Node[],
): TsirType | Diagnostic {
  if (members.length === 0) {
    return typeDiagnostic(ctx, "TSL-E103", at, "union without members")
  }
  const discriminant = discriminantCandidates(ctx, members)
  for (const tagField of discriminant.candidates) {
    // Pass 1 — tag scan only: every member must carry a unique literal tag of
    // one kind (all strings or all booleans, T-P6-14). Knowing the union is discriminable BEFORE mapping fields
    // lets the union's own name pre-register, so a member field that
    // references the union itself (Matcher.matcher, Predicate.predicates)
    // maps to the self ref instead of re-expanding (T-P1-15). The checker
    // prints the alias name for such a field's type
    // (typeToString(matcher) === "Matcher"), which is the discriminator;
    // the equality drives the ref, so nothing type-derived reaches the
    // output.
    const tagValues: TsirTag[] = []
    for (const member of members) {
      const props = certain(() => ctx.adapter.properties(member))
      const tagSymbol = props.find((p) => ctx.adapter.symbolName(p) === tagField)
      let tagValue: TsirTag | undefined
      if (tagSymbol !== undefined) tagValue = tagOfSymbol(ctx, tagSymbol)
      if (tagValue === undefined) {
        // Schema-wrapper members hide the tag from the property table: read
        // it from the declaration text (T-P1-17).
        const memberNode: Node | undefined = memberNodes?.[members.indexOf(member)]
        const memberName = memberNode === undefined ? undefined : certain(() => ctx.adapter.nodeText(memberNode)).trim()
        const shape = memberName === undefined ? undefined : schemaMemberShape(ctx, member, tagField, at, depth + 1, memberName)
        tagValue = shape?.tag
      }
      if (tagValue === undefined || tagValues.includes(tagValue) || (tagValues.length > 0 && typeof tagValues[0] !== typeof tagValue)) {
        tagValues.length = 0
        break
      }
      tagValues.push(tagValue)
    }
    if (tagValues.length === 0) continue

    const name = nameHint ?? synthesizedName("Union", tagValues.map(variantName))
    // A NAMED union (an alias) has its declaration name, hence its id, before
    // its members map (a member field refers back to it). An unnamed union has
    // no self reference: its identity is its tag field and variant records, so
    // its id is decided once they are mapped (T-CHK-11).
    const namedId = nameHint === undefined ? undefined : declIdOrRefusal(ctx, ctx.sourceFile, name, at)
    if (namedId !== undefined && isDiagnostic(namedId)) return namedId
    // Transaction (T-P0-29): members of a mutually recursive group register
    // and may finish while this union is in flight, holding refs to it. If
    // the union then fails to map, none of that may survive.
    const preRegistration = checkpointTypeMap(ctx)
    if (namedId !== undefined) caches(ctx).ids.set(name, namedId)

    // Pass 2 — fields, with the self ref already registered. A member whose
    // checker property table hides its fields (schema wrappers) falls back
    // to its declaration TEXT via schemaMemberShape (T-P1-17).
    const variants: TsirVariant[] = []
    const tags: TsirTag[] = []
    const memberDecls: TsirTypeDecl[] = []
    // A variant record's site is its member's type node when the union was mapped from its syntax and the nodes align
    // with the members (an alias target `{ ... } | { ... }`), else the union's own site (T-P0-27).
    const memberSites: Node[] = []
    const alignedNodes = memberNodes !== undefined && memberNodes.length === members.length ? memberNodes : undefined
    let usable = true
    // The first member field that failed to map: the union IS discriminated
    // by `tagField`, so its refusal is that field's, not "no tag".
    let memberFailure: Diagnostic | undefined
    for (const [memberIndex, member] of members.entries()) {
      let fields: TsirField[] = []
      let memberTag: TsirTag | undefined
      const checkerProps = certain(() => ctx.adapter.properties(member))
      const checkerTagSymbol = checkerProps.find((p) => ctx.adapter.symbolName(p) === tagField)
      if (checkerTagSymbol !== undefined) memberTag = tagOfSymbol(ctx, checkerTagSymbol)
      if (memberTag === undefined) {
        const memberNode: Node | undefined = memberNodes?.[members.indexOf(member)]
        const memberName = memberNode === undefined ? undefined : certain(() => ctx.adapter.nodeText(memberNode)).trim()
        const schemaShape = memberName === undefined ? undefined : schemaMemberShape(ctx, member, tagField, at, depth + 1, memberName)
        if (schemaShape !== undefined) {
          memberTag = schemaShape.tag
          fields = [...schemaShape.fields]
        }
      }
      if (memberTag === undefined || tags.includes(memberTag) || (tags.length > 0 && typeof tags[0] !== typeof memberTag)) {
        usable = false
        break
      }
      if (fields.length === 0) {
        // A tagged data class member contributes its declared data fields
        // only (EL-COMP-011 §6; the Error/Pipeable members are not data).
        const data = dataClassOfType(ctx.adapter, member)
        for (const prop of checkerProps) {
          if (ctx.adapter.symbolName(prop) === tagField) continue
          if (data !== undefined && !data.fields.has(ctx.adapter.symbolName(prop))) continue
          const fieldName = exactPropertyName(ctx.adapter, ctx, prop)
          if (fieldName === undefined) {
            // Through the transaction below: the union's pre-registered name
            // must not survive its refusal.
            usable = false
            memberFailure = inexactNameRefusal(ctx, at, `union ${name}: `)
            break
          }
          const propType = certain(() => ctx.adapter.typeOfSymbol(prop))
          if (propType === undefined) {
            usable = false
            break
          }
          if (namedId !== undefined && certain(() => ctx.adapter.typeText(propType)) === nameHint) {
            fields.push({ name: fieldName, type: { k: "ref", decl: namedId }, optional: ctx.adapter.symbolFacts(prop).has("optional") })
            continue
          }
          const mapped = mapPropertyField(ctx, propertyShape(ctx.adapter, prop), propType, at, depth + 1, passthroughField(ctx, prop))
          if (isDiagnostic(mapped)) {
            usable = false
            memberFailure = { ...mapped, message: `union ${name} is refused, member ${memberTag}, field ${fieldName}: ${mapped.message}` }
            break
          }
          fields.push({ name: fieldName, type: mapped, optional: ctx.adapter.symbolFacts(prop).has("optional") })
        }
      }
      if (!usable) break
      const tagValue = memberTag
      const variantRecord = variantRecordIdentity(ctx, nameHint, namedId, tagValue, fields, at)
      if (isDiagnostic(variantRecord)) {
        rollbackTypeMap(ctx, preRegistration)
        return variantRecord
      }
      const { id: recordId, name: recordName } = variantRecord
      variants.push({ tag: tagValue, record: recordId })
      tags.push(tagValue)
      memberDecls.push({ k: "record", id: recordId, name: recordName, fields, exact: true })
      memberSites.push(alignedNodes?.[memberIndex] ?? at)
    }
    if (usable && variants.length > 0) {
      // An unnamed union with exactly the variants of ONE collected named
      // union (`Policy | undefined` flattens to its members, an array literal
      // of variants infers their union) is that union: a second same-shape
      // inductive would be a different Lean type.
      if (nameHint === undefined) {
        const named = namedUnionOf(ctx, tagField, variants, memberDecls, members)
        if (named !== undefined) {
          rollbackTypeMap(ctx, preRegistration)
          // Its members are that union's members from now on (T-P2-82): a value of the inline union narrowed to one is
          // the named union's variant, not that of an earlier union of the same member shape.
          registerMemberUnion(ctx, members, named)
          const ref: TsirType = { k: "ref", decl: named }
          // A synthesized union met again (the same unnamed union at a second site) is noted here as at its first
          // mapping, its variant records with it; a named union keeps its statement and its records their member nodes
          // (T-P0-27). An unnamed union has no member nodes (only an alias target passes them, under its name), so `at`
          // is every site of this mapping.
          noteReusedSites(ctx, ref, at)
          return ref
        }
      }
      const identity = unionIdentity(ctx, nameHint, name, tagField, variants, at)
      if (isDiagnostic(identity)) {
        rollbackTypeMap(ctx, preRegistration)
        return identity
      }
      const taken = registerVariantRecords(ctx, namedId, variants, memberDecls, at, memberSites)
      if (taken !== undefined) {
        rollbackTypeMap(ctx, preRegistration)
        return taken
      }
      caches(ctx).ids.set(identity.name, identity.id)
      declareType(ctx, { k: "union", id: identity.id, name: identity.name, tagField, variants }, at)
      registerMemberUnion(ctx, members, identity.id)
      return { k: "ref", decl: identity.id }
    }
    // Not mappable after all: undo the pre-registration and everything
    // registered while it was in flight, so a later tag field attempt (or a
    // later reference) starts clean.
    rollbackTypeMap(ctx, preRegistration)
    if (memberFailure !== undefined) return memberFailure
  }
  const inexactTag = members.some((m) => certain(() => ctx.adapter.properties(m)).some((p) => {
    if (!discriminant.candidates.includes(ctx.adapter.symbolName(p))) return false
    const t = certain(() => ctx.adapter.typeOfSymbol(p))
    return t !== undefined && inexactStringLiteral(ctx, t)
  }))
  if (inexactTag) {
    return typeDiagnostic(ctx, "TSL-E103", at, "a tag property's string literal holds U+FFFD, which the checker also reports for a lone surrogate, and no literal of the source spells it, so its exact UTF-16 code units are unknown")
  }
  const failing = discriminant.failures.map((f) => `\`${f.name}\` ${f.why}`).join("; ")
  return typeDiagnostic(
    ctx,
    "TSL-E103",
    at,
    `no common literal tag property (a property every member declares with a string or boolean literal type, distinct per member)${failing === "" ? "" : ` — ${failing}`}`,
  )
}

/** The literal a union member declares for the property `symbol`, when it is a tag: a string literal (exact) or a
 * boolean literal (T-P6-14). Number literals are no tag: the TSIR union form carries strings and booleans. */
function tagOfSymbol(ctx: TypeMapContext, symbol: SymbolRef): TsirTag | undefined {
  if (ctx.adapter.symbolFacts(symbol).has("optional")) return undefined
  const type = certain(() => ctx.adapter.typeOfSymbol(symbol))
  const literal = type === undefined ? undefined : literalValue(ctx, type)
  return typeof literal === "string" || typeof literal === "boolean" ? literal : undefined
}

/** The discriminant rule of a union of object members (T-P6-14, ADR-EL-001): TypeScript narrows on ANY property that
 * every member declares with a unit literal type, distinct per member. The candidates are tried in a stable order: the
 * three conventional names first (`_tag`, `kind`, `type`: a union they already discriminated keeps its form, and a schema
 * wrapper member, whose property table hides its fields, is read from its declaration text for them), then every other
 * qualifying property by name (code-unit order). `failures` names each property every member declares, as a literal in
 * at least one, that is no discriminant, with the reason: the refusal's detail when no candidate maps. */
function discriminantCandidates(
  ctx: TypeMapContext,
  members: readonly CheckerType[],
): { readonly candidates: readonly string[]; readonly failures: readonly { readonly name: string; readonly why: string }[] } {
  const conventional = ["_tag", "kind", "type"]
  const tables = members.map((m) => new Map(certain(() => ctx.adapter.properties(m)).map((p) => [ctx.adapter.symbolName(p), p] as const)))
  const common = [...(tables[0]?.keys() ?? [])].filter((name) => tables.every((t) => t.has(name))).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const qualifying: string[] = []
  const failures: { name: string; why: string }[] = []
  for (const name of common) {
    const symbols = tables.map((t) => t.get(name)!)
    const tags = symbols.map((p) => tagOfSymbol(ctx, p))
    const literals = symbols.map((p) => {
      const type = certain(() => ctx.adapter.typeOfSymbol(p))
      return type === undefined ? undefined : literalValue(ctx, type)
    })
    let why: string | undefined
    if (symbols.some((p) => ctx.adapter.symbolFacts(p).has("optional"))) why = "is optional in a member"
    else if (tags.some((t) => t === undefined)) {
      why = literals.every((l) => l !== undefined) ? "is a number literal in a member, and a tag is a string or boolean literal" : "is not a literal type in every member"
    }
    else if (new Set(tags.map((t) => typeof t)).size > 1) why = "is a string literal in one member and a boolean literal in another"
    else {
      const repeated = tags.find((t, i) => tags.indexOf(t) !== i)
      if (repeated !== undefined) why = `has the value ${JSON.stringify(repeated)} in two members`
    }
    if (why === undefined) qualifying.push(name)
    else if (literals.some((l) => l !== undefined)) failures.push({ name, why })
  }
  return { candidates: [...conventional, ...qualifying.filter((name) => !conventional.includes(name))], failures }
}

function mapIntersection(
  ctx: TypeMapContext,
  members: readonly CheckerType[],
  at: Node,
  depth: number,
): TsirType | Diagnostic {
  if (members.some((m) => !ctx.adapter.typeFacts(m).has("object"))) {
    return typeDiagnostic(ctx, "TSL-E108", at, "intersection with a non-object member")
  }
  // A member that carries a call or construct signature would be merged by its properties alone, the signature dropped (T-CHK-29).
  for (const member of members) {
    const refusal = callableObjectRefusal(ctx, callableShape(ctx, member, true), at, "an intersection member")
    if (refusal !== undefined) return refusal
  }
  // The checker refuses synthesized intersection handles ("empty type
  // handle"), so members are merged field-by-field: a property is optional
  // only when optional in every member, and conflicting member types refuse.
  const merged = new Map<string, TsirField>()
  for (const member of members) {
    for (const prop of certain(() => ctx.adapter.properties(member))) {
      const fieldName = exactPropertyName(ctx.adapter, ctx, prop)
      if (fieldName === undefined) return inexactNameRefusal(ctx, at, "")
      const propType = certain(() => ctx.adapter.typeOfSymbol(prop))
      if (propType === undefined) {
        return typeDiagnostic(ctx, "TSL-E116", at, `no type found for property ${fieldName}`)
      }
      const mapped = mapPropertyField(ctx, propertyShape(ctx.adapter, prop), propType, at, depth + 1, passthroughField(ctx, prop))
      const optional = ctx.adapter.symbolFacts(prop).has("optional")
      const existing = merged.get(fieldName)
      if (existing === undefined) {
        if (isDiagnostic(mapped)) return mapped
        merged.set(fieldName, { name: fieldName, type: mapped, optional })
        continue
      }
      if (isDiagnostic(mapped)) return mapped
      if (JSON.stringify(existing.type) !== JSON.stringify(mapped)) {
        return typeDiagnostic(ctx, "TSL-E108", at, `conflicting types for property ${fieldName}`)
      }
      merged.set(fieldName, { name: fieldName, type: mapped, optional: existing.optional && optional })
    }
  }
  if (merged.size === 0) {
    return typeDiagnostic(ctx, "TSL-E108", at, "intersection has no mergeable properties")
  }
  const fields = [...merged.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const registered = registerAnonymousRecord(ctx, "Merged", fields.map((f) => f.name), fields, at)
  if (isDiagnostic(registered)) return registered
  return { k: "ref", decl: registered.id }
}

/** The refusal's phrase for the kind of the first offending tuple member (`required` is never refused). */
const TUPLE_MEMBER_PHRASE: Readonly<Record<TupleElementKind, string>> = {
  required: "a required",
  optional: "an optional",
  rest: "a rest",
  variadic: "a variadic",
}

function mapTuple(
  ctx: TypeMapContext,
  type: CheckerType,
  at: Node,
  depth: number,
): TsirType | Diagnostic {
  const args = typeArgumentsOf(ctx, type)
  if (args === undefined || args.length === 0) {
    return typeDiagnostic(ctx, "TSL-E115", at, "tuple without element types")
  }
  // The adapter decodes the element kinds from `ElementFlags` (required, optional,
  // rest, variadic). Only a fixed tuple (every member required) is admitted; the
  // first offending member is refused by kind and index. Kinds that cannot be read
  // are a refusal, never a guess: an unaudited reading is not admitted (T-P0-67).
  const kinds = certain(() => ctx.adapter.tupleElements(type))
  if (kinds === undefined) {
    return typeDiagnostic(ctx, "TSL-E115", at, "tuple whose member kinds cannot be read")
  }
  const offending = kinds.findIndex((element) => element.kind !== "required")
  if (offending >= 0) {
    const kind = kinds[offending]!.kind
    return typeDiagnostic(ctx, "TSL-E115", at, `tuple with ${TUPLE_MEMBER_PHRASE[kind]} member (member index ${offending})`)
  }
  const elems: TsirType[] = []
  for (let i = 0; i < args.length; i += 1) {
    const mapped = mapType(ctx, args[i]!, at, depth + 1)
    if (isDiagnostic(mapped)) return mapped
    elems.push(mapped)
  }
  return { k: "tuple", elems, readonly: false }
}

/** Whether a type named `RegExp` is the ES library's interface (every declaration of its symbol is in a lib file), not a
 * user type of the same name. */
function isEsLibRegExp(ctx: TypeMapContext, type: CheckerType): boolean {
  const regExpSymbol = certain(() => ctx.adapter.typeSymbol(type))
  const paths = regExpSymbol === undefined ? [] : ctx.adapter.declarationPaths(regExpSymbol)
  return paths.length > 0 && paths.every(isEsLibraryPath)
}

function libTypeFor(
  ctx: TypeMapContext,
  type: CheckerType,
  at: Node,
  properties: readonly unknown[],
  indexCount: number,
): TsirType | undefined {
  // Library types map to `lib` only when the handle is a NAMED reference
  // type (an Effect class or interface). An anonymous struct carrying real
  // properties or index signatures — e.g. the instance behind
  // `typeof Schema.Struct({...}).Type` — falls through to the record
  // construction in mapObject instead.
  //
  // A member-less object type here (the anonymous `{}` of
  // `Object.keys(o: {})`, whose checker symbol is `__type`; a member-less
  // library interface such as `Handle<T> {}`) has no library model: the
  // model id is spelled in the type-only `lib:ts/<name>#type` namespace
  // (that of `lib:ts/never#type`, which `builtinRef` does not parse), since
  // `LibModelId` requires `lib:<module>/<path>#<export>` and a symbol name
  // alone was rejected by the TSIR decoder, ending `ts-lean extract` in an
  // uncaught SchemaError (T-P0-72). It stays a `lib` type, a value the
  // model cannot see into: the translator gives it `TsLean.TslValue`, and
  // the call-flow relation (`reachesRecord`) counts it as one that may
  // hold a record, as before; only the spelling of the id changed.
  if (properties.length > 0 || indexCount > 0) return undefined
  const targetName = certain(() => ctx.adapter.referenceName(type))
  if (targetName === undefined) return undefined
  const args = typeArgumentsOf(ctx, type) ?? []
  const mappedArgs: TsirType[] = []
  for (const arg of args) {
    const mapped = mapType(ctx, arg, at, 0)
    if (isDiagnostic(mapped)) return undefined
    mappedArgs.push(mapped)
  }
  return { k: "lib", model: `lib:ts/${targetName}#type`, args: mappedArgs }
}

function mapObject(
  ctx: TypeMapContext,
  type: CheckerType,
  at: Node,
  depth: number,
): TsirType | Diagnostic {
  const refName = certain(() => ctx.adapter.referenceName(type))
  // The ES `RegExp` (T-P6-07): the modelled regular-expression value (`TsLean.RegExp`), by the lib interface's name and
  // origin, never by an alias's spelling. A literal is its only producer; the members the model runs are call forms.
  if (refName === "RegExp" && isEsLibRegExp(ctx, type)) return REGEXP_VALUE_TYPE
  if (refName === "Map" || refName === "ReadonlyMap") {
    const args = typeArgumentsOf(ctx, type)
    if (args === undefined || args.length !== 2) {
      return typeDiagnostic(ctx, "TSL-E112", at, "Map without exactly two type arguments")
    }
    const key = mapType(ctx, args[0]!, at, depth + 1)
    if (isDiagnostic(key)) return key
    if (!isMapKey(key)) {
      return typeDiagnostic(ctx, "TSL-E113", at, `map key type ${ctx.adapter.typeText(args[0]!)}`)
    }
    const value = mapType(ctx, args[1]!, at, depth + 1)
    if (isDiagnostic(value)) return value
    return { k: "map", key, value }
  }
  if (refName === "Set" || refName === "ReadonlySet") {
    const args = typeArgumentsOf(ctx, type)
    if (args === undefined || args.length !== 1) {
      return typeDiagnostic(ctx, "TSL-E112", at, "Set without exactly one element type")
    }
    const elem = mapType(ctx, args[0]!, at, depth + 1)
    if (isDiagnostic(elem)) return elem
    return { k: "set", elem }
  }
  if (refName === "Record") {
    const args = typeArgumentsOf(ctx, type)
    if (args === undefined || args.length !== 2) {
      return typeDiagnostic(ctx, "TSL-E112", at, "Record without exactly two type arguments")
    }
    const key = mapType(ctx, args[0]!, at, depth + 1)
    if (isDiagnostic(key)) return key
    if (!isMapKey(key)) {
      return typeDiagnostic(ctx, "TSL-E113", at, `Record key type ${ctx.adapter.typeText(args[0]!)}`)
    }
    const value = mapType(ctx, args[1]!, at, depth + 1)
    if (isDiagnostic(value)) return value
    return { k: "map", key, value }
  }

  // An unresolved mapped-type reference carries no properties, no index
  // signature and no supported generic shape (the `mapped` type fact is set):
  // refuse. A checker-typed `Record<string, V>` (a field, a parameter, a
  // result; `Readonly<…>` of one) is an instantiated mapped type with no
  // properties but one string index signature: it maps below through that
  // signature to the same `map` its alias declaration maps to from syntax
  // (T-P2-25).
  if (
    ctx.adapter.typeFacts(type).has("mapped") &&
    certain(() => ctx.adapter.properties(type)).length === 0 &&
    certain(() => ctx.adapter.indexInfos(type)).length === 0
  ) {
    return typeDiagnostic(ctx, "TSL-E106", at, "unresolved mapped type")
  }
  // A plain function type (`(a: T) => R`: one call signature, nothing else) maps through `mapSignature`; any other object type
  // that carries a call or construct signature is refused by kind (T-CHK-29), never mapped to a record or a function that drops a part.
  // A declared interface is read as a record wherever it is mapped: one of this module was refused at collection (pass 1) and
  // re-refuses through the name cache above; one declared in another module reaches here unregistered and is refused the same way.
  const interfaceName = declaredInterfaceName(ctx, type)
  const callable = callableShape(ctx, type, interfaceName !== undefined)
  if (callable.plainCall !== undefined) return mapSignature(ctx, callable.plainCall, at, depth)
  const callableRefusal = callableObjectRefusal(ctx, callable, at, interfaceName === undefined ? "an object type" : `interface ${interfaceName}`)
  if (callableRefusal !== undefined) return callableRefusal

  let indexInfos = certain(() => ctx.adapter.indexInfos(type))
  let properties = certain(() => ctx.adapter.properties(type))
  // An imported tagged data class instance (EL-COMP-011 §6, T-P5-02): only its
  // declared data fields are the record (its own module registered the class
  // by name; here it maps like the equivalent anonymous record).
  const dataClass = dataClassOfType(ctx.adapter, type)
  if (dataClass !== undefined) {
    properties = properties.filter((p) => dataClass.fields.has(ctx.adapter.symbolName(p)))
    indexInfos = []
  }

  // Property relations on anonymous object handles can come back empty when
  // the handle was acquired through a schema or wrapper path; the widened
  // (non-nullable) view carries them and is a different object, so the
  // single rescue pass cannot loop.
  if (properties.length === 0 && indexInfos.length === 0) {
    const widened = certain(() => ctx.adapter.nonNullable(type))
    if (widened !== undefined && ctx.adapter.typeId(widened) !== ctx.adapter.typeId(type)) {
      const widenedProps = certain(() => ctx.adapter.properties(widened))
      if (widenedProps.length > 0 || certain(() => ctx.adapter.indexInfos(widened)).length > 0) {
        return mapType(ctx, widened, at, depth)
      }
    }
  }

  const lib = dataClass === undefined ? libTypeFor(ctx, type, at, properties, indexInfos.length) : undefined
  if (lib !== undefined) return lib

  if (indexInfos.length > 0) {
    if (properties.length > 0 || indexInfos.length > 1) {
      return typeDiagnostic(ctx, "TSL-E104", at, "index signature mixed with properties")
    }
    const info = indexInfos[0]!
    if (info.key !== "string") {
      return typeDiagnostic(ctx, "TSL-E104", at, "numeric index signature")
    }
    // A non-numeric key is not necessarily `string`: `symbol` (`Record<symbol, V>`, `{ [k: symbol]: V }`) and a string
    // mapping (`Record<Uppercase<string>, V>`) also land here. The key type maps exactly as the `Record` branch above maps
    // the alias spelling's key: `symbol` is TSL-E102, a string mapping TSL-E110, a template literal `str` (T-P0-74), so
    // a checker-typed Record and an index signature never model a key the alias declaration refuses (T-P2-25).
    const key = mapType(ctx, info.keyType, at, depth + 1)
    if (isDiagnostic(key)) return key
    // Defensive: every key that maps is `str` today (`number` is refused above, a union key is one signature per member).
    if (!isMapKey(key)) return typeDiagnostic(ctx, "TSL-E113", at, "index signature key outside the map key types")
    const value = mapType(ctx, info.value, at, depth + 1)
    if (isDiagnostic(value)) return value
    return { k: "map", key, value }
  }

  // An object type expanded in place that mentions itself has no declaration
  // to refer to (a generic or anonymous recursive type: named non-generic
  // declarations resolve to a `ref` before reaching here). Expanding it
  // would only stop at the depth bound, exponentially late, so it refuses at
  // the first re-entry (T-P0-29). An instantiation of a generic interface is the exception (T-P0-31): the instantiation
  // itself becomes the declaration (`genericInstanceDeclaration`), so its re-entry is a `ref` to it.
  const expanding = caches(ctx).expanding
  const handleId = ctx.adapter.typeId(type)
  const instance = genericInstance(ctx, type)
  if (instance !== undefined) {
    const registered = caches(ctx).instances.get(handleId)
    if (registered !== undefined) {
      const ref: TsirType = { k: "ref", decl: registered }
      noteReusedSites(ctx, ref, at)
      return ref
    }
  }
  if (expanding.has(handleId)) {
    if (instance !== undefined) {
      const chosen = caches(ctx).recursiveInstances.get(handleId) ?? genericInstanceId(ctx, instance, at, depth)
      if (isDiagnostic(chosen)) return chosen
      caches(ctx).recursiveInstances.set(handleId, chosen)
      return { k: "ref", decl: chosen }
    }
    return typeDiagnostic(
      ctx,
      "TSL-E118",
      at,
      `recursive type ${ctx.adapter.typeText(type)} has no non-generic declaration to refer to`,
    )
  }
  if (instance !== undefined) {
    const polymorphic = polymorphicRecursion(ctx, instance, at)
    if (polymorphic !== undefined) return polymorphic
  }
  expanding.add(handleId)
  if (instance !== undefined) caches(ctx).expandingInstances.set(handleId, instance)
  // A plain record (no generic instance, no data class) may hold the `unknown` carrier in a field (T-P0-79, T-P0-46,
  // `mapPropertyField`).
  const unknownField = instance === undefined && dataClass === undefined
  const fields: TsirField[] = []
  let recursive: TypeId | undefined
  try {
    for (const prop of properties) {
      if (isRealmMember(ctx.adapter, prop)) {
        return refuse("TSL-E310", at, ctx.sourceFile, accessorRefusal(ctx.adapter.typeText(type), ctx.adapter.symbolName(prop)), ctx.repoRoot)
      }
      const fieldName = exactPropertyName(ctx.adapter, ctx, prop)
      if (fieldName === undefined) return inexactNameRefusal(ctx, at, "")
      const propType = certain(() => ctx.adapter.typeOfSymbol(prop))
      if (propType === undefined) {
        return typeDiagnostic(ctx, "TSL-E116", at, `no type found for property ${fieldName}`)
      }
      const mapped = mapPropertyField(ctx, propertyShape(ctx.adapter, prop), propType, at, depth + 1, unknownField && passthroughField(ctx, prop))
      if (isDiagnostic(mapped)) return mapped
      fields.push({ name: fieldName, type: mapped, optional: ctx.adapter.symbolFacts(prop).has("optional") })
    }
  } finally {
    expanding.delete(handleId)
    if (instance !== undefined) {
      caches(ctx).expandingInstances.delete(handleId)
      recursive = caches(ctx).recursiveInstances.get(handleId)
      caches(ctx).recursiveInstances.delete(handleId)
    }
  }
  if (recursive !== undefined) {
    const declared = genericInstanceDeclaration(ctx, recursive, fields, at)
    if (isDiagnostic(declared)) return declared
    caches(ctx).instances.set(handleId, recursive)
    return { k: "ref", decl: recursive }
  }
  const key = memberKey(ctx, type)
  const ownUnions = key === undefined ? undefined : caches(ctx).memberUnions.get(key)
  if (instance !== undefined) {
    const named = namedInstanceRecord(ctx, instance, fields, at, depth, ownUnions)
    if (named !== undefined) {
      if (isDiagnostic(named)) return named
      caches(ctx).instances.set(handleId, named)
      return { k: "ref", decl: named }
    }
  }
  const record = objectRecordOf(ctx, fields, at, ownUnions)
  if (isDiagnostic(record)) return record
  if (dataClass !== undefined) registerDataClassRecord(ctx, record, dataClass)
  return { k: "ref", decl: record }
}

/** The record an anonymous object type of these mapped fields denotes. The one
 * identity rule of both paths that map an object: the checker path
 * (`mapObjectType`) and the Schema declaration-text path (a `Schema.Struct` or
 * `Schema.TaggedStruct` const used as a field, `mapSchemaTypeText`), so a
 * nested schema record is the same declaration whichever path reaches it and
 * `namedUnionOf` recognizes a text-mapped alias where a function narrows it
 * (T-P2-62). */
function objectRecordOf(ctx: TypeMapContext, fields: readonly TsirField[], at: Node, ownUnions?: readonly TypeId[]): TypeId | Diagnostic {
  // An object type whose tag literal names a variant of a collected union
  // and whose other fields are exactly that variant's is the VARIANT (a
  // narrowed `p` in `if (p._tag === "Rules")`, or the literal
  // `{ _tag: "Rules", rules }` built against the union): it refs the
  // variant's record, not a second anonymous record of the same shape
  // (T-P0-29). The tag itself is the union's constructor, not a field.
  // A union declared LATER than the alias being mapped is asked too
  // (T-P2-77): the checker path maps the same object after every alias is
  // collected, so the identity must not depend on the declaration order.
  // A member of a collected union (a value of that union narrowed to it) is
  // asked of its OWN union first (`ownUnions`, T-P2-82): a union declared
  // earlier with a member of the same shape must not take it.
  const variant = variantRecordOf(ctx, fields, ownUnions) ?? pendingVariantRecordOf(ctx, fields)
  if (variant !== undefined) return variant
  // An anonymous object type with exactly the fields of ONE collected
  // interface is that interface (`{ condition, effect }` built against
  // `Rule`): TypeScript compares records by shape, and a recursive or
  // union-carrying record is a distinct nominal Lean type, so the literal
  // must not become a second same-shape declaration. Two interfaces of one
  // shape are ambiguous and left to the structural shapes (T-P2-09-F4).
  const named = namedRecordOf(ctx, fields)
  if (named !== undefined) return named
  const registered = registerAnonymousRecord(ctx, "Record", fields.map((f) => f.name).sort(), fields, at)
  return isDiagnostic(registered) ? registered : registered.id
}

/** Structural type equality for shape matching. `readonly` is not part of a
 * TypeScript type's identity for assignability (a `T[]` flows into a
 * `ReadonlyArray<T>` and back through a read), and Lean's `List` is the same
 * carrier either way, so it is ignored (as in the translator's shapes). */
const sameType = (a: TsirType, b: TsirType): boolean => shapeKey(a) === shapeKey(b)
const shapeKey = (type: TsirType): string => JSON.stringify(type, (key, value) => (key === "readonly" ? undefined : value))

/** A record's fields as one key: name, optionality and `shapeKey` of each, in name order. Two field lists with unique
 * names have the same signature exactly when each field of one has a field of the other of the same name, optionality
 * and `sameType` (what `namedRecordOf` matches), so the signature selects its candidates. */
function fieldSignature(fields: readonly TsirField[]): string {
  const keyed = fields.map((f) => [f.name, f.optional, shapeKey(f.type)] as const)
  keyed.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return JSON.stringify(keyed)
}

/** The collected NAMED union (a registered alias) whose tag field, tags and
 * variant fields equal these. Of several, the one union that has one of these
 * member type literals as its own member (`memberUnions`, T-P2-82): `Q | undefined`
 * flattens to `Q`'s own members, so it is `Q` even beside a union `P` of the
 * same variants. Members of both (or of neither) leave it ambiguous. */
function namedUnionOf(
  ctx: TypeMapContext,
  tagField: string,
  variants: readonly TsirVariant[],
  memberDecls: readonly TsirTypeDecl[],
  members: readonly CheckerType[],
): TypeId | undefined {
  const matches: TypeId[] = []
  const wanted = new Map<TsirTag, readonly TsirField[]>()
  for (const [i, variant] of variants.entries()) {
    const record = memberDecls[i]
    if (record === undefined || record.k !== "record") return undefined
    wanted.set(variant.tag, record.fields)
  }
  for (const decl of caches(ctx).unions()) {
    if (decl.k !== "union" || !caches(ctx).isNamed(decl.id) || decl.tagField !== tagField || decl.variants.length < variants.length) continue
    // Every wanted variant is one of the named union's (a union NARROWED by
    // control flow, `Policy` minus the tags already tested, is still a
    // `Policy` value: same Lean type, fewer possible constructors).
    const covered = [...wanted].every(([tag, fields]) => {
      const own = decl.variants.find((v) => v.tag === tag)
      const record = own === undefined ? undefined : caches(ctx).decls.get(own.record)
      if (record === undefined || record.k !== "record" || record.fields.length !== fields.length) return false
      return record.fields.every((f) => {
        const given = fields.find((g) => g.name === f.name)
        return given !== undefined && given.optional === f.optional && sameType(given.type, f.type)
      })
    })
    if (covered) matches.push(decl.id)
  }
  if (matches.length <= 1) return matches[0]
  const own = matches.filter((union) => members.some((member) => {
    const key = memberKey(ctx, member)
    return key !== undefined && caches(ctx).memberUnions.get(key)?.includes(union) === true
  }))
  return own.length === 1 ? own[0] : undefined
}

/** The one collected interface whose record has exactly these fields (names,
 * optionality, types), or undefined when none or several do. */
function namedRecordOf(ctx: TypeMapContext, fields: readonly TsirField[]): TypeId | undefined {
  if (fields.length === 0) return undefined
  const matches: TypeId[] = []
  // Only a record of the same field signature can match (the index of `decls` by signature, T-CHK-45); the check below
  // is the definition, kept as it was.
  for (const decl of caches(ctx).recordsShaped(fieldSignature(fields))) {
    if (decl.k !== "record" || !caches(ctx).isNamed(decl.id) || decl.fields.length !== fields.length) continue
    const same = decl.fields.every((own) => {
      const given = fields.find((f) => f.name === own.name)
      return given !== undefined && given.optional === own.optional && sameType(given.type, own.type)
    })
    if (same) matches.push(decl.id)
    // A second match already makes the answer "ambiguous" (T-CHK-45: N same-shape interfaces are N candidates).
    if (matches.length > 1) return undefined
  }
  return matches.length === 1 ? matches[0] : undefined
}

/** The variant record of a collected union that these mapped fields denote:
 * a literal field (string or boolean) named like the union's tag field selects the
 * variant, and the remaining fields must be the variant record's own (same
 * names, optionality and types). Undefined when no union claims them. */
function variantRecordOf(ctx: TypeMapContext, fields: readonly TsirField[], ownUnions?: readonly TypeId[]): TypeId | undefined {
  // The fields' own unions first (T-P2-82): the unions whose member type literal they were mapped from. Only when none of
  // them claims the fields (an instantiation whose fields differ) does every union compete.
  if (ownUnions !== undefined) {
    const own = claimantOf(ctx, fields, ownUnions.flatMap((id) => caches(ctx).decls.get(id) ?? []))
    if (own !== undefined) return own
  }
  return claimantOf(ctx, fields, caches(ctx).unions())
}

/** The variant record of the first union of `unions` that claims these fields (`variantRecordOf`). */
function claimantOf(ctx: TypeMapContext, fields: readonly TsirField[], unions: Iterable<TsirTypeDecl>): TypeId | undefined {
  // The first union in declaration order that claims the fields: the unions come from an index in no order, so the
  // claimant of the lowest rank wins, as the walk of every declaration in order found it (T-CHK-45).
  let found: { readonly id: TypeId; readonly union: TypeId; readonly rank: number } | undefined
  for (const decl of unions) {
    if (decl.k !== "union" || caches(ctx).unclaimableUnions.has(decl.id)) continue
    const rank = caches(ctx).rankOf(decl.id)
    if (found !== undefined && found.rank < rank) continue
    const tagged = fields.find((f) => f.name === decl.tagField)
    if (tagged === undefined || tagged.type.k !== "lit" || (typeof tagged.type.value !== "string" && typeof tagged.type.value !== "boolean")) continue
    const wantedTag = tagged.type.value
    const variant = decl.variants.find((v) => v.tag === wantedTag)
    const record = variant === undefined ? undefined : caches(ctx).decls.get(variant.record)
    if (record === undefined || record.k !== "record") continue
    const rest = fields.filter((f) => f.name !== decl.tagField)
    if (rest.length !== record.fields.length) continue
    const same = record.fields.every((own) => {
      const given = rest.find((f) => f.name === own.name)
      return given !== undefined && given.optional === own.optional && sameType(given.type, own.type)
    })
    if (same) found = { id: record.id, union: decl.id, rank }
  }
  if (found !== undefined) caches(ctx).claimedUnions.add(found.union)
  return found?.id
}

/** The variant record of a union alias the alias pass has not mapped yet that claims these fields (T-P2-77): each pending
 * union alias, in declaration order, is mapped on trial and rolled back; the first whose union claims the fields
 * (`variantRecordOf`) is then mapped for good (the alias pass skips it later), and every other maps at its own turn exactly
 * as before. Only an object with a literal field can be a variant (the tag), so no other object asks. */
function pendingVariantRecordOf(ctx: TypeMapContext, fields: readonly TsirField[]): TypeId | undefined {
  const pending = caches(ctx).pendingUnionAliases
  if (pending.size === 0 || caches(ctx).onDemandTrial) return undefined
  const tagged = fields.some((f) => f.type.k === "lit" && (typeof f.type.value === "string" || typeof f.type.value === "boolean"))
  if (!tagged) return undefined
  for (const [id, mapAlias] of [...pending]) {
    const before = checkpointTypeMap(ctx)
    pending.delete(id)
    caches(ctx).onDemandTrial = true
    try {
      mapAlias()
    } finally {
      caches(ctx).onDemandTrial = false
    }
    // Whatever the trial registered decides, as the checker path decides after the collection (a refused alias registers
    // no union).
    const claims = variantRecordOf(ctx, fields) !== undefined
    rollbackTypeMap(ctx, before)
    if (!claims) continue
    // It claims: mapped again for good, now with its own object types free to ask the aliases still pending, exactly as at
    // its own turn (the trial above did not let them).
    pending.delete(id)
    mapAlias()
    return variantRecordOf(ctx, fields)
  }
  return undefined
}

/** The signatures and members of an object type, read once (T-CHK-29). `plainCall` is set only for a plain function type: exactly
 * one call signature and nothing else (no construct signature, property, index signature or type argument; a generic interface's
 * instantiation is a reference with type arguments, an anonymous function type is not). A type read as a record (a declared
 * interface, an intersection member: only its properties are kept) is never a plain function type, even with a single call
 * signature and no member: its record would drop the signature. */
type CallableShape = {
  readonly calls: number
  readonly constructs: number
  readonly plainCall: SignatureRef | undefined
}

function callableShape(ctx: TypeMapContext, type: CheckerType, readAsRecord = false): CallableShape {
  const calls = certain(() => ctx.adapter.callSignatures(type))
  const constructs = certain(() => ctx.adapter.constructSignatures(type))
  if (calls.length === 0 && constructs.length === 0) return { calls: 0, constructs: 0, plainCall: undefined }
  const plain =
    !readAsRecord &&
    calls.length === 1 &&
    constructs.length === 0 &&
    certain(() => ctx.adapter.properties(type)).length === 0 &&
    certain(() => ctx.adapter.indexInfos(type)).length === 0 &&
    (typeArgumentsOf(ctx, type) ?? []).length === 0
  return { calls: calls.length, constructs: constructs.length, plainCall: plain ? calls[0] : undefined }
}

/** The name of the interface `type` is an instance of, when its symbol is a declared interface (own or of another module). */
function declaredInterfaceName(ctx: TypeMapContext, type: CheckerType): string | undefined {
  const symbol = certain(() => ctx.adapter.typeSymbol(type))
  if (symbol === undefined || !ctx.adapter.symbolFacts(symbol).has("interface")) return undefined
  return ctx.adapter.symbolName(symbol)
}

/** An instantiation of a generic interface (T-P0-31): the generic's symbol id and name, and its type arguments in the
 * checker's order (those of enclosing declarations first, then its own). */
export interface GenericInstance {
  readonly symbolId: number
  readonly name: string
  readonly args: readonly CheckerType[]
  /** The file that declares the generic, or `undefined` when the checker does not say. */
  readonly home: SourceFile | undefined
}

/** The generic declaration `type` instantiates (T-P6-13): a generic interface (of any module, T-P0-31), or a generic type
 * alias of an object type declared by the module being mapped (`type Pair<A, B = string> = { … }` met as `Pair<number>`,
 * its arguments with the defaults applied). `undefined` for any other type: a non-generic declaration, an anonymous
 * object, a generic alias of another module (it keeps the structural record of the module that maps it). */
function genericInstance(ctx: TypeMapContext, type: CheckerType): GenericInstance | undefined {
  return genericInterfaceInstance(ctx, type) ?? genericAliasInstance(ctx, type)
}

/** The generic type alias of this module that `type` was named through, with the checker's alias type arguments. */
function genericAliasInstance(ctx: TypeMapContext, type: CheckerType): GenericInstance | undefined {
  const instanceAlias = certain(() => ctx.adapter.aliasSymbol(type))
  if (instanceAlias === undefined) return undefined
  const aliasDeclaration = certain(() => ctx.adapter.primaryDeclaration(instanceAlias))
  if (aliasDeclaration === undefined || aliasDeclaration.kind !== SyntaxKind.TypeAliasDeclaration || !isGenericDeclaration(aliasDeclaration)) return undefined
  const aliasHome = certain(() => ctx.adapter.sourceFileOf(aliasDeclaration))
  if (aliasHome === undefined || aliasHome.fileName.toLowerCase() !== ctx.sourceFile.fileName.toLowerCase()) return undefined
  const aliasArgs = certain(() => ctx.adapter.aliasTypeArguments(type))
  if (aliasArgs === undefined) return undefined
  return { symbolId: ctx.adapter.symbolId(instanceAlias), name: ctx.adapter.symbolName(instanceAlias), args: aliasArgs, home: aliasHome }
}

/** The generic interface `type` instantiates, or `undefined` for any other type (a non-generic interface, an anonymous
 * object, a generic type alias: {@link genericAliasInstance}). */
function genericInterfaceInstance(ctx: TypeMapContext, type: CheckerType): GenericInstance | undefined {
  const symbol = certain(() => ctx.adapter.typeSymbol(type))
  if (symbol === undefined || !ctx.adapter.symbolFacts(symbol).has("interface")) return undefined
  const declaration = certain(() => ctx.adapter.primaryDeclaration(symbol))
  if (declaration === undefined || declaration.kind !== SyntaxKind.InterfaceDeclaration || !isGenericDeclaration(declaration)) return undefined
  const args = typeArgumentsOf(ctx, type)
  if (args === undefined) return undefined
  const home = certain(() => ctx.adapter.sourceFileOf(declaration))
  return { symbolId: ctx.adapter.symbolId(symbol), name: ctx.adapter.symbolName(symbol), args, home }
}

/** The declaration id of a recursive instantiation (T-P0-31): `<generic>__<key>` in the module being mapped, the key the
 * monomorphizer's encoding of the mapped type arguments joined by `_` (`Role<string>` → `Role__str`), so the id is a pure
 * function of the instantiation and every context that maps it (a lowering, the mono planner's `mapArg`) chooses the
 * same one. A name that a declaration of the module spells is refused, never shared.
 *
 * Only the generic's own module declares its recursive instantiations: a module that maps an instantiation of a generic
 * declared elsewhere is refused TSL-E118 (the T-P0-29 refusal, with the reason). A declaration of its own would be a
 * second record of the same instantiation (`t:a.ts#Chain__num` beside `t:b.ts#Chain__num`), and a value crossing the
 * module boundary would change type, which no conversion bridges (a recursive record). */
function genericInstanceId(ctx: TypeMapContext, instance: GenericInstance, at: Node, depth: number): TypeId | Diagnostic {
  const home = instance.home
  if (home === undefined || home.fileName.toLowerCase() !== ctx.sourceFile.fileName.toLowerCase()) {
    const where = home === undefined ? "an unknown module" : (relativeDeclFile(ctx, home) ?? "a file outside the repository root")
    return typeDiagnostic(
      ctx,
      "TSL-E118",
      at,
      `recursive instantiation of the generic ${instance.name} of another module (${where}): only that module declares its recursive instantiations, so this module has no declaration to refer to`,
    )
  }
  const name = instanceName(ctx, instance, at, depth)
  return isDiagnostic(name) ? name : instanceDeclId(ctx, name, at)
}

/** The name of an instantiation: `<generic>__<key>`, the key the monomorphizer's encoding of the mapped type arguments
 * joined by `_` (T-P0-31), or the refusal of the first argument that does not map. */
function instanceName(ctx: TypeMapContext, instance: GenericInstance, at: Node, depth: number): string | Diagnostic {
  const keys: string[] = []
  for (const arg of instance.args) {
    const mapped = mapType(ctx, arg, at, depth + 1)
    if (isDiagnostic(mapped)) return mapped
    keys.push(encodeTypeInstance(mapped))
  }
  return `${instance.name}__${keys.join("_")}`
}

/** The declaration id of the instantiation `name` in the module being mapped; a name a declaration of the module spells
 * is refused TSL-E108, never shared. */
function instanceDeclId(ctx: TypeMapContext, name: string, at: Node): TypeId | Diagnostic {
  if (declaredTypeNames(ctx.sourceFile).has(name)) {
    return typeDiagnostic(ctx, "TSL-E108", at, `the instantiation ${name} is named like a declaration of its module`)
  }
  return declIdOrRefusal(ctx, ctx.sourceFile, name, at)
}

/** The named declaration of a non-recursive instantiation of a generic declared by the module being mapped (T-P6-13):
 * `Box<string>` is the record `t:<module>#Box__str`, the way T-P0-31 names a recursive one, so every use of one
 * instantiation is one declaration and two instantiations never share one. `undefined` (the caller keeps the structural
 * record) when the generic is another module's (only its own module declares its instantiations, T-P0-31), when a
 * collected union claims the fields as one of its variants (the variant is the type, T-P0-29), when a type argument
 * does not map (an argument the body never reads: the record does not depend on it), or when a declaration of the module
 * spells the instantiation's name (the name is never shared). */
function namedInstanceRecord(
  ctx: TypeMapContext,
  instance: GenericInstance,
  fields: readonly TsirField[],
  at: Node,
  depth: number,
  ownUnions: readonly TypeId[] | undefined,
): TypeId | Diagnostic | undefined {
  const home = instance.home
  if (home === undefined || home.fileName.toLowerCase() !== ctx.sourceFile.fileName.toLowerCase()) return undefined
  if ((variantRecordOf(ctx, fields, ownUnions) ?? pendingVariantRecordOf(ctx, fields)) !== undefined) return undefined
  const checkpoint = checkpointTypeMap(ctx)
  const name = instanceName(ctx, instance, at, depth)
  // A name a declaration of the module spells (`Wrap<number>` beside `interface Wrap__num`) is never shared: the
  // instantiation keeps its structural record, as before T-P6-13 (a recursive one has no structural record and refuses).
  if (isDiagnostic(name) || declaredTypeNames(ctx.sourceFile).has(name)) {
    rollbackTypeMap(ctx, checkpoint)
    return undefined
  }
  const id = instanceDeclId(ctx, name, at)
  return isDiagnostic(id) ? id : genericInstanceDeclaration(ctx, id, fields, at)
}

/** Polymorphic recursion (T-P0-31): `instance` re-enters a generic whose expansion is in flight at a type argument that
 * properly contains a type argument of that enclosing instantiation (`Nest<number>` → `Nest<Nest<number>>`, or
 * `Nest<number[]>`). Each such step is a new instantiation, so the set never closes: it is refused, never expanded until
 * the depth bound. Conservative: a growing argument whose own instantiation would close is refused as well. */
function polymorphicRecursion(ctx: TypeMapContext, instance: GenericInstance, at: Node): Diagnostic | undefined {
  for (const outer of caches(ctx).expandingInstances.values()) {
    if (outer.symbolId !== instance.symbolId) continue
    const outerIds = new Set(outer.args.map((arg) => ctx.adapter.typeId(arg)))
    if (instance.args.some((arg) => properlyContains(ctx, arg, outerIds, 0))) {
      const name = instance.name
      return typeDiagnostic(ctx, "TSL-E118", at, `polymorphic recursion: ${name} re-enters itself at a type argument that contains an argument of the enclosing ${name} instantiation, so its instantiations never close`)
    }
  }
  return undefined
}

/** Whether a type argument of `type` (of a reference: an instantiation, an array), at any depth up to the bound, has one
 * of `ids`. A growth hidden in a union argument (`Nest<Nest<T> | undefined>`) is not seen here; it still stops, at the
 * mapper depth bound (TSL-E118). */
function properlyContains(ctx: TypeMapContext, type: CheckerType, ids: ReadonlySet<number>, depth: number): boolean {
  if (depth > 16) return false
  return (typeArgumentsOf(ctx, type) ?? []).some((part) => ids.has(ctx.adapter.typeId(part)) || properlyContains(ctx, part, ids, depth + 1))
}

/** Registers the record of a recursive instantiation under the id its re-entry chose (T-P0-31). The same instantiation
 * mapped again registers the same record; a different record at that id is refused (TSL-E108). A recursion through a
 * Map/Set value or a function type is refused TSL-E109, as for a named interface (T-P0-29 positivity). */
function genericInstanceDeclaration(ctx: TypeMapContext, id: TypeId, fields: readonly TsirField[], at: Node): TypeId | Diagnostic {
  const decl: TsirTypeDecl = { k: "record", id, name: idName(id), fields, exact: true }
  const decls = caches(ctx).decls
  const existing = decls.get(id)
  if (existing !== undefined) {
    if (canonicalJson(existing) !== canonicalJson(decl)) {
      return typeDiagnostic(ctx, "TSL-E108", at, `${decl.name}: two different records of one instantiation have the same declaration id`)
    }
    noteDeclSite(ctx, id, at)
    return id
  }
  declareType(ctx, decl, at)
  const nonPositive = nonPositiveDeclarations(decls)
  const reason = (declarationGroups(decls).get(id) ?? [id]).map((member) => nonPositive.get(member)).find((found) => found !== undefined)
  if (reason !== undefined) {
    retractType(ctx, id)
    return typeDiagnostic(ctx, "TSL-E109", at, `${decl.name} ${reason}`)
  }
  return id
}

/** The refusal of an object type that carries a call or construct signature and is not a plain function type (T-CHK-29, C09.29):
 * `TSL-E230` (the unsupported-shape row a type can be refused with) for a call signature, `TSL-E107` for a construct signature. */
function callableObjectRefusal(ctx: TypeMapContext, shape: CallableShape, at: Node, label: string): Diagnostic | undefined {
  if (shape.plainCall !== undefined) return undefined
  // More than one call signature (an overload set, `typeof` an overloaded declaration included) is never plain either: TSIR has
  // one signature per function type. Refused here with its count (T-CHK-30, C09.30: `overloaded-function-types.test.ts`); only
  // the call-visible list counts, so the implementation signature of an overloaded declaration is never an overload.
  if (shape.calls > 1) {
    return typeDiagnostic(ctx, "TSL-E230", at, `${label} with ${shape.calls} call signatures: an overload set is outside v0 (one signature per function type)`)
  }
  if (shape.calls > 0) {
    return typeDiagnostic(ctx, "TSL-E230", at, `${label} with a call signature: a callable object type is outside v0 (its record would drop the signature)`)
  }
  if (shape.constructs > 0) {
    return typeDiagnostic(ctx, "TSL-E107", at, `${label} with a construct signature: constructor signatures are outside v0`)
  }
  return undefined
}

function mapSignature(
  ctx: TypeMapContext,
  signature: SignatureRef,
  at: Node,
  depth: number,
): TsirType | Diagnostic {
  const shape = ctx.adapter.signatureShape(signature)
  const parameterTypes: TsirType[] = []
  const rest = certain(() => shape.rest) ?? false
  let isRest = false
  const parameters = certain(() => shape.parameters) ?? []
  for (const [index, parameter] of parameters.entries()) {
    const type = certain(() => ctx.adapter.typeOfSymbol(parameter))
    if (type === undefined) {
      return typeDiagnostic(ctx, "TSL-E116", at, `no type found for parameter ${ctx.adapter.symbolName(parameter)}`)
    }
    // A fixed parameter takes the signature's type at its position (`getTypeOfParameter`), not its symbol's: a parameter
    // with a default value (`(x: T = d) => …`) is `T | undefined` there, as the definition's own parameter is (T-P6-31,
    // `lower/default-params.ts`), while its symbol is the `T` the body reads. A rest parameter's symbol is its list.
    const atCall = rest && index === parameters.length - 1 ? type : certain(() => ctx.adapter.parameterType(signature, index))
    if (atCall === undefined) {
      return typeDiagnostic(ctx, "TSL-E116", at, `no type found at the position of parameter ${ctx.adapter.symbolName(parameter)}`)
    }
    const mapped = mapType(ctx, atCall, at, depth + 1)
    if (isDiagnostic(mapped)) return mapped
    // A REST parameter takes its arguments as separate values (`f(1, 2)` for `(...xs: number[]) => …`): the function type
    // carries the list as its last parameter and the rest flag (`tsir/0.6`, T-CHK-25), and a call packs the trailing
    // arguments into one list. A TUPLE rest takes its members as separate arguments of different types, which no list
    // models (T-P0-67, T-CHK-06): refused by kind.
    if (rest && index === parameters.length - 1) {
      const list = restListOf(ctx, mapped)
      if (list.k === "list") {
        parameterTypes.push(list.type)
        isRest = true
        continue
      }
      const name = ctx.adapter.symbolName(parameter)
      return typeDiagnostic(
        ctx,
        "TSL-E230",
        at,
        list.k === "tuple"
          ? `a function type with a tuple-typed rest parameter \`...${name}\`: a call passes its members as separate arguments`
          : `a function type with a rest parameter \`...${name}\` that is neither an array nor a tuple`,
      )
    }
    parameterTypes.push(mapped)
  }
  const returnType = certain(() => shape.returnType)
  if (returnType === undefined) {
    return typeDiagnostic(ctx, "TSL-E116", at, "signature without a return type")
  }
  const mapped = mapType(ctx, returnType, at, depth + 1)
  if (isDiagnostic(mapped)) return mapped
  return isRest ? { k: "fn", params: parameterTypes, result: mapped, throws: null, rest: true } : { k: "fn", params: parameterTypes, result: mapped, throws: null }
}

/** What a REST parameter's mapped type is (T-CHK-25): a list (the array, alias-resolved: a rest parameter is an ordinary list
 * parameter and a call packs its trailing arguments into it), a tuple (refused: its members are separate arguments of
 * their own types), or neither. */
export function restListOf(ctx: TypeMapContext, mapped: TsirType): { readonly k: "list"; readonly type: Extract<TsirType, { readonly k: "array" }> } | { readonly k: "tuple" } | { readonly k: "other" } {
  const resolved = unaliased(mapped, declarations(ctx))
  if (resolved.k === "array") return { k: "list", type: resolved }
  return resolved.k === "tuple" ? { k: "tuple" } : { k: "other" }
}

/** Pre-pass: collect the named top-level declarations (interfaces, enums,
 * type aliases, classes) of the mapped files into the context caches, so
 * later `mapType` calls resolve `ref`s. Recursive declarations work: the decl
 * id is registered before the fields map. Only top-level declarations are
 * collected (v0 scope). */
export function collectTypeDecls(
  ctx: TypeMapContext,
  files?: readonly SourceFile[],
): ReadonlyMap<string, TsirTypeDecl> {
  // A declaration whose type is out of the checker's reach must not end the extraction of the project in an uncaught panic.
  // Two causes are known: it spells a numeric literal past the double range, or names something that does (`type U = T |
  // string` with `type T = 1e999`: T-CHK-35, C09.35), and any other contained checker panic that reaches one of the
  // `certain` reads of this collection (T-CHK-13, C09.37). The pass that hit it is rolled back, the declaration is set aside,
  // and the collection runs again without it; the set-aside declarations are refused once the pass succeeds, `TSL-E218`
  // for the infinite literal (decided by class) and `TSL-E241` naming the query for any other panic. Each retry sets one more
  // declaration aside, so the loop ends. Only a `CheckerPanicError` is caught here: any other error is a defect and is thrown.
  const asideKeys = new Set<string>()
  const aside: { readonly statement: Node; readonly file: SourceFile; readonly panic: CheckerPanicError }[] = []
  const checkpoint = checkpointTypeMap(ctx)
  for (;;) {
    const progress: CollectProgress = { current: undefined }
    try {
      const collected = collectTypeDeclsOnce(ctx, files, asideKeys, progress)
      // A union refused by this pass after an object type claimed one of its variants (T-P2-77: positivity, a transitive
      // refusal) left that object on a record the checker path no longer gives it: the pass runs again with the union
      // unclaimable, so the object maps as if the union were never declared, whichever was declared first. Each retry
      // makes at least one more union unclaimable, so the loop ends.
      const refusedClaims = [...caches(ctx).claimedUnions].filter((id) => !caches(ctx).decls.has(id) && !caches(ctx).unclaimableUnions.has(id))
      if (refusedClaims.length > 0) {
        rollbackTypeMap(ctx, checkpoint)
        for (const id of refusedClaims) caches(ctx).unclaimableUnions.add(id)
        continue
      }
      for (const { statement, file, panic } of aside) refuseUnreadableDeclaration(ctx, statement, file, panic)
      return collected
    } catch (error) {
      const culprit = progress.current
      if (!(error instanceof CheckerPanicError) || culprit === undefined) throw error
      const key = declarationKey(culprit.statement, culprit.file)
      if (asideKeys.has(key)) throw error
      rollbackTypeMap(ctx, checkpoint)
      asideKeys.add(key)
      aside.push({ ...culprit, panic: error })
    }
  }
}

/** The declaration the collection is working on, so a panic out of a pass names the one to set aside. */
interface CollectProgress {
  current: { readonly statement: Node; readonly file: SourceFile } | undefined
}

const declarationKey = (statement: Node, file: SourceFile): string => `${file.fileName}:${statement.getStart(file)}:${statement.getEnd()}`

/** The refusal of a declaration the collection set aside: located at the statement, so the lowering's outcome for it is refused
 * with it (`surfaceTypeRefusals`). The infinite literal is `TSL-E218`; any other contained panic is `TSL-E241` naming the query.
 * A later reference to the name resolves to the refusal (the `aliases` entry every published refusal leaves), so a type that
 * only names the set-aside declaration is refused with it and never maps around it. */
function refuseUnreadableDeclaration(ctx: TypeMapContext, statement: Node, file: SourceFile, panic: CheckerPanicError): void {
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
    caches(ctx).aliases.set(name, diagnostic)
    caches(ctx).unreadable.add(name)
    // T-CHK-47 (C09.50): a set-aside enum never reached pass 3, so its members are in no refused-enum key, and a type that
    // names them (`Mixed.A`, `Mixed.A | Mixed.B`, `Mixed.A | "z"`) would map as the bare string literals. Its keys are
    // recorded as pass 3 records a refused enum's, from the syntax alone (no checker read: this runs after the pass succeeded).
    if (statement.kind === SyntaxKind.EnumDeclaration) {
      caches(ctx).refusedEnums.add(name)
      for (const member of (statement as EnumDeclaration).members) {
        const memberName = (member.name as unknown as { readonly text?: unknown }).text
        if (typeof memberName !== "string") continue
        caches(ctx).refusedEnums.add(memberName)
        caches(ctx).refusedEnums.add(`${name}.${memberName}`)
      }
    }
  }
}

/** True when an alias target can be a tagged union whose variants an object type of another alias may be (T-P2-77): a union
 * type node, or a `typeof X.Type` query (a `Schema.Union` const's type, mapped from its text). */
function isUnionAliasTarget(ctx: TypeMapContext, target: TypeNode | undefined): boolean {
  if (target === undefined) return false
  if (target.kind === SyntaxKind.UnionType) return true
  if (target.kind !== SyntaxKind.TypeQuery) return false
  const exprText = qualifiedTextOf((target as unknown as { exprName?: Node }).exprName) ?? ""
  return exprText.endsWith(".Type") && schemaConstTextOf(ctx, exprText.slice(0, -".Type".length))?.startsWith("Schema.Union(") === true
}

/** Why a class is outside the record+methods shape: the code the class lowering refuses it with, the node it locates, and
 * the detail that follows `class <name> ` in its message. */
export interface RecordClassRefusal {
  readonly code: "TSL-E242" | "TSL-E121" | "TSL-E122"
  readonly node: Node
  readonly detail: string
}

/** A method of a record class: its declaration, its JavaScript key, the file that declares it, and whether the class
 * inherits it from a program class it extends (T-P6-06: not overridden, the base's method over the subclass's record). */
export interface RecordClassMethod {
  readonly node: Node
  readonly key: string
  readonly file: SourceFile
  readonly inherited: boolean
}

/** A readonly data field of a record class: its name node, its JavaScript key, whether it is optional, and its initialiser
 * (`readonly k = e`, T-P6-09: part of the constructor's assignments), `undefined` without one. */
export interface RecordClassField {
  readonly name: Node
  readonly key: string
  readonly optional: boolean
  readonly initializer: Node | undefined
}

/** A class inside the record+methods shape: its readonly data fields (the record) and its methods (each a function
 * `Class.method` over `self`), keyed by their JavaScript keys. A class that extends an admitted program class (T-P6-06)
 * holds its base's fields first, then its own; its methods are its own, then every base method it does not override.
 * T-P6-09: its `get` accessors are functions `Class.key` over `self` too (own, then every base accessor it does not
 * override); its `static` methods are module functions `Class.key` without `self` (own only: an inherited static is the
 * base's declaration, which the checker resolves a call to); `ctor` is its own constructor's implementation (the function
 * `Class.constructor` returning the record), `undefined` when the class declares none; `derived` says it extends a program
 * class, whose construction (`super(...)`) is not modelled. */
export interface RecordClassShape {
  readonly fields: readonly RecordClassField[]
  readonly methods: readonly RecordClassMethod[]
  readonly getters: readonly RecordClassMethod[]
  readonly statics: readonly RecordClassMethod[]
  readonly ctor: Node | undefined
  readonly derived: boolean
}

/** T-P6-06: a class whose heritage reaches the built-in `Error` or a NativeError (`class E extends Error {}`, through any
 * chain of such classes) and that adds nothing to the instance: no member but a constructor that only forwards its
 * parameters to `super`. Its instance is the modelled error value of `native` (`new E(m)` builds what `new native(m)`
 * builds, ECMA-262 §20.5.1.1: `name` is inherited from the native prototype, `message` is the argument); the class has no
 * record and no function of its own. */
export interface ErrorClassShape {
  readonly error: string
}

/** What the shape test needs beyond the statement: the checker, to resolve an `extends` target, and the program's files,
 * the only ones whose classes are program classes. */
export interface ClassShapeEnv {
  readonly adapter: CheckerAdapter
  readonly sourceFiles: readonly SourceFile[]
}

/** T-P6-05: the ONE shape test of a user class (not an Effect adapter class, which the caller sets aside first), read by the
 * class lowering (`lowerClass`, which refuses the class with the returned code) and by the type mapper (which declares an
 * admitted class as the record of its fields `t:<file>#<Class>` and refuses the rest TSL-E107 naming this code). A class
 * is admitted when it has no decorator, no type parameters, and only methods with a static key and readonly fields
 * without an initialiser, none of them a private name: a plain record value has no private slot, so an instance's `#x` is
 * not a field the record can carry. Heritage (T-P6-06): `implements` changes no run-time behaviour and is admitted;
 * `extends B` is admitted when `B` is named by an identifier without type arguments and is an admitted program class (the
 * record is B's fields then the class's; a field may not be redeclared, a method may be overridden) or `Error`/a
 * NativeError or such an error class (the {@link ErrorClassShape}); every other `extends` (an expression, a generic base, a
 * library class, a mixin) is refused TSL-E121, located at the heritage clause. */
export function recordClassShape(sf: SourceFile, statement: Node, env: ClassShapeEnv): RecordClassShape | ErrorClassShape | RecordClassRefusal {
  const view = statement as unknown as { readonly heritageClauses?: readonly Node[]; readonly members: readonly Node[] }
  // A decorator runs when the module loads and may replace the class or the member it decorates: the model would describe
  // the undecorated one (T-P2-56).
  const decorated = [statement, ...view.members, ...view.members.flatMap((m) => (m as unknown as { readonly parameters?: readonly Node[] }).parameters ?? [])]
  const decorator = decorated.flatMap((node) => ((node as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).filter((m) => m.kind === SyntaxKind.Decorator))[0]
  if (decorator !== undefined) return { code: "TSL-E242", node: decorator, detail: "is decorated: a decorator runs when the module loads and may replace the class or its member; the model does not run it" }
  // Heritage is judged before genericity (the order of the refusals before T-P6-06): a generic class with an `extends`
  // outside the admitted shapes keeps its heritage refusal.
  const base = extendsBase(statement, env)
  if (base !== undefined && "code" in base) return base
  if (((statement as unknown as { readonly typeParameters?: readonly Node[] }).typeParameters?.length ?? 0) > 0) {
    return { code: "TSL-E122", node: statement, detail: "is generic — monomorphization lands in T-P0-19" }
  }
  if (base !== undefined && "error" in base) return errorClassShape(statement, base, env.adapter)
  const fields: RecordClassField[] = []
  const methods: RecordClassMethod[] = []
  const getters: RecordClassMethod[] = []
  const statics: RecordClassMethod[] = []
  const constructors: Node[] = []
  for (const member of view.members) {
    if ((member as unknown as { readonly name?: Node }).name?.kind === SyntaxKind.PrivateIdentifier) {
      return { code: "TSL-E121", node: member, detail: "has a private member — a record value has no private slot" }
    }
    const modifiers = new Set(((member as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).map((m) => m.kind))
    const isStatic = modifiers.has(SyntaxKind.StaticKeyword)
    if (member.kind === SyntaxKind.SemicolonClassElement) continue
    if (member.kind === SyntaxKind.MethodDeclaration) {
      // A member's name is its JavaScript key: a quoted name's exact value (the API's text drops a leading U+FEFF), never a
      // computed name's text (T-P2-50).
      const key = staticPropertyKey(sf, (member as unknown as { readonly name: Node }).name)
      if (key === undefined) return { code: "TSL-E121", node: member, detail: "has a method whose name is not a static key (a computed or non-canonical numeric name)" }
      // T-P6-09: a static method is a module function `Class.key` without `self`. Its id shares the namespace of the
      // instance members' and of the constructor's (`Class.constructor`), so a static of one of those keys is refused.
      if (isStatic) statics.push({ node: member, key, file: sf, inherited: false })
      else methods.push({ node: member, key, file: sf, inherited: false })
      continue
    }
    if (member.kind === SyntaxKind.GetAccessor && !isStatic) {
      const key = staticPropertyKey(sf, (member as unknown as { readonly name: Node }).name)
      if (key === undefined) return { code: "TSL-E121", node: member, detail: "has a get accessor whose name is not a static key (a computed or non-canonical numeric name)" }
      getters.push({ node: member, key, file: sf, inherited: false })
      continue
    }
    if (member.kind === SyntaxKind.Constructor) {
      constructors.push(member)
      continue
    }
    if (member.kind === SyntaxKind.PropertyDeclaration && !isStatic && !modifiers.has(SyntaxKind.AccessorKeyword)) {
      // The native AST holds a field's `?` (or `!`) as its postfix token.
      const memberView = member as unknown as { readonly name: Node; readonly initializer?: Node; readonly postfixToken?: Node }
      const key = staticPropertyKey(sf, memberView.name)
      if (key === undefined) return { code: "TSL-E121", node: member, detail: "has a field whose name is not a static key (a computed or non-canonical numeric name)" }
      if (!modifiers.has(SyntaxKind.ReadonlyKeyword)) {
        return { code: "TSL-E121", node: member, detail: `member is a mutable field (${key}): a write to it mutates the instance (TSL-E311), which a record value does not model` }
      }
      // A redeclared field may narrow the base's type (the checker admits it where class fields are not defined, TS2612
      // otherwise), so the record would disagree with the base's: refused. A field over an inherited method, or a method
      // over an inherited field, is ill-typed (TS2425, TS2426) and never reaches the lowering.
      if (base?.fields.some((field) => field.key === key) === true) {
        return { code: "TSL-E121", node: member, detail: `redeclares the inherited field ${key}` }
      }
      fields.push({ name: memberView.name, key, optional: memberView.postfixToken?.kind === SyntaxKind.QuestionToken, initializer: memberView.initializer })
      continue
    }
    return { code: "TSL-E121", node: member, detail: `member is ${memberKindPhrase(member, isStatic)}` }
  }
  // T-P6-09: the constructor. Its body is judged by the lowering (`Class.constructor`, refused alone and located); what the
  // record cannot hold is judged here: a parameter property declares a field outside the class body, an overloaded
  // constructor is several signatures of one function, and a derived class's constructor must call `super(...)`, which
  // builds the base's part of the instance (not modelled).
  const ctor = constructors.find((c) => (c as unknown as { readonly body?: Node }).body !== undefined)
  if (constructors.length > 1) return { code: "TSL-E121", node: constructors[0]!, detail: "member is a constructor with overload signatures" }
  if (ctor !== undefined) {
    const parameters = (ctor as unknown as { readonly parameters: readonly Node[] }).parameters
    const property = parameters.find((p) => ((p as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).length > 0)
    if (property !== undefined) return { code: "TSL-E121", node: property, detail: "member is a constructor with a parameter property: the field it declares is outside the class body" }
    if (base !== undefined) return { code: "TSL-E121", node: ctor, detail: "member is a constructor of a derived class: its `super(...)` call builds the base's part of the instance, which is not modelled" }
  }
  const instanceKeys = new Set([...fields, ...methods, ...getters].map((member) => member.key))
  for (const fn of statics) {
    if (fn.key === "constructor" || instanceKeys.has(fn.key)) {
      return { code: "TSL-E121", node: fn.node, detail: `has a static method ${fn.key} whose function \`${(statement as unknown as { readonly name?: { readonly text?: string } }).name?.text ?? "<anonymous>"}.${fn.key}\` would share its name with ${fn.key === "constructor" ? "the constructor's" : "an instance member's"}` }
    }
  }
  if (base === undefined) return { fields, methods, getters, statics, ctor, derived: false }
  const own = new Set([...methods, ...getters].map((method) => method.key))
  const inherited = base.methods.filter((method) => !own.has(method.key)).map((method) => ({ ...method, inherited: true }))
  const inheritedGetters = base.getters.filter((getter) => !own.has(getter.key)).map((getter) => ({ ...getter, inherited: true }))
  return { fields: [...base.fields, ...fields], methods: [...methods, ...inherited], getters: [...getters, ...inheritedGetters], statics, ctor, derived: true }
}

/** The member kind a class member outside the record+methods shape is (T-P6-09), named so the refusal says which kind:
 * the census groups refusals by their message, so each kind is its own group. */
function memberKindPhrase(member: Node, isStatic: boolean): string {
  switch (member.kind) {
    case SyntaxKind.SetAccessor:
      return "a set accessor: a write through it runs code, which a record value does not hold"
    case SyntaxKind.GetAccessor:
      return "a static get accessor: it runs code on the class, which is not a value of the model"
    case SyntaxKind.ClassStaticBlockDeclaration:
      return "a static block: it runs when the class is defined, as module state"
    case SyntaxKind.IndexSignature:
      return "an index signature: a record has a fixed set of keys"
    case SyntaxKind.PropertyDeclaration:
      return isStatic ? "a static field: it is module state, not a field of the instance" : "an auto-accessor field: its storage is private and reached through an accessor"
    default:
      return "neither a readonly field, a method, a get accessor nor a constructor"
  }
}

/** The shape a class's `extends` clause contributes: `undefined` without one, the base's record shape or error shape, or the
 * refusal of a base outside both (located at the clause). `implements` clauses are skipped: they only check the class. */
function extendsBase(statement: Node, env: ClassShapeEnv): RecordClassShape | ErrorClassShape | RecordClassRefusal | undefined {
  const clauses = (statement as unknown as { readonly heritageClauses?: readonly Node[] }).heritageClauses ?? []
  const clause = clauses.find((c) => (c as unknown as { readonly token: SyntaxKind }).token === SyntaxKind.ExtendsKeyword)
  if (clause === undefined) return undefined
  const target = (clause as unknown as { readonly types: readonly Node[] }).types[0]
  const refused = (detail: string): RecordClassRefusal => ({ code: "TSL-E121", node: clause, detail: `has heritage — ${detail}` })
  if (target === undefined) return refused("an `extends` clause without a class")
  const targetView = target as unknown as { readonly expression: Node; readonly typeArguments?: readonly Node[] }
  if ((targetView.typeArguments?.length ?? 0) > 0) return refused("it extends a generic base (type arguments), which the record model does not instantiate")
  if (targetView.expression.kind !== SyntaxKind.Identifier) return refused("it extends an expression (a call, a member or a mixin), not a class named by an identifier")
  const name = (targetView.expression as unknown as { readonly text: string }).text
  const symbol = certain(() => env.adapter.symbolAt(targetView.expression))
  if (symbol === undefined) return refused(`its base ${name} does not resolve`)
  const canonical = certain(() => env.adapter.canonicalSymbol(symbol))
  if (isEsGlobalAt(env.adapter, targetView.expression)) {
    const global = env.adapter.symbolName(canonical)
    if (NATIVE_ERROR_CONSTRUCTORS.includes(global)) return { error: global }
    return refused(`it extends the built-in ${global}, which only Error and the NativeErrors are modelled for`)
  }
  const program = programClassOf(env, canonical)
  if (program === undefined) return refused(`its base ${name} is not a class of the program (a library class, an ambient class or a value)`)
  const { declaration, file } = program
  // A class that extends itself, directly or through others, is ill-typed (TS2506) and never reaches the lowering, so the
  // recursion ends at a class without `extends`.
  const shape = recordClassShape(file, declaration, env)
  if (isRecordClassRefusal(shape)) return refused(`its base ${name} is outside the record+methods shape (${shape.code}: class ${name} ${shape.detail})`)
  return shape
}

/** The class declaration a (canonical) symbol names when it is a class of the program: declared by a class statement with
 * run-time code (not ambient) in one of the project's own source files (not a declaration file, not an installed package).
 * `undefined` for any other symbol. */
export function programClassOf(env: ClassShapeEnv, symbol: SymbolRef): { readonly declaration: Node; readonly file: SourceFile } | undefined {
  const declaration = certain(() => env.adapter.primaryDeclaration(symbol))
  const file = declaration === undefined ? undefined : certain(() => env.adapter.sourceFileOf(declaration))
  if (declaration === undefined || declaration.kind !== SyntaxKind.ClassDeclaration || file === undefined || file.isDeclarationFile || !env.sourceFiles.includes(file) || isAmbientClass(declaration)) {
    return undefined
  }
  return { declaration, file }
}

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

/** The admitted record classes a module has met as the type of another module's class (T-P6-47), per checker adapter, by
 * repository root and record id: what their own module's collection registered for them ({@link recordClassOf}). A
 * function of the program alone, so it is never rolled back with a module's caches. */
const importedRecordClasses = new WeakMap<CheckerAdapter, Map<string, RecordClassMembers>>()

function ownerCollection(ctx: TypeMapContext, file: SourceFile): OwnerCollection {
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
    collectTypeDecls(owner.ctx, [file])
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
 * caches (`ids`, `aliases`, `refusedEnums`, `namedAliases`, `unreadable`) are filled from those statements only, so a symbol
 * declared only inside a namespace or a function of the module, or in another module, is never one of their entries,
 * whatever name it shares with one: keyed by declaration, not name. An enum member is judged by its enum. */
function isOwnTopLevel(ctx: TypeMapContext, symbol: SymbolRef): boolean {
  const adapter = ctx.adapter
  const owner = adapter.symbolFacts(symbol).has("enumMember") ? certain(() => adapter.parentSymbol(symbol)) : symbol
  if (owner === undefined) return false
  let statements = topLevelStatementsOf.get(ctx.sourceFile)
  if (statements === undefined) topLevelStatementsOf.set(ctx.sourceFile, (statements = new Set(ctx.sourceFile.statements ?? [])))
  const own = statements
  return certain(() => adapter.declarationsOf(owner)).some((declaration) => own.has(declaration))
}

/** Whether a name-cache entry for `name` is the declaration of `symbol` (T-P6-66): the name is cached, and the symbol is the
 * module's top-level declaration it was cached from. A name no cache holds asks the checker nothing. */
function ownsNameKey(ctx: TypeMapContext, name: string, symbol: SymbolRef): boolean {
  const cached = caches(ctx)
  if (!cached.ids.has(name) && !cached.aliases.has(name) && !cached.refusedEnums.has(name) && !cached.namedAliases.has(name)) return false
  return isOwnTopLevel(ctx, symbol)
}

/** A class declared inside a namespace or a function of THIS module (T-P6-66): the module's collection makes records of its
 * top-level classes only, so such a class has none. It is refused TSL-E107, never mapped to the record of a top-level class
 * that shares its name (keyed by declaration, not name; T-P6-47 refuses the same class met from another module). */
function ownNestedClassType(ctx: TypeMapContext, type: CheckerType, typeSymbol: SymbolRef, at: Node): Diagnostic | undefined {
  const adapter = ctx.adapter
  if (!adapter.symbolFacts(typeSymbol).has("class")) return undefined
  const program = programClassOf(ctx, typeSymbol)
  if (program === undefined || program.file !== ctx.sourceFile) return undefined
  const { declaration, file } = program
  if ((file.statements ?? []).some((statement) => statement === declaration)) return undefined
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
function importedClassType(ctx: TypeMapContext, type: CheckerType, typeSymbol: SymbolRef, at: Node): TsirType | Diagnostic | undefined {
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

/** The shape of a class whose base is an error class: admitted when the class adds nothing to the instance (no member,
 * or a constructor that only forwards its parameters to `super` in order, which is what the implicit one does). */
function errorClassShape(statement: Node, base: ErrorClassShape, adapter: CheckerAdapter): ErrorClassShape | RecordClassRefusal {
  const members = (statement as unknown as { readonly members: readonly Node[] }).members
  for (const member of members) {
    if (member.kind === SyntaxKind.Constructor && isForwardingConstructor(member, adapter)) continue
    const detail =
      member.kind === SyntaxKind.Constructor
        ? `extends ${base.error} with a constructor that does more than forward its parameters to super (constructors are T-P6-09's)`
        : `extends ${base.error} and declares a member: the modelled error value holds only name and message`
    return { code: "TSL-E121", node: member, detail }
  }
  return base
}

/** `constructor(a, b) { super(a, b) }`: plain parameters (no default, rest, modifier or pattern) passed to `super` in order,
 * the body's only statement. An argument is its parameter by the checker's symbol, never by its spelling. */
function isForwardingConstructor(member: Node, adapter: CheckerAdapter): boolean {
  const view = member as unknown as {
    readonly parameters: readonly { readonly name: Node; readonly initializer?: Node; readonly modifiers?: readonly Node[] }[]
    readonly body?: { readonly statements: readonly Node[] }
  }
  for (const parameter of view.parameters) {
    // A rest parameter can only be spread into `super` (an argument that is not an identifier), so it needs no test here.
    if (parameter.name.kind !== SyntaxKind.Identifier || parameter.initializer !== undefined || (parameter.modifiers?.length ?? 0) > 0) return false
  }
  const statements = view.body?.statements ?? []
  if (statements.length !== 1 || statements[0]!.kind !== SyntaxKind.ExpressionStatement) return false
  const call = (statements[0] as unknown as { readonly expression: Node }).expression
  if (call.kind !== SyntaxKind.CallExpression) return false
  const callView = call as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
  if (callView.expression.kind !== SyntaxKind.SuperKeyword || callView.arguments.length !== view.parameters.length) return false
  return callView.arguments.every((argument, index) => {
    if (argument.kind !== SyntaxKind.Identifier) return false
    const [passed, declared] = certain(() => adapter.symbolsAt([argument, view.parameters[index]!.name]))
    return passed !== undefined && declared !== undefined && adapter.symbolId(passed) === adapter.symbolId(declared)
  })
}

/** Whether a class is ambient (`declare class`): it has no run-time code, so the class lowering gives it no verdict (its
 * outcome is `typeOnly`). A declaration file is never collected (the extraction lowers only the program's own modules). */
function isAmbientClass(statement: Node): boolean {
  return ((statement as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).some((m) => m.kind === SyntaxKind.DeclareKeyword)
}

/** Whether a class shape is a refusal. */
export function isRecordClassRefusal(shape: RecordClassShape | ErrorClassShape | RecordClassRefusal): shape is RecordClassRefusal {
  return "code" in shape
}

/** Whether a class shape is an error class (T-P6-06). */
export function isErrorClassShape(shape: RecordClassShape | ErrorClassShape | RecordClassRefusal): shape is ErrorClassShape {
  return "error" in shape
}

function collectTypeDeclsOnce(
  ctx: TypeMapContext,
  files: readonly SourceFile[] | undefined,
  asideKeys: ReadonlySet<string>,
  progress: CollectProgress,
): ReadonlyMap<string, TsirTypeDecl> {
  type Gathered = {
    kind: SyntaxKind
    declaration: InterfaceDeclaration | EnumDeclaration | ClassDeclaration | TypeAliasDeclaration
    file: SourceFile
    name: string
    id: TypeId
    type: CheckerType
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
      if (asideKeys.has(declarationKey(statement, file))) continue
      progress.current = { statement, file }
      const nameNode = declaration.name
      if (nameNode === undefined) continue
      const nameSymbol = certain(() => ctx.adapter.symbolAt(nameNode))
      const name = nameSymbol === undefined ? undefined : ctx.adapter.symbolName(nameSymbol)
      if (name === undefined) continue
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
      })
    }
  }

  progress.current = undefined

  // Pass 1 — names: every interface and enum enters the symbol cache before
  // any mapping, so references from other declarations and alias targets
  // resolve to refs regardless of processing order. Index-signature
  // interfaces cache their refusal instead (classes: pass 4).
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
        caches(ctx).aliases.set(entry.name, callable)
        caches(ctx).diagnostics.push(callable)
      } else if (certain(() => ctx.adapter.indexInfos(entry.type)).length > 0) {
        const refusal = typeDiagnostic(ctx, "TSL-E104", entry.declaration, "numeric index signature")
        caches(ctx).aliases.set(entry.name, refusal)
        // T-P0-28: the refusal is a located diagnostic of the module, not
        // only a cache entry.
        caches(ctx).diagnostics.push(refusal)
      } else {
        caches(ctx).ids.set(entry.name, entry.id)
      }
    }
    if (entry.kind === SyntaxKind.EnumDeclaration) {
      caches(ctx).ids.set(entry.name, entry.id)
    }
    // A tagged data class (`Data.TaggedError`/`TaggedClass`/`Class`,
    // `Schema.TaggedError`; EL-COMP-011 §6) is the record of its declared data
    // fields, registered like an interface (T-P5-02).
    if (entry.kind === SyntaxKind.ClassDeclaration) {
      const data = dataClassOf(ctx.adapter, entry.declaration)
      if (data !== undefined && !data.hasMembers) caches(ctx).ids.set(entry.name, entry.id)
    }
  }


  // Pass 3 — enums: member names and initializers come from the declaration
  // syntax (the enum type handle's property relation is unreliable here).
  // Non-string enums register their name and member names as refused so a
  // member-literal value type re-refuses at the field site.
  for (const entry of gathered) {
    progress.current = { statement: entry.declaration, file: entry.file }
    if (entry.kind !== SyntaxKind.EnumDeclaration) continue
    // The gathered union is narrowed by the kind guard above.
    const enumDecl = entry.declaration as EnumDeclaration
    const memberNames: string[] = []
    let stringOnly = true
    for (const member of enumDecl.members) {
      const memberName = propertyNameOf(ctx.adapter, member.name)
      memberNames.push(memberName)
      const initializer = (member as { initializer?: Node }).initializer
      if (initializer === undefined) {
        stringOnly = false
        break
      }
      const initType = certain(() => ctx.adapter.typeAt(initializer))
      const value = initType === undefined ? undefined : literalValue(ctx, initType)
      if (typeof value !== "string") stringOnly = false
    }
    if (stringOnly) {
      declareType(ctx, { k: "enum", id: entry.id, name: entry.name, members: memberNames }, entry.declaration, true)
    } else {
      // T-CHK-26: the refused enum leaves `ids` (pass 2 registered every enum name), so no reference
      // site resolves it to a `ref` whose declaration is absent; the name refuses by kind instead.
      if (caches(ctx).ids.get(entry.name) === entry.id) caches(ctx).ids.delete(entry.name)
      caches(ctx).refusedEnums.add(entry.name)
      for (const memberName of memberNames) {
        caches(ctx).refusedEnums.add(memberName)
        // T-CHK-26: the qualified key (`Many.A`, never an identifier) is what a union's member literal is checked against.
        caches(ctx).refusedEnums.add(`${entry.name}.${memberName}`)
      }
      caches(ctx).diagnostics.push(
        typeDiagnostic(ctx, "TSL-E114", enumDecl, `enum ${entry.name}`),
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
  // Declaration merging joins the declarations of one name in one module scope: an interface of the class's name in its file.
  const interfaceNames = new Set(gathered.filter((entry) => entry.kind === SyntaxKind.InterfaceDeclaration).map((entry) => `${entry.file.fileName}#${entry.name}`))
  for (const entry of gathered) {
    progress.current = { statement: entry.declaration, file: entry.file }
    if (entry.kind !== SyntaxKind.ClassDeclaration) continue
    if (dataClassOf(ctx.adapter, entry.declaration) !== undefined || services.byDeclaration.has(entry.declaration)) continue
    if (isAmbientClass(entry.declaration) || interfaceNames.has(`${entry.file.fileName}#${entry.name}`)) {
      caches(ctx).diagnostics.push(typeDiagnostic(ctx, "TSL-E107", entry.declaration, `class ${entry.name} (an ambient or merged class is outside v0 records)`))
      continue
    }
    const shape = recordClassShape(entry.file, entry.declaration, ctx)
    // An error class (T-P6-06) has no record: its instance is the modelled error value `new` builds (T-P6-17), which no type
    // position names, exactly as the lib's `Error` type is not mapped to it. Its type is refused at every use.
    if (isErrorClassShape(shape)) {
      const refusal = typeDiagnostic(ctx, "TSL-E107", entry.declaration, `class ${entry.name} extends ${shape.error}: its instance is the modelled error value, which only \`new\` builds (a type position does not name it)`)
      caches(ctx).aliases.set(entry.name, refusal)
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
      caches(ctx).aliases.set(entry.name, refusal)
      caches(ctx).diagnostics.push(refusal)
      classRefusals.set(refusal, { id: entry.id, name: entry.name })
      continue
    }
    caches(ctx).ids.set(entry.name, entry.id)
    caches(ctx).recordClasses.set(entry.id, { name: entry.name, fields: new Set(shape.fields.map((field) => field.key)), getters: new Set(shape.getters.map((getter) => getter.key)) })
    recordClasses.set(entry.declaration, shape)
  }

  // Pass 5 — aliases: the target is mapped once here and cached under the
  // alias name (collection-position refusals surface as diagnostics and
  // cache entries). Aliases are transparent: they never become decls.
  // A union alias may be mapped EARLIER, on demand, by an object type of an
  // alias declared before it that has one of its variants' shape
  // (`pendingVariantRecordOf`, T-P2-77); its turn then finds it mapped.
  const mapAlias = (entry: Gathered): void => {
    const asking = progress.current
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
    // Restored only on a normal return: a contained checker panic leaves the culprit current (`collectTypeDecls`).
    progress.current = asking
  }
  const pending = caches(ctx).pendingUnionAliases
  // A generic alias has no one target (T-P6-13): its body maps at each use, with the use's type arguments
  // (`namedInstanceRecord`), so mapping it here would only refuse its unbound parameters (TSL-E111) at its declaration.
  const aliasEntries = gathered.filter((entry) => entry.kind === SyntaxKind.TypeAliasDeclaration && !isGenericDeclaration(entry.declaration))
  const unionAliases = new Set(aliasEntries.filter((entry) => {
    progress.current = { statement: entry.declaration, file: entry.file }
    return isUnionAliasTarget(ctx, (entry.declaration as TypeAliasDeclaration).type)
  }))
  for (const entry of unionAliases) pending.set(entry.id, () => mapAlias(entry))
  for (const entry of aliasEntries) {
    // Already mapped on demand: no longer pending.
    if (unionAliases.has(entry) && !pending.delete(entry.id)) continue
    mapAlias(entry)
  }

  // Pass 5 — interfaces: fields map against the (already registered) decl
  // ids, so self-references resolve to refs. A record whose field cannot be
  // mapped is REFUSED as a whole (T-P0-28): emitting it without the field
  // would make every proof about the record a proof about another type.
  const refused = new Map<TypeId, Diagnostic>()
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
    for (const prop of certain(() => ctx.adapter.properties(entry.type))) {
      if (ownFields !== undefined && !ownFields.has(ctx.adapter.symbolName(prop))) continue
      if (isRealmMember(ctx.adapter, prop)) {
        failure = refuse("TSL-E310", entry.declaration, ctx.sourceFile, accessorRefusal(entry.name, ctx.adapter.symbolName(prop)), ctx.repoRoot)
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
      fields.push({ name: fieldName, type: mapped, optional: ctx.adapter.symbolFacts(prop).has("optional") })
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
    declareType(ctx, { k: "record", id: entry.id, name: entry.name, fields, exact: true }, entry.declaration, true)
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

  // Transitive refusal (T-P0-28): anything that mentions a refused type is
  // refused with the root cause's code, to a fixpoint — a declaration, an
  // interface or an alias, never silently emitted around a hole.
  const nameOf = new Map<TypeId, Gathered>(interfaces.map((entry) => [entry.id, entry]))
  const refuseDependent = (id: TypeId, at: Node, label: string, dependency: TypeId): void => {
    const root = refused.get(dependency)!
    const code = (root.code in TYPE_CODES ? root.code : "TSL-E116") as TypeDiagnosticCode
    const derived: Diagnostic = {
      ...typeDiagnostic(ctx, code, at, `${label} is refused because it depends on ${dependency}, which is refused (${root.code})`),
      code: root.code,
    }
    refused.set(id, derived)
    caches(ctx).diagnostics.push(derived)
  }
  for (let changed = true; changed;) {
    changed = false
    for (const decl of [...caches(ctx).decls.values()]) {
      if (refused.has(decl.id)) continue
      const dependency = declRefs(decl).find((ref) => refused.has(ref))
      if (dependency === undefined) continue
      const entry = nameOf.get(decl.id)
      if (entry === undefined) {
        // A synthesized declaration (union, inline record): no source
        // statement of its own, so it carries the root cause without a
        // second diagnostic.
        refused.set(decl.id, refused.get(dependency)!)
      } else {
        refuseDependent(decl.id, entry.declaration, `interface ${entry.name}`, dependency)
      }
      changed = true
    }
    for (const entry of gathered) {
      if (entry.kind !== SyntaxKind.TypeAliasDeclaration) continue
      const target = caches(ctx).aliases.get(entry.name)
      if (target === undefined || isDiagnostic(target)) continue
      if (refused.has(entry.id)) {
        // The alias IS a refused union declaration (same id): it carries that
        // refusal, no second diagnostic.
        caches(ctx).aliases.set(entry.name, refused.get(entry.id)!)
        continue
      }
      const dependency = typeRefs(target).find((ref) => refused.has(ref))
      if (dependency === undefined) continue
      refuseDependent(entry.id, entry.declaration, `type alias ${entry.name}`, dependency)
      caches(ctx).aliases.set(entry.name, refused.get(entry.id)!)
      changed = true
    }
  }
  // Publish the refusals: the declaration leaves the decl table and the
  // name resolves to the refusal at every later reference site.
  for (const [name, id] of [...caches(ctx).ids]) if (refused.has(id)) caches(ctx).ids.delete(name)
  for (const [id, diagnostic] of refused) {
    retractType(ctx, id)
    const entry = nameOf.get(id)
    if (entry !== undefined) {
      caches(ctx).ids.delete(entry.name)
      caches(ctx).aliases.set(entry.name, diagnostic)
    }
  }
  return caches(ctx).decls
}

// --- Schema.Union-derived alias targets (T-P1-15) ---------------------------
//
// `export type ValueRef = typeof ValueRef.Type` where
// `const ValueRef = Schema.Union([...])`: the schema wrapper hides the
// carried type from every checker relation, so the member structs are read
// off the initializer call's SYNTAX. Members must be
// `Schema.Struct({ _tag: Schema.Literal(tag), ... })` with schema-primitive
// property values; anything else refuses with TSL-E103 (sharp detail).

function qualifiedTextOf(node: Node | undefined): string | undefined {
  if (node === undefined) return undefined
  // Remote handles serve fields through a proxy trap: direct access works
  // while `in` reports the key absent. QualifiedName uses left/right;
  // PropertyAccess uses expression/name.
  const view = node as unknown as { text?: string; expression?: Node; name?: Node; left?: Node; right?: Node }
  if (view.text !== undefined) return view.text
  if (view.left !== undefined && view.right !== undefined) {
    const base = qualifiedTextOf(view.left)
    const prop = qualifiedTextOf(view.right)
    if (base !== undefined && prop !== undefined) return `${base}.${prop}`
  }
  const left = qualifiedTextOf(view.expression)
  const right = qualifiedTextOf(view.name)
  if (left !== undefined && right !== undefined) return `${left}.${right}`
  return right ?? left
}

interface SchemaStructProperty {
  name: string
  valueText: string
}

/** Split a comma-separated list at depth zero (brackets, braces, parens and
 * string literals respected). */
function splitTopLevel(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let inString: string | undefined
  let escaped = false
  let current = ""
  for (const ch of text) {
    if (inString !== undefined) {
      current += ch
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === inString) inString = undefined
      continue
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inString = ch
      current += ch
      continue
    }
    if (ch === "(" || ch === "[" || ch === "{") depth += 1
    if (ch === ")" || ch === "]" || ch === "}") depth -= 1
    if (ch === "," && depth === 0) {
      parts.push(current)
      current = ""
      continue
    }
    current += ch
  }
  if (current.trim() !== "") parts.push(current)
  return parts
}

function topLevelComma(text: string): number {
  let depth = 0
  let inString: string | undefined
  let escaped = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inString !== undefined) {
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === inString) inString = undefined
      continue
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inString = ch
      continue
    }
    if (ch === "(" || ch === "[" || ch === "{") depth += 1
    if (ch === ")" || ch === "]" || ch === "}") depth -= 1
    if (ch === "," && depth === 0) return i
  }
  return -1
}


/** A union member's tag and fields read from its SCHEMA const initializer
 * (`const SubjectRef = Schema.TaggedStruct("SubjectRef", { … })` /
 * `Schema.Struct({ _tag: …, … })`). The checker's property table on these
 * schema-wrapper types hides the carried fields, so the declaration TEXT is
 * the reliable source (T-P1-17). */
function schemaMemberShape(
  ctx: TypeMapContext,
  member: CheckerType,
  tagField: string,
  at: Node,
  depth: number,
  memberName?: string,
): { tag: string; fields: TsirField[] } | undefined {
  const memberSymbol = certain(() => ctx.adapter.typeSymbol(member))
  const symbolName = memberName ?? (memberSymbol === undefined ? undefined : ctx.adapter.symbolName(memberSymbol))
  if (symbolName === undefined || symbolName === "") return undefined
  const constText = schemaConstTextOf(ctx, symbolName)
  if (constText === undefined) return undefined
  const trimmed = constText.trim()
  let tagValue: string | undefined
  let fields: TsirField[] = []
  if (trimmed.startsWith("Schema.TaggedStruct(")) {
    const tagged = schemaTaggedStruct(trimmed)
    if (tagged === undefined) return undefined
    tagValue = tagged.tag
    fields.push({ name: "_tag", type: { k: "lit", value: tagged.tag }, optional: false })
    for (const prop of tagged.props) {
      const mapped = mapSchemaTypeText(ctx, prop.valueText, at, depth + 1)
      if (mapped === undefined || isDiagnostic(mapped)) return undefined
      fields.push({ name: prop.name, type: mapped, optional: false })
    }
  } else if (trimmed.startsWith("Schema.Struct(")) {
    const props = schemaStructProperties(trimmed)
    if (props === undefined) return undefined
    for (const prop of props) {
      if (prop.name === tagField) {
        const rawTag = schemaLiteralValue(prop.valueText)
        if (typeof rawTag !== "string") return undefined
        tagValue = rawTag
        continue
      }
      const mapped = mapSchemaTypeText(ctx, prop.valueText, at, depth + 1)
      if (mapped === undefined || isDiagnostic(mapped)) return undefined
      fields.push({ name: prop.name, type: mapped, optional: false })
    }
    if (tagValue === undefined) return undefined
  } else {
    return undefined
  }
  return { tag: tagValue, fields }
}

function schemaStructProperties(structText: string): readonly SchemaStructProperty[] | undefined {
  const open = structText.indexOf("(")
  const close = structText.lastIndexOf(")")
  if (open === -1 || close <= open) return undefined
  const body = structText.slice(open + 1, close).trim()
  return schemaObjectProperties(body)
}

/** `Schema.TaggedStruct("Tag", { … })` read from its initializer text
 * (T-P2-52): the tag is the first argument as ONE whole quoted literal,
 * cooked (`"\uD800"` is one code unit, `"a\"b"` three), and the second
 * argument an object literal of plain or quoted keys. A non-literal tag, a
 * spread or computed field, a `_tag` field of its own, or any trailing text
 * (`.pipe(…)`) is outside the subset: `undefined`, which the callers refuse. */
function schemaTaggedStruct(text: string): { tag: string; props: readonly SchemaStructProperty[] } | undefined {
  const trimmed = text.trim()
  const head = "Schema.TaggedStruct("
  if (!trimmed.startsWith(head) || !trimmed.endsWith(")")) return undefined
  const inner = trimmed.slice(head.length, -1).trim()
  const comma = topLevelComma(inner)
  if (comma === -1) return undefined
  const tag = cookQuotedLiteral(inner.slice(0, comma).trim())
  if (tag === undefined) return undefined
  const props = schemaObjectProperties(inner.slice(comma + 1).trim())
  if (props === undefined || props.some((p) => p.name === "_tag")) return undefined
  return { tag, props }
}

function schemaObjectProperties(body: string): readonly SchemaStructProperty[] | undefined {
  if (!(body.startsWith("{") && body.endsWith("}"))) return undefined
  const inner = body.slice(1, -1)
  const out: SchemaStructProperty[] = []
  for (const part of splitTopLevel(inner)) {
    // The key is an identifier or ONE quoted literal, cooked (a quoted key
    // may hold `:`; its body is source text, T-P2-48). Anything else
    // (computed, numeric, shorthand) is outside the subset.
    const trimmed = part.trim()
    const quoted = /^("(?:[^"\\\n\r]|\\[\s\S])*"|'(?:[^'\\\n\r]|\\[\s\S])*')\s*:/.exec(trimmed)
    const plain = quoted === null ? /^([A-Za-z_$][A-Za-z0-9_$]*)\s*:/.exec(trimmed) : null
    const keyText = quoted?.[1] ?? plain?.[1]
    if (keyText === undefined) return undefined
    const name = quoted === null ? keyText : cookQuotedLiteral(keyText)
    const valueText = trimmed.slice((quoted ?? plain)![0].length).trim()
    if (name === undefined || name === "" || valueText === "") return undefined
    out.push({ name, valueText })
  }
  return out
}

function schemaLiteralValue(literalText: string): string | number | boolean | undefined {
  const open = literalText.indexOf("(")
  const close = literalText.lastIndexOf(")")
  if (open === -1 || close <= open) return undefined
  const raw = literalText.slice(open + 1, close).trim()
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw)
  if (raw === "true") return true
  if (raw === "false") return false
  // The quoted text is SOURCE: cooked, never its body (`"\uD800"` is one code
  // unit; T-P2-48). Anything not one whole literal is outside the subset.
  if (raw.startsWith('"') || raw.startsWith("'")) return cookQuotedLiteral(raw)
  return undefined
}

/** Schema value text → TsirType (T-P1-15). `undefined` = outside the
 * subset → the caller refuses with TSL-E103. */
function mapSchemaTypeText(
  ctx: TypeMapContext,
  text: string,
  at: Node,
  depth: number,
  resolving: Set<string> = new Set<string>(),
): TsirType | Diagnostic | undefined {
  if (depth > 16) return typeDiagnostic(ctx, "TSL-E118", at, "type nesting exceeded the mapper depth bound")
  const trimmed = text.trim()
  // Schema.Unknown and friends: name the construct in the refusal so the
  // residual census class is attributed per-shape (T-P1-17).
  if (trimmed.startsWith("Schema.Unknown")) {
    return typeDiagnostic(ctx, "TSL-E103", at, "Schema.Unknown field — the v0 dialect has no unknown")
  }
  // A bare identifier names a SIBLING schema const: resolve its initializer
  // recursively (cycles fail honestly — the resolving set refuses re-entry).
  if (/^[A-Z][A-Za-z0-9]*$/.test(trimmed)) {
    if (resolving.has(trimmed)) {
      return typeDiagnostic(ctx, "TSL-E103", at, `recursive schema const ${trimmed}`)
    }
    if (resolving.size > 16) return undefined
    const inner = schemaConstTextOf(ctx, trimmed)
    if (inner === undefined) return undefined
    const next = new Set(resolving)
    next.add(trimmed)
    return mapSchemaTypeText(ctx, inner, at, depth + 1, next)
  }
  if (trimmed === "Schema.String") return { k: "str" }
  if (trimmed === "Schema.Finite" || trimmed === "Schema.Number") return { k: "num" }
  if (trimmed === "Schema.Boolean") return { k: "bool" }
  if (trimmed.startsWith("Schema.Literal(")) {
    const value = schemaLiteralValue(trimmed)
    if (value === undefined) return undefined
    return { k: "lit", value }
  }
  if (trimmed.startsWith("Schema.Array(")) {
    const inner = trimmed.slice("Schema.Array(".length, -1).trim()
    const mapped = mapSchemaTypeText(ctx, inner, at, depth + 1)
    if (mapped === undefined || isDiagnostic(mapped)) return mapped
    return { k: "array", elem: mapped, readonly: false }
  }
  // A Struct or TaggedStruct used as a FIELD (or reached through an
  // identifier) is the record the checker path gives the field's type
  // (`objectRecordOf`): a collected union's variant, a named interface, or
  // the anonymous record of these fields. A TaggedStruct carries its cooked
  // tag as a `_tag` literal field, as its `.Type` does (T-P2-62).
  let fields: TsirField[] | undefined
  let props: readonly SchemaStructProperty[] | undefined
  const constructor = trimmed.startsWith("Schema.TaggedStruct(") ? "Schema.TaggedStruct" : "Schema.Struct"
  if (trimmed.startsWith("Schema.TaggedStruct(")) {
    const tagged = schemaTaggedStruct(trimmed)
    if (tagged === undefined) return undefined
    fields = [{ name: "_tag", type: { k: "lit", value: tagged.tag }, optional: false }]
    props = tagged.props
  } else if (trimmed.startsWith("Schema.Struct(")) {
    props = schemaStructProperties(trimmed)
    if (props === undefined) return undefined
    fields = []
  }
  if (fields === undefined || props === undefined) return undefined
  for (const prop of props) {
    const mapped = mapSchemaTypeText(ctx, prop.valueText, at, depth + 1, resolving)
    if (mapped === undefined) {
      return typeDiagnostic(ctx, "TSL-E103", at, `${constructor} property ${prop.name}: outside the schema subset`)
    }
    if (isDiagnostic(mapped)) return mapped
    fields.push({ name: prop.name, type: mapped, optional: false })
  }
  const record = objectRecordOf(ctx, fields, at)
  if (isDiagnostic(record)) return record
  return { k: "ref", decl: record }
}

function schemaConstTextOf(ctx: TypeMapContext, head: string): string | undefined {
  for (const statement of ctx.sourceFile.statements ?? []) {
    if (statement.kind !== SyntaxKind.VariableStatement) continue
    for (const declaration of (statement as VariableStatement).declarationList.declarations) {
      const nameNode: Node | undefined = declaration.name
      if (nameNode === undefined || propertyNameOf(ctx.adapter, nameNode) !== head) continue
      const initializer: Node | undefined = declaration.initializer
      if (initializer === undefined) return undefined
      return certain(() => ctx.adapter.nodeText(initializer))
    }
  }
  return undefined
}

function mapSchemaUnionMembers(
  ctx: TypeMapContext,
  unionText: string,
  at: Node,
  depth: number,
  nameHint?: string,
  resolving: Set<string> = new Set<string>(),
): TsirType | Diagnostic {
  // Schema.Union([m1, m2, …]) — the members array literal between the
  // outer parens' first "[" and its matching "]".
  const openBracket = unionText.indexOf("[")
  const closeParen = unionText.lastIndexOf(")")
  if (openBracket === -1 || closeParen <= openBracket) {
    return typeDiagnostic(ctx, "TSL-E103", at, "Schema.Union without a member array literal")
  }
  const arrayText = unionText.slice(openBracket + 1, unionText.lastIndexOf("]", closeParen))
  const memberTexts = splitTopLevel(arrayText)
  const tagField = "_tag"
  const tagValues: string[] = []
  const memberList: (readonly SchemaStructProperty[])[] = []
  for (const memberText of memberTexts) {
    let props = schemaStructProperties(memberText.trim())
    // A TaggedStruct member carries its tag as a cooked VALUE (T-P2-52),
    // never re-encoded as text.
    let taggedTag: string | undefined
    if (props === undefined) {
      // Identifier member: the sibling const's own initializer is the
      // member shape (Schema.Struct) or a nested union (mapped as a named
      // union ref). Cycles refuse honestly via the resolving set.
      const trimmedMember = memberText.trim()
      if (/^[A-Z][A-Za-z0-9]*$/.test(trimmedMember) && !resolving.has(trimmedMember)) {
        const inner = schemaConstTextOf(ctx, trimmedMember)
        if (inner !== undefined && inner.startsWith("Schema.Union(")) {
          const next = new Set(resolving)
          next.add(trimmedMember)
          const nested = mapSchemaUnionMembers(ctx, inner, at, depth + 1, trimmedMember, next)
          if (isDiagnostic(nested)) {
            memberList.length = 0
            break
          }
          const unionDecl = caches(ctx).decls.get((nested as { k: "ref"; decl: string }).decl)
          const tagOfNested = unionDecl !== undefined && unionDecl.k === "union" ? unionDecl.tagField : "_tag"
          void tagOfNested
          // A nested union member keeps its OWN union: the outer union
          // records a variant per nested tag is ambiguous — refuse with a
          // sharp detail instead of guessing.
          memberList.length = 0
          break
        }
        if (inner !== undefined && inner.startsWith("Schema.TaggedStruct(")) {
          // The member const carries its tag as the first argument.
          const tagged = schemaTaggedStruct(inner)
          props = tagged?.props
          taggedTag = tagged?.tag
        } else if (inner !== undefined && inner.startsWith("Schema.Struct(")) {
          props = schemaStructProperties(inner.trim())
        }
      }
    }
    if (props === undefined) {
      memberList.length = 0
      break
    }
    const tagProperty = props.find((p) => p.name === tagField)
    const tagValue: string | number | boolean | undefined =
      taggedTag ?? (tagProperty === undefined ? undefined : schemaLiteralValue(tagProperty.valueText))
    if (typeof tagValue !== "string" || tagValues.includes(tagValue)) {
      tagValues.length = 0
      break
    }
    tagValues.push(tagValue)
    memberList.push(props)
  }
  if (memberList.length === 0) {
    return typeDiagnostic(ctx, "TSL-E103", at, "Schema.Union without literal _tag members")
  }
  const name = nameHint ?? synthesizedName("Union", tagValues)
  // As in `mapDiscriminatedUnion`: only a named union has its id before its members map.
  const namedId = nameHint === undefined ? undefined : declIdOrRefusal(ctx, ctx.sourceFile, name, at)
  if (namedId !== undefined && isDiagnostic(namedId)) return namedId
  if (namedId !== undefined) caches(ctx).ids.set(name, namedId)
  const variants: TsirVariant[] = []
  const tags: string[] = []
  const memberDecls: TsirTypeDecl[] = []
  // This path has no transaction: a refusal undoes the pre-registered name and the variant names reserved so far.
  const abandon = (): void => {
    if (namedId !== undefined) caches(ctx).ids.delete(name)
    for (const decl of memberDecls) caches(ctx).reservedNames.delete(decl.name)
  }
  for (const [index, props] of memberList.entries()) {
    const fields: TsirField[] = []
    let usable = true
    for (const prop of props) {
      if (prop.name === tagField) continue
      const mapped = mapSchemaTypeText(ctx, prop.valueText, at, depth + 1, resolving)
      if (mapped === undefined) {
        usable = false
        break
      }
      if (isDiagnostic(mapped)) {
        usable = false
        break
      }
      fields.push({ name: prop.name, type: mapped, optional: false })
    }
    if (!usable) {
      abandon()
      const tagValue = tagValues[index] ?? "?"
      return typeDiagnostic(ctx, "TSL-E103", at, `Schema.Union member ${tagValue} has a property outside the schema subset`)
    }
    const tagValue = tagValues[index]!
    const variantRecord = variantRecordIdentity(ctx, nameHint, namedId, tagValue, fields, at)
    if (isDiagnostic(variantRecord)) {
      abandon()
      return variantRecord
    }
    const { id: recordId, name: recordName } = variantRecord
    variants.push({ tag: tagValue, record: recordId })
    tags.push(tagValue)
    memberDecls.push({ k: "record", id: recordId, name: recordName, fields, exact: true })
  }
  const identity = unionIdentity(ctx, nameHint, name, tagField, variants, at)
  if (isDiagnostic(identity)) {
    abandon()
    return identity
  }
  const taken = registerVariantRecords(ctx, namedId, variants, memberDecls, at, [])
  if (taken !== undefined) {
    abandon()
    return taken
  }
  caches(ctx).ids.set(identity.name, identity.id)
  declareType(ctx, { k: "union", id: identity.id, name: identity.name, tagField, variants }, at)
  return { k: "ref", decl: identity.id }
}

// --- end Schema.Union-derived alias targets// --- end Schema.Union-derived alias targets ---------------------------------
