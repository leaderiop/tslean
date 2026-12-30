import { declEdges, forEachNode } from "@ts-lean/tsir"
import { spanOf } from "../span.ts"
import type { Diagnostic, SourceSpan } from "@ts-lean/tsir"
import { holdsUnknown } from "../unknown-holders.ts"
import type { TsirField, TsirTag, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import type { CheckerAdapter, Node, SourceFile, TypeRef } from "../tsapi.ts"
import { type CheckerPanicError, SyntaxKind, certain } from "../tsapi.ts"
import { findEmbeddedDiagnostic } from "../lower/context.ts"
import { declaredTypeNames, namesAType } from "./naming.ts"
import { noteRecord } from "./declared-values.ts"
import { mapType, nameSpelledAt } from "./map-type.ts"
import { fieldSignature, repeatedExpansion } from "./structural.ts"
import type { GenericInstance } from "./structural.ts"
import { importedRecordClasses, isErrorClassShape, isRecordClassRefusal, recordClassShape } from "./classes.ts"
import { notePrototypeKeys } from "../ownership/exact.ts"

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
  readonly state: number
  /** False once a rollback to an earlier mark undid the writes this one stands after (its state is gone). */
  alive: boolean
}

/** The mapper's undo journal (T-CHK-45, C09.48): every write to a journaled cache appends the step that undoes it, a
 * checkpoint is a position, and a rollback replays the steps back to that position. A checkpoint costs O(1) and a
 * rollback the writes made since, where the copy it replaces cost the size of every cache, once per top-level
 * declaration (N x M on a module of N types and M declarations). */
class UndoJournal {
  /** The identity of what the caches hold: a new number after each write that a mapping can read, the old one again after the
   * rollback that restores what they held. */
  #state = 0
  #states = 0
  readonly #steps: Undo[] = []
  /** The marks a rollback may still reach, by ascending position. */
  readonly #marks: JournalMark[] = []

  get state(): number {
    return this.#state
  }

  /** `unread`: no mapping reads what was written, so the state is the same. */
  record(undo: Undo, unread: boolean): void {
    if (!unread) this.#state = ++this.#states
    // Before the first checkpoint nothing can roll back, so nothing is kept.
    if (this.#marks.length > 0) this.#steps.push(undo)
  }

  mark(): JournalMark {
    const mark: JournalMark = { position: this.#steps.length, state: this.#state, alive: true }
    this.#marks.push(mark)
    return mark
  }

  /** Undo every write made since `mark`. Marks taken after it, past its position, are dead from now on: the copy-based
   * checkpoint could restore one of those again, the journal cannot, so that is an error rather than a wrong state. */
  rollback(mark: JournalMark): void {
    if (!mark.alive) throw new Error("TypeMapCheckpoint was undone by a rollback to an earlier checkpoint")
    while (this.#steps.length > mark.position) this.#steps.pop()!()
    this.#state = mark.state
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
  /** Another number after each write and each undo: what was read at one number holds as long as it is the same. */
  revision = 0
  readonly #changed: ((key: K, before: V | undefined, after: V | undefined) => void) | undefined
  readonly #unread: boolean

  constructor(journal: UndoJournal, { changed, unread = false }: { readonly changed?: (key: K, before: V | undefined, after: V | undefined) => void; readonly unread?: boolean } = {}) {
    super()
    this.#journal = journal
    this.#changed = changed
    this.#unread = unread
  }

  override set(key: K, value: V): this {
    const had = super.has(key)
    const before = super.get(key)
    if (had && Object.is(before, value)) return this
    this.#put(key, value, had ? undefined : this.#nextRank++)
    this.#journal.record(had ? () => this.#put(key, before as V, undefined) : () => this.#remove(key), this.#unread)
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
    }, this.#unread)
    return true
  }

  override clear(): void {
    for (const key of [...super.keys()]) this.delete(key)
  }

  /** The rank that the next new key gets. */
  get nextRank(): number {
    return this.#nextRank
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
    this.revision++
    this.#changed?.(key, before, value)
  }

  #remove(key: K): void {
    const before = super.get(key)
    super.delete(key)
    this.#ranks.delete(key)
    this.revision++
    this.#changed?.(key, before, undefined)
  }
}

/** A `Set` whose writes are journaled, like `JournaledMap`. */
class JournaledSet<V> extends Set<V> {
  readonly #journal: UndoJournal
  readonly #ranks = new Map<V, number>()
  #nextRank = 0
  readonly #unread: boolean

  constructor(journal: UndoJournal, { unread = false }: { readonly unread?: boolean } = {}) {
    super()
    this.#journal = journal
    this.#unread = unread
  }

  override add(value: V): this {
    if (super.has(value)) return this
    this.#ranks.set(value, this.#nextRank++)
    super.add(value)
    this.#journal.record(() => {
      super.delete(value)
      this.#ranks.delete(value)
    }, this.#unread)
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
    }, this.#unread)
    return true
  }

  override clear(): void {
    for (const value of [...super.values()]) this.delete(value)
  }
}

/** A `Map` that outlives every rollback, and says when it is written. */
class LastingMap<K, V> extends Map<K, V> {
  readonly #written: () => void

  constructor(written: () => void) {
    super()
    this.#written = written
  }

  override set(key: K, value: V): this {
    this.#written()
    return super.set(key, value)
  }

  override delete(key: K): boolean {
    this.#written()
    return super.delete(key)
  }

  override clear(): void {
    this.#written()
    super.clear()
  }
}

/** A `Set` that outlives every rollback, and says when it is written. */
class LastingSet<V> extends Set<V> {
  readonly #written: () => void

  constructor(written: () => void) {
    super()
    this.#written = written
  }

  override add(value: V): this {
    this.#written()
    return super.add(value)
  }

  override delete(value: V): boolean {
    this.#written()
    return super.delete(value)
  }

  override clear(): void {
    this.#written()
    super.clear()
  }
}

/** A declaration's site (T-P0-27): the span the declaration is reported at, and whether it is the declaration's own
 * top-level statement (a named type), which no other site replaces. */
interface DeclSite {
  readonly span: SourceSpan
  readonly statement: boolean
}

/** A member of a union that is a class (T-P6-103): its tag, its type, and the node the union was mapped at. */
export interface ClassMember {
  readonly tag: TsirTag
  readonly type: CheckerType
  readonly at: Node
}

type AnswerKind = "adapted" | "structural"

/** A record its fields alone decided: all fields of the object type, those the record leaves out among them. */
export interface ShapeRecord {
  /** Whether it is an instantiation of a generic interface, which is a union's variant but never another interface (T-P6-208). */
  readonly instance: boolean
  readonly fields: readonly TsirField[]
}

/** What a type was mapped to, and what that answer depends on ({@link mappedOnce}). */
interface Answer {
  readonly mapped: TsirType
  readonly state: number
  readonly typeBindings: TypeMapContext["typeBindings"]
  readonly instantiateConditional: TypeMapContext["instantiateConditional"]
  /** The alias `at` names where the type was mapped ({@link aliasNamedAt}). */
  readonly alias: string | undefined
  /** How many levels below its own the mapping went: the depth bound refuses the type where it does not have them. */
  readonly height: number
  /** The object types the mapping asked the expansions under way about. */
  readonly asked: ReadonlyMap<number, GenericInstance | undefined>
  /** Those of them that were being expanded around it: it refers to each, and expands every other. */
  readonly within: ReadonlySet<number>
  /** The declarations whose site the mapping noted. */
  readonly noted: ReadonlySet<string>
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
  /** The unions that have a record as a variant: record id → union ids. */
  readonly #unionsWith = new Map<string, Set<string>>()
  /** The ids of the registered unions. */
  readonly #unions = new Set<string>()
  /** The ids of the registered records by their field signature (`fieldSignature`). */
  readonly #recordsByShape = new Map<string, Set<string>>()
  /** The declarations that mention each id (T-P6-484): mentioned id → ids of declarations. */
  readonly #mentioning = new Map<string, Set<string>>()
  /** How many names of `ids` map to each decl id (a decl is NAMED when the count is positive). */
  readonly #namedCount = new Map<TypeId, number>()
  /** Declaration cache: decl id → decl. */
  readonly decls: JournaledMap<string, TsirTypeDecl> = new JournaledMap<string, TsirTypeDecl>(this.#journal, {
    changed: (id, before, after) => {
      if (before !== undefined) this.#unindexDecl(id, before)
      if (after !== undefined) this.#indexDecl(id, after)
    },
  })
  /** The key of the tuple or function type that has each name a type is written once under (`withOwnName`), and the whole key of the
   * instantiation that has each name (`instanceDeclId`). Not journaled: which type a name was given to is no choice that an undone mapping takes
   * back. */
  readonly sharedNames: Map<string, string> = new Map()
  /** Declaration symbol name → decl id (recursive types ref their own decl id
   * instead of re-expanding). */
  readonly ids: Map<string, TypeId> = new JournaledMap<string, TypeId>(this.#journal, {
    changed: (_name, before, after) => {
      if (before !== undefined) {
        const count = this.#namedCount.get(before)! - 1
        if (count === 0) this.#namedCount.delete(before)
        else this.#namedCount.set(before, count)
      }
      if (after !== undefined) this.#namedCount.set(after, (this.#namedCount.get(after) ?? 0) + 1)
    },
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
  /** The declarations of the enums the collection refused, every part of each, those another file declares included (T-P6-200:
   * two scripts, or a `declare module` block, can each declare a part of one enum). A type of the enum or of one of its
   * members re-refuses with TSL-E114 wherever it is met (`refusedEnumUse`). Declarations, never names: another enum may have a
   * member, or be, of the same name (T-P6-205). */
  readonly refusedEnums: Set<Node> = new JournaledSet<Node>(this.#journal)
  /** Names of the declarations the collection set aside after a contained checker panic (T-CHK-13): every reference to one,
   * whichever way its type is reached (an alias to a union, an intersection, an object), resolves to the refusal in `aliases`
   * and is never mapped around the hole. Empty unless a panic was contained, so the hot path reads nothing extra. */
  readonly unreadable: Set<string> = new JournaledSet<string>(this.#journal)
  /** Names chosen for the variant records of a named union before it registers them (T-P2-51): another union, or an enum, mapped
   * in between must not choose one of them. */
  readonly reservedNames: Set<string> = new JournaledSet<string>(this.#journal)
  /** The admitted record classes (T-P6-05): the record's id `t:<file>#<Class>` → the class name and the keys of its readonly
   * fields, the only members the record holds (a method is the function `Class.method` over `self`). */
  readonly recordClasses: Map<TypeId, RecordClassMembers> = new JournaledMap<TypeId, RecordClassMembers>(this.#journal)
  /** The class members of each registered union (T-P6-103): a variant's record is the union's own, keyed by its fields, and
   * names no class. Two unions of the same variants are one declaration, so a tag can have several. The types are kept, not
   * the classes' records: asking for a class of another module while this one's types are collected could start that
   * module's collection inside an import cycle. */
  readonly classMembers: Map<TypeId, readonly ClassMember[]> = new JournaledMap<TypeId, readonly ClassMember[]>(this.#journal)
  /** Checker type ids of the object types being expanded in place right now
   * (recursion guard of `mapObject`). `unread`: the state of the caches does not say which they are, so each answer names the types it
   * asked this about ({@link asked}), and is taken only where it would be told the same ({@link sameExpansions}). */
  readonly expanding: Set<number> = new JournaledSet<number>(this.#journal, { unread: true })
  /** The instantiations of a generic interface being expanded in place right now (T-P0-31): checker type id → the
   * generic's symbol id and the instantiation's type arguments. Read to refuse polymorphic recursion. `unread`, as {@link expanding}: a
   * kept answer asks again, for each instantiation it expanded, whether it repeats one of these. */
  readonly expandingInstances: Map<number, GenericInstance> = new JournaledMap<number, GenericInstance>(this.#journal, { unread: true })
  /** The declaration chosen for an instantiation of a generic interface that re-entered itself while it was being
   * expanded (T-P0-31): checker type id → the instantiation's declaration id, registered when the outer expansion ends. */
  readonly recursiveInstances: Map<number, TypeId> = new JournaledMap<number, TypeId>(this.#journal)
  /** The registered declarations of recursive generic instantiations (T-P0-31): checker type id → declaration id, so a
   * later mention of the same instantiation is a `ref`, never a second expansion. */
  readonly instances: Map<number, TypeId> = new JournaledMap<number, TypeId>(this.#journal)
  /** What the collection chose for each tagged union an alias of the module declares, by the alias's name, before any field maps
   * (T-P6-208): the record of the variant of each tag (`chooseVariants`). */
  readonly chosenVariants: Map<string, ReadonlyMap<TsirTag, { readonly id: TypeId; readonly name: string }>> = new JournaledMap(this.#journal)
  /** The refusal of each alias that did not map, by its name (T-P6-208). A later use of the union it declares is refused with it,
   * never mapped again: its members have no variant. */
  readonly refusedUnions: Map<string, Diagnostic> = new JournaledMap<string, Diagnostic>(this.#journal)
  /** The declaration that each object type and union was mapped to, by its checker type id: what other modules are told of the types
   * that stay in this one (T-P6-413). No mapping of this module reads it. */
  readonly declared: Map<number, TypeId> = new JournaledMap<number, TypeId>(this.#journal, { unread: true })
  /** What the module knows of the types that stay in other modules (`knowOtherModules`, T-P6-413). Written once, before the module's
   * own types are collected, so no rollback concerns it. */
  readonly foreign: ForeignTypes = {
    ids: new Set(), named: new Set(), bySymbol: new Map(), byType: new Map(), unions: new Map(), refusedTypes: new Map(), refusedUnions: new Map(), cyclic: new Set(), failed: undefined,
  }
  /** The records that their fields alone decided, by id. A later declaration may have the same fields (`unsettledRecords`). */
  readonly shapeRecords: Map<TypeId, ShapeRecord> = new JournaledMap(this.#journal)
  /** What an earlier collection pass found for the records of `shapeRecords` once every declaration was mapped (T-P6-208): the
   * variant of a union it kept, or the interface, with the same fields. It is refused in no later pass: it refers to what the
   * record in its place referred to. Not journaled: it outlives the rollback of the pass that found it, so a write to it forgets
   * the {@link answers} instead. */
  readonly settledRecords: Map<TypeId, TypeId> = new LastingMap<TypeId, TypeId>(() => this.#forgetAnswers())
  /** The unions whose variant record an object type has claimed (`variantRecordOf`, T-P2-77), or chosen before a union with
   * a variant whose name was taken (`chooseVariants`, T-P6-208). After a collection pass,
   * one that the pass refused (positivity, a transitive refusal) makes `collectTypeDecls` run the pass again with it
   * unclaimable. */
  readonly claimedUnions: Set<TypeId> = new JournaledSet<TypeId>(this.#journal)
  /** Unions refused by an earlier collection pass after an object type claimed one of their variants (T-P2-77): no object
   * type claims them, in either declaration order, as the checker path does not once the refusal has removed them. Not
   * journaled, as {@link settledRecords}. */
  readonly unclaimableUnions: Set<TypeId> = new LastingSet<TypeId>(() => this.#forgetAnswers())
  /** The unions a member type literal is a variant of (T-P2-82): the checker symbol id of a registered union's member →
   * the ids of the unions that registered it. A value of `N` narrowed to a member has the type of `N`'s own member (the
   * same declaration, hence the same symbol), so it is `N`'s variant record even when a union declared earlier has a
   * member of the same shape. The symbol, not the type object, keys it: the checker may hand out a distinct type object
   * per acquisition path. */
  readonly memberUnions: Map<number, readonly TypeId[]> = new JournaledMap<number, readonly TypeId[]>(this.#journal)
  /** The variant record of each member of a declared union (T-P6-208): the member's checker type id → the unions of
   * `chosenVariants` that have it, in source order, each with the record of its variant. An entry of a union the collection refused
   * stays: the union has left `ids` (`declaredVariantOf`). */
  readonly variantRecords: Map<number, readonly { readonly union: TypeId; readonly record: TypeId }[]> = new JournaledMap(this.#journal)
  /** Where each registered declaration comes from (T-P0-27, EL-COMP-005 §2): decl id → its site ({@link noteDeclSite}).
   * Kept beside `decls`, never in a declaration: the mapper compares declarations by content (an instantiation mapped
   * twice, a re-mapped union), and a span is a location, not content. */
  readonly sites: Map<string, DeclSite> = new JournaledMap<string, DeclSite>(this.#journal, { unread: true })
  /** Why a type that others may already refer to is not declared: its first refusal, by its id ({@link noteRefusedType}). Not
   * journaled: no mapping reads it, and a rollback does not make the refusal wrong. */
  readonly refusedIds = new Map<string, Diagnostic>()
  /** Declaration-level refusals collected during `collectTypeDecls`:
   * classes, non-string enums, positivity, unresolvable aliases. */
  readonly diagnostics: Diagnostic[] = []
  /** What types were mapped to ({@link mappedOnce}): one table for the types of a library adapter and one for all others. Not
   * journaled: each answer names the state of the caches it holds in. */
  readonly answers: Readonly<Record<AnswerKind, Map<number, Answer>>> = { adapted: new Map(), structural: new Map() }
  /** The deepest nesting the mapping under way has reached, and the declarations it has noted a site of: not those a rollback
   * removed. */
  reached = 0
  noted: Set<string> = this.noting()
  /** The object types the mapping under way has asked the expansions about, with the instantiation each is. A rollback takes none
   * back: what the trial was told decided that it was undone. */
  asked: Map<number, GenericInstance | undefined> = new Map()
  /** How many types were refused so far. */
  refused = 0

  #forgetAnswers(): void {
    for (const table of Object.values(this.answers)) table.clear()
  }

  noting(): Set<string> {
    return new JournaledSet<string>(this.#journal, { unread: true })
  }

  /** What the caches hold, as a number: the same number is the same content. */
  get state(): number {
    return this.#journal.state
  }

  #indexDecl(id: string, decl: TsirTypeDecl): void {
    for (const { id: mentioned } of declEdges(decl)) {
      let users = this.#mentioning.get(mentioned)
      if (users === undefined) this.#mentioning.set(mentioned, (users = new Set()))
      users.add(id)
    }
    if (decl.k === "union") {
      this.#unions.add(id)
      for (const variant of decl.variants) {
        let unions = this.#unionsWith.get(variant.record)
        if (unions === undefined) this.#unionsWith.set(variant.record, (unions = new Set()))
        unions.add(id)
      }
    } else if (decl.k === "record") {
      const signature = fieldSignature(decl.fields)
      let records = this.#recordsByShape.get(signature)
      if (records === undefined) this.#recordsByShape.set(signature, (records = new Set()))
      records.add(id)
    }
  }

  #unindexDecl(id: string, decl: TsirTypeDecl): void {
    for (const { id: mentioned } of declEdges(decl)) {
      const users = this.#mentioning.get(mentioned)
      users?.delete(id)
      if (users?.size === 0) this.#mentioning.delete(mentioned)
    }
    if (decl.k === "union") {
      this.#unions.delete(id)
      for (const variant of decl.variants) {
        const unions = this.#unionsWith.get(variant.record)
        unions?.delete(id)
        if (unions?.size === 0) this.#unionsWith.delete(variant.record)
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
    return this.#namedCount.has(id) || this.foreign.named.has(id)
  }

  /** The registered declarations on a cycle with `id`, itself among them; none where it is on no cycle. Only what leads to it is looked at,
   * so a type that nothing mentions yet costs nothing, however many are registered (T-P6-484). */
  cycleOf(id: string): ReadonlyMap<string, TsirTypeDecl> {
    const leading = new Set(this.#mentioning.get(id) ?? [])
    // A set is walked with what is added to it on the way.
    for (const user of leading) for (const next of this.#mentioning.get(user) ?? []) leading.add(next)
    const cycle = new Map<string, TsirTypeDecl>()
    if (!leading.has(id)) return cycle
    const open = [id]
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      if (cycle.has(at) || !leading.has(at)) continue
      const decl = this.decls.get(at)!
      cycle.set(at, decl)
      for (const edge of declEdges(decl)) open.push(edge.id)
    }
    return cycle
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
    return this.#unionsWith.get(record) ?? []
  }

  checkpoint(): TypeMapCheckpoint {
    const snapshot: CheckpointData = { owner: this, mark: this.#journal.mark(), nextDecl: this.decls.nextRank, atDiagnostics: this.diagnostics.length }
    return snapshot as unknown as TypeMapCheckpoint
  }

  declaredSince(checkpoint: TypeMapCheckpoint, id: string): boolean {
    const rank = this.decls.rankOf(id)
    return rank !== undefined && rank >= (checkpoint as unknown as CheckpointData).nextDecl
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

/** A named type that its module refuses. */
export interface RefusedType {
  readonly name: string
  readonly module: string
  readonly cause: Diagnostic
}

/** The types that stay in other modules: the ids of the declarations, those that have a name, and the declaration of a type by its
 * symbol, by its own checker id or by the members of the union it is. */
interface ForeignTypes {
  readonly ids: Set<string>
  readonly named: Set<TypeId>
  readonly bySymbol: Map<number, TypeId>
  readonly byType: Map<number, TypeId>
  readonly unions: Map<string, TypeId>
  readonly refusedTypes: Map<number, RefusedType>
  readonly refusedUnions: Map<string, RefusedType>
  /** The modules on a cycle of modules whose types name each other: they give nothing. */
  readonly cyclic: Set<SourceFile>
  /** The failure of the checker on one of the modules it reaches. */
  failed: CheckerPanicError | undefined
}

interface CheckpointData {
  readonly owner: TypeMapCaches
  readonly mark: JournalMark
  /** The rank of the first declaration registered after it. */
  readonly nextDecl: number
  readonly atDiagnostics: number
}

declare const checkpointBrand: unique symbol
/** An opaque token of the mapper's state, from `checkpointTypeMap`. */
export type TypeMapCheckpoint = { readonly [checkpointBrand]: true }

const cachesOf = new WeakMap<TypeMapContext, TypeMapCaches>()

export function caches(ctx: TypeMapContext): TypeMapCaches {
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

/** Whether a registered declaration is one of another module, which only that module declares (T-P6-413). */
export const isOfAnotherModule = (ctx: TypeMapContext, id: string): boolean => caches(ctx).foreign.ids.has(id)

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

/** The ids of the registered unions that have the record `record` as a variant: an index the mapper keeps, not a walk of every
 * declaration. */
export function unionsWithVariant(ctx: TypeMapContext, record: string): Iterable<string> {
  return caches(ctx).unionsWithVariant(record)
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

/** Notes a class among the members of the registered union `union` (T-P6-103), once per type. */
export function noteClassMember(ctx: TypeMapContext, union: TypeId, member: ClassMember): void {
  const known = caches(ctx).classMembers.get(union) ?? []
  const id = ctx.adapter.typeId(member.type)
  if (known.some((entry) => ctx.adapter.typeId(entry.type) === id)) return
  caches(ctx).classMembers.set(union, [...known, member])
}

/** The admitted record classes the variant of `union` with the tag `tag` stands for (T-P6-103). */
export function variantClassesOf(ctx: TypeMapContext, union: TypeId, tag: TsirTag): readonly RecordClassMembers[] {
  return (caches(ctx).classMembers.get(union) ?? []).filter((member) => member.tag === tag).flatMap(({ type, at }) => {
    const mapped = mapTypeDetached(ctx, type, at)
    const cls = mapped?.k === "ref" ? recordClassOf(ctx, mapped.decl) : undefined
    return cls === undefined ? [] : [cls]
  })
}

/** The one writer outside the mapper (the Effect library adapter's data-class
 * records): registers a declaration, idempotent by id; a rollback undoes it. */
export function registerDeclaration(ctx: TypeMapContext, decl: TsirTypeDecl): void {
  if (decl.k === "record") noteRecord(ctx.adapter, decl.id, decl.fields)
  caches(ctx).decls.set(decl.id, decl)
}

/** Records `at` as a site of the declaration `id` (T-P0-27). A named declaration's own top-level statement
 * (`statement`) is its site for good. Any other site (where the mapper maps a type to a synthesized declaration: an
 * inline object type, a literal union, a variant member, a generic instantiation, registered there or re-used,
 * {@link noteReusedSites}) is kept when it is the earliest in source order of
 * those met so far (the smaller start, then the smaller end), so the order the mapper happens to visit types in does
 * not decide which one a declaration reports. A node of another file is no site: a declaration of this module is
 * reported in its own file (EL-COMP-005 §2). Journaled like `decls`: a rollback forgets the sites it undoes. */
export function noteDeclSite(ctx: TypeMapContext, id: string, at: Node, statement = false): void {
  const sites = caches(ctx).sites
  caches(ctx).noted.add(id)
  const known = sites.get(id)
  if (known?.statement === true) return
  const file = certain(() => ctx.adapter.sourceFileOf(at))
  if (file?.fileName !== ctx.sourceFile.fileName) return
  const start = at.getStart(ctx.sourceFile)
  const end = at.getEnd()
  if (!statement && known !== undefined && (known.span.start < start || (known.span.start === start && known.span.end <= end))) return
  sites.set(id, { span: spanOf(at, ctx.sourceFile, ctx.repoRoot), statement })
}

/** The own alias whose name `at` spells, which {@link mapType} takes for the type `at` names. */
function aliasNamedAt(ctx: TypeMapContext, at: Node): string | undefined {
  if (!namesAType(ctx.adapter, at)) return undefined
  const spelled = nameSpelledAt(ctx.adapter, at)
  return caches(ctx).aliases.has(spelled) ? spelled : undefined
}

/** Whether the expansions under way tell the mapping of `answer` what they told it: that the types it refers to are being expanded, that
 * no other it asked about is, and that no instantiation it expands repeats one of theirs at a larger argument. */
function sameExpansions(ctx: TypeMapContext, { asked, within }: Answer): boolean {
  const { expanding, expandingInstances } = caches(ctx)
  for (const id of within) if (!expanding.has(id)) return false
  for (const id of expanding) if (asked.has(id) && !within.has(id)) return false
  if (expandingInstances.size === 0) return true
  for (const [id, instance] of asked) {
    if (instance !== undefined && !within.has(id) && repeatedExpansion(ctx, instance)) return false
  }
  return true
}

/** `map()`, the mapping of `type`, unless the type was mapped before and a second mapping would give the same: a type that several
 * fields mention is mapped once, and not once per path that leads to it, which are exponentially many in the depth of types that
 * mention another twice (T-P6-380).
 *
 * An answer is taken only where all that its mapping read is the same. What {@link mapType} and what it calls read, and how the
 * answer holds it:
 *
 * - The type, and what the checker and the syntax say of it and of the program: they do not change. So are the tables that hold only
 *   that (`declaredTypeNames`, the union aliases, the service table, the facts of the library types,
 *   the string literals).
 * - The caches: `state`, the number of what they hold. A write is a new number unless its cache is declared `unread`, so a new cache is
 *   held by default. A mapping that wrote is not kept: what it wrote would be missing.
 * - `settledRecords` and `unclaimableUnions`, which outlive a rollback and with it the number: a write forgets every answer.
 * - `typeBindings` and `instantiateConditional`: they are part of the answer.
 * - `at`: the alias it names is part of the answer. Else it is where a refusal and a site are, and no more.
 * - The depth: `height`, for the bound. (An opaque library type maps its arguments from depth 0: they count from there, so the height is
 *   at least what it needs.)
 * - The expansions under way (`expanding`, `expandingInstances`): `asked` and `within`, asked again by {@link sameExpansions}.
 * - The collection of another module, which refuses its classes until it is done: only a refusal depends on it.
 *
 * What a mapping refuses: a refusal is located, and it can come from the depth, from an expansion or from another module's collection,
 * so it is not kept. Nor is an answer whose mapping met one and mapped to something else (the name of an instantiation, a library
 * type, the array or the `Date` of a union, a trial that was undone): {@link mapType} counts each refusal, whatever its
 * reason, so no place that drops one has to say so. A panic of the checker is thrown through here, and nothing is kept.
 *
 * What a mapping writes beside the caches: the sites it notes (`noted`: a taken answer notes `at` too), and the data class of a record
 * and the record class of another module, which are written for good under the record they belong to. */
export function mappedOnce<A extends TsirType | Diagnostic | undefined>(ctx: TypeMapContext, kind: AnswerKind, type: CheckerType, at: Node, depth: number, maxDepth: number, map: () => A): A | TsirType {
  const own = caches(ctx)
  const answers = own.answers[kind]
  const id = ctx.adapter.typeId(type)
  const { state } = own
  const { typeBindings, instantiateConditional } = ctx
  const known = answers.get(id)
  if (
    known !== undefined && known.state === state && known.typeBindings === typeBindings && known.instantiateConditional === instantiateConditional &&
    depth + known.height <= maxDepth && known.alias === aliasNamedAt(ctx, at) && sameExpansions(ctx, known)
  ) {
    own.reached = Math.max(own.reached, depth + known.height)
    for (const decl of known.noted) noteDeclSite(ctx, decl, at)
    for (const [object, instance] of known.asked) own.asked.set(object, instance)
    return known.mapped
  }
  const outer = { reached: own.reached, noted: own.noted, asked: own.asked }
  const { refused } = own
  own.reached = depth
  own.noted = own.noting()
  own.asked = new Map()
  try {
    const mapped = map()
    if (mapped !== undefined && !("code" in mapped) && own.state === state && own.refused === refused) {
      const { asked } = own
      const within = new Set([...own.expanding].filter((object) => asked.has(object)))
      answers.set(id, { mapped, state, typeBindings, instantiateConditional, alias: aliasNamedAt(ctx, at), height: own.reached - depth, asked, within, noted: new Set(own.noted) })
    }
    return mapped
  } finally {
    for (const decl of own.noted) outer.noted.add(decl)
    for (const [object, instance] of own.asked) outer.asked.set(object, instance)
    own.reached = Math.max(outer.reached, own.reached)
    own.noted = outer.noted
    own.asked = outer.asked
  }
}

/** True when `decl` is not synthesized: a type the module's own source declares by name (an interface, enum, class or
 * union alias, pinned at its statement; the collection reads only top-level statements, so every pinned declaration
 * has such a name), or a variant record of such a union (spanned at its member type node). */
function isNamedDeclaration(ctx: TypeMapContext, decl: TsirTypeDecl): boolean {
  const declared = declaredTypeNames(ctx.sourceFile)
  if (declared.has(decl.name)) return true
  if (decl.k !== "record") return false
  for (const union of unionsWithVariant(ctx, decl.id)) {
    const name = caches(ctx).decls.get(union)?.name
    if (name !== undefined && declared.has(name)) return true
  }
  return false
}

/** Notes `at` as a site of every synthesized declaration that `type` reaches (T-P0-27): the ref itself and, through it,
 * every synthesized declaration its content refers to, stopping at a named one, as a fresh mapping of the type at `at`
 * notes them. A path of the mapper that answers a type with an already-registered declaration (the instances cache, an
 * unnamed union met again, an alias expansion) calls it, so the earliest site never depends on which site the mapper
 * met first. The site of a declaration of another module is read there, never here; a ref to a
 * built-in (`lib:`) has no declaration here and is skipped. */
export function noteReusedSites(ctx: TypeMapContext, type: TsirType, at: Node): void {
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
  const visitValue = (value: unknown): void =>
    forEachNode(value, (node) => {
      if (node["k"] === "ref" && typeof node["decl"] === "string") visitDecl(node["decl"])
    })
  visitValue(type)
}

/** Registers `decl` (a new declaration, or a re-mapping of one with the same id) and notes `at` as its site. The record of
 * a class declared at its own statement leaves out the instance's methods and get accessors, inherited ones included
 * (T-P6-05): R-Exact is told their keys (T-P6-141). */
export function declareType(ctx: TypeMapContext, decl: TsirTypeDecl, at: Node, statement = false): void {
  caches(ctx).decls.set(decl.id, decl)
  noteDeclSite(ctx, decl.id, at, statement)
  if (!statement || at.kind !== SyntaxKind.ClassDeclaration) return
  const shape = recordClassShape(ctx.sourceFile, at, ctx)
  const site = caches(ctx).sites.get(decl.id)
  if (site === undefined || isErrorClassShape(shape) || isRecordClassRefusal(shape)) return
  notePrototypeKeys(site.span, new Set([...shape.methods, ...shape.getters].map((member) => member.key)))
}

/** Removes the declaration `id` and its site: `cause` refuses it after its registration. */
export function retractType(ctx: TypeMapContext, id: string, cause: Diagnostic): void {
  caches(ctx).decls.delete(id)
  caches(ctx).sites.delete(id)
  noteRefusedType(ctx, id, cause)
}

/** `cause` refuses the type `id`, which has no declaration. A type mapped while `id` was open refers to it and stays: what names
 * `id` in the end is refused for this cause (`closeOverRefusedDependencies`). An instantiation has no outcome row to read it from. */
export function noteRefusedType(ctx: TypeMapContext, id: string, cause: Diagnostic): void {
  const { refusedIds } = caches(ctx)
  if (!refusedIds.has(id)) refusedIds.set(id, cause)
}

/** What the collection made of the type `name` of the module: the type it stands for, its refusal, or nothing. */
export function collectedType(ctx: TypeMapContext, name: string): TsirType | Diagnostic | undefined {
  const { aliases, ids } = caches(ctx)
  const id = ids.get(name)
  return aliases.get(name) ?? (id === undefined ? undefined : { k: "ref", decl: id })
}

/** The refusals of {@link noteRefusedType}, by the id of the type. */
export const refusedTypes = (ctx: TypeMapContext): ReadonlyMap<string, Diagnostic> => caches(ctx).refusedIds

/** The mapper's whole cache state, as an opaque token. */
export function checkpointTypeMap(ctx: TypeMapContext): TypeMapCheckpoint {
  return caches(ctx).checkpoint()
}

/** Restore the state `checkpointTypeMap` took, in place, in EVERY cache. */
export function rollbackTypeMap(ctx: TypeMapContext, checkpoint: TypeMapCheckpoint): void {
  caches(ctx).rollback(checkpoint)
}

/** Whether the declaration `id` was registered after `checkpoint`: a rollback to it takes the declaration back. */
export const declaredSince = (ctx: TypeMapContext, checkpoint: TypeMapCheckpoint, id: string): boolean => caches(ctx).declaredSince(checkpoint, id)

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

/** `keepUnknown`: a type that holds an `unknown` maps as it does in the program, for a caller that relates the rest of it
 * (T-P6-103); without it such a type is unmapped. */
export function withDetachedMapper<A>(ctx: TypeMapContext, use: (mapper: DetachedMapper) => A, keepUnknown = false): A {
  const checkpoint = checkpointTypeMap(ctx)
  let open = true
  try {
    return use({
      map(type, at) {
        if (!open) throw new Error("DetachedMapper used after its session ended")
        // The scratch session serves the call-flow relation (what a callee outside the program may do with a value): an
        // `unknown` there is the callee's, never an inspection the program makes, so it stays unmapped as before T-P0-45.
        const mapped = usableMapping(mapType(ctx, type, at, 0))
        return !keepUnknown && mapped !== undefined && holdsUnknown(mapped, declarations(ctx)) ? undefined : mapped
      },
    })
  } finally {
    open = false
    rollbackTypeMap(ctx, checkpoint)
  }
}
