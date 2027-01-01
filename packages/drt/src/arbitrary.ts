import * as fc from "fast-check"
import { MAX_TIME_VALUE, TslValueError, deeper, isDate, isUnknownType, maxOf, memberKindOf, tagsLeftOut, typeofOfKind, typeKey, walked } from "@ts-lean/tsir"
import type { KeyForm, TsirTag, TsirType, TsirTypeDecl, TypeId, TypeTable, ValueCodec, ValueForm, Walk } from "@ts-lean/tsir"

/** Arbitrary-derivation options. `maxDepth` bounds how deeply `{ref}` types
 * are expanded (P4-03: recursive types via `fc.letrec` with a depth bound);
 * `maxLength` bounds arrays, maps, tuples and sets. */
export interface ArbitraryOptions {
  readonly maxDepth?: number
  readonly maxLength?: number
  /** Literal pools (T-P4-05): the string and number literals the code under
   * test compares against (`tag === "compare"`, `n === 42`). When given, a
   * `str`/`num` leaf draws from its pool with weight `LITERAL_WEIGHT` %, so
   * literal-guarded branches are reached; the random leaf keeps the rest.
   * Absent or empty pools leave the distributions unchanged. */
  readonly literals?: LiteralPools
  /** The pool of the top-level leaf (T-P4-07): the literals the code
   * compares this very value against (a parameter's `op === "Eq"`), drawn
   * with weight `DIRECTED_WEIGHT` %. */
  readonly pool?: LeafPool
}

/** String and number literals of one leaf position. */
export interface LeafPool {
  readonly strings?: readonly string[]
  readonly numbers?: readonly number[]
  /** JSON of the forms that the code reads out of this string (T-P6-696). */
  readonly texts?: readonly string[]
}

/** String and number literals mixed into `str`/`num` leaves (T-P4-05), and
 * the directed pools (T-P4-07). */
export interface LiteralPools extends LeafPool {
  /** Field-directed pools: the literals the code compares a record field of
   * that name against (`self.tag === "compare"`, `t.level >= 3`, with the
   * neighbours ±1 of a number). A `str`/`num` field of that name (or its
   * `T | undefined` side) draws from its pool with weight `DIRECTED_WEIGHT` %,
   * so each literal-guarded branch is reached in a few cases instead of a few
   * hundred (the module pool mixes every literal of the module). */
  readonly fields?: Readonly<Record<string, LeafPool>>
  /** Parameter-directed pools per function id (`v:<path>#<name>`), indexed
   * by parameter position: the literals the function compares that
   * parameter against. */
  readonly params?: Readonly<Record<string, readonly (LeafPool | null)[]>>
  /** Every string literal the module compares anything against (a local
   * such as `terminal === "*"` included): the last part of a composite
   * string is drawn from them. */
  readonly compared?: readonly string[]
  /** Moments that a `Date` is often drawn near, on either side: the changes of the clock in the zone of the run (T-P6-632). */
  readonly instants?: readonly number[]
  /** Literals that one branch asks of several fields of one value (T-P6-696): `self.op === "Gte"` below `self.tag === "compare"`. */
  readonly together?: readonly Readonly<Record<string, string | number>>[]
  /** The module asks whether a number is finite, NaN or an integer (T-P6-696). */
  readonly asksFinite?: boolean
}

/** The share (per 100 draws) of a `str`/`num` leaf taken from its literal pool. */
export const LITERAL_WEIGHT = 25

/** The share (per 100 draws) of a `str`/`num` leaf with a directed pool (a
 * field or parameter the code compares against literals) taken from that
 * pool; the rest keeps the undirected mix, so the "no literal matched" path
 * is still exercised. */
export const DIRECTED_WEIGHT = 85

/** The share (per 100 draws) of a string that the code reads as JSON taken from {@link LeafPool.texts}: `null` is one of a hundred texts
 * otherwise, and what reads JSON must keep it apart. So much for each text, about eight of 200 cases, up to the most for all: few texts leave
 * the other cases to the random ones. */
export const textWeight = (texts: number): number => Math.min(40, 4 * texts)

/** Through how many references to a declaration a value is drawn at random; behind them stands the smallest value of the declaration. */
export const DEFAULT_MAX_DEPTH = 3
const DEFAULT_MAX_LENGTH = 4

/** The special and boundary numbers the deriver deliberately samples
 * (EL-COMP-009 §2; EL-COMP-006 corner values). `-0` is distinguished from `0`
 * by `Object.is`, NaN and the infinities are the IEEE sentinels, and
 * `±(2^53−1)`/`±2^53` bracket the safe-integer boundary. */
export const SPECIAL_NUMBERS: readonly number[] = [
  0,
  -0,
  1,
  -1,
  0.5,
  Number.NaN,
  Infinity,
  -Infinity,
  Number.MAX_SAFE_INTEGER,
  -Number.MAX_SAFE_INTEGER,
  2 ** 53,
  -(2 ** 53),
]

const isSpecialNumber = (x: number): boolean =>
  SPECIAL_NUMBERS.some((special) => Object.is(special, x) || special === x)

/** Numbers weighted so special and boundary values are ≥ 30 % of samples —
 * far above the ≥ 10 % distribution bar, per the Cedar generator lesson —
 * and small integers another 30 % (T-P4-07): a random double is almost never
 * integral, and the model compares no fraction with an integer (`fail
 * nonIntegral`, outside the model), so a comparison of two doubles was
 * compared in barely half the cases; small integers also collide, which is
 * where boundary operators differ. A random double is also almost never between
 * -5 and 5 with a fraction, where the rounding functions, `%` and a text of
 * the number differ: 5 in 10,000 of all numbers were (T-P6-313). So a part are
 * parts of small integers. */
function numberArb(): fc.Arbitrary<number> {
  return fc.oneof(
    { weight: 30, arbitrary: fc.constantFrom(...SPECIAL_NUMBERS) },
    { weight: 30, arbitrary: fc.integer({ min: -16, max: 16 }) },
    { weight: 30, arbitrary: fc.double() },
    { weight: 10, arbitrary: fc.integer({ min: -20, max: 19 }).map((n) => (n + (n % 4 === 0 ? 0.5 : 0)) / 4) },
  )
}

const ASTRAL_CHARS: readonly string[] = ["😀", "𝒜", "𐍈", "🄰"]
/** BMP characters above the surrogate block (U+E000–U+FFFF): against an
 * astral character they order differently by UTF-16 code unit and by code
 * point (EV-11: `"😀" < "～"` in JavaScript), so a code-point string order
 * is observable only when both kinds meet in one case. */
const HIGH_BMP_CHARS: readonly string[] = ["～", "\uFFFD", "\uE000", "ｚ"]
const LONE_HIGH = (n: number): string => String.fromCharCode(0xd800 + (n % 0x400))
const LONE_LOW = (n: number): string => String.fromCharCode(0xdc00 + (n % 0x400))

/** Strings including astral characters and lone surrogates (§3): the plain
 * form must never carry a lone surrogate, and the `{utf16}` form exists
 * precisely because JSON mangles them. */
function stringArb(): fc.Arbitrary<string> {
  const astral = fc
    .array(fc.constantFrom(...ASTRAL_CHARS), { minLength: 1, maxLength: 3 })
    .map((chars) => chars.join(""))
  const lone = fc
    .nat(0x3ff)
    .chain((n) => fc.constantFrom(LONE_HIGH(n), LONE_LOW(n)))
  // ASCII, high-BMP and astral characters mixed in one string (EV-11).
  const mixed = fc
    .array(fc.constantFrom("a", "z", ...HIGH_BMP_CHARS, ...ASTRAL_CHARS), { minLength: 1, maxLength: 3 })
    .map((chars) => chars.join(""))
  return fc.oneof(
    { weight: 60, arbitrary: fc.string({ maxLength: 12 }) },
    { weight: 15, arbitrary: astral },
    { weight: 10, arbitrary: mixed },
    { weight: 15, arbitrary: lone },
  )
}

/** The refusal for a raw position (`lib`, any `opaque` but `unknown`): the form says a value
 * crosses the oracle boundary untyped, so there is nothing to generate. */
export const RAW_POSITION = "no generator for a raw position"

/** The refusal for a map/set key whose form admits no value the generator
 * can name (`KeyForm` `any`: a key type that is not a primitive, a literal
 * or an enum). */
export const NO_KEY_GENERATOR = "no generator for a map/set key that is not a primitive, a literal or an enum"

/** The form of the type at a generated position. A refused form (never
 * reached once `arbitraryFor` has accepted the root, because a refusal of
 * a part refuses the whole) throws the codec's own refusal text; a raw
 * position has no generator. */
function formAt(ty: TsirType, codec: ValueCodec): ValueForm {
  const outcome = codec.form(ty)
  if ("refused" in outcome) throw new TslValueError(outcome.refused, "$")
  if (outcome.form.k === "raw") throw new Error(RAW_POSITION)
  return outcome.form
}

/** A key form the generator can draw from: every one but `any`. */
type DrawnKeyForm = { readonly k: "num" | "str" | "bool" } | Extract<KeyForm, { readonly k: "strIn" | "numIn" | "boolIn" }>

/** The key form of a map/set position; `any` (a key type that is no
 * primitive, literal or enum) has no generator. */
function keyFormAt(ty: Extract<TsirType, { k: "map" | "set" }>, codec: ValueCodec): DrawnKeyForm {
  const form = formAt(ty, codec)
  if (form.k !== "map" && form.k !== "set") throw new Error(`ts-lean internal error: form of a ${ty.k} is ${form.k}`)
  if (form.key.k === "any") throw new Error(NO_KEY_GENERATOR)
  return form.key as DrawnKeyForm
}

/** Every declaration the generated values of `ty` go through, collected so
 * `fc.letrec` can tie the whole recursion graph in one knot. A record or a
 * union is entered through its form (`recordForm`/`unionForm`: declared
 * fields and variants only); an alias and an enum are nodes of the knot as
 * well (an alias costs one level of depth, as it always did). Map and set
 * KEYS are not walked: a key form admits only primitives. */
function declGraph(
  ty: TsirType,
  codec: ValueCodec,
  into: Map<TypeId, TsirTypeDecl>,
): void {
  const types = codec.types
  const met = new Set<TsirType>()
  const each = function* (parts: readonly TsirType[]): Walk<void> {
    for (const part of parts) yield* deeper(visit(part))
  }
  const visit = function* (t: TsirType): Walk<void> {
    // A tuple can hold one type at many places (T-P6-448).
    if (met.has(t)) return
    met.add(t)
    switch (t.k) {
      case "ref": {
        if (into.has(t.decl)) return
        const decl = types.decl(t.decl)
        if (decl === undefined) throw new TslValueError(`type ${t.decl} has no declaration`, "$")
        into.set(t.decl, decl)
        yield* visitDecl(decl)
        return
      }
      case "array": return yield* each([t.elem])
      case "tuple": return yield* each(t.elems)
      case "option": return yield* each([t.some])
      case "map": return yield* each([t.value])
      default: return
    }
  }
  const visitDecl = function* (decl: TsirTypeDecl): Walk<void> {
    switch (decl.k) {
      case "record": {
        const form = codec.recordForm(decl.id)
        if (form.fields === undefined) throw new TslValueError("refused" in form ? form.refused : `type ${decl.name} has no record form`, "$")
        yield* each(decl.fields.map((field) => field.type))
        return
      }
      case "union": {
        const form = codec.unionForm(decl.id)
        if (form.variants === undefined) throw new TslValueError("refused" in form ? form.refused : `type ${decl.name} has no union form`, "$")
        yield* each(form.variants.map((variant) => ({ k: "ref", decl: variant.record })))
        return
      }
      case "alias":
        yield* each([decl.target])
        return
      case "typeofUnion": {
        // The members are primitives, enums, an array of strings (`tsir/0.16`, T-P6-22) and a record (`tsir/0.18`,
        // T-P6-135): the form refuses the union when one has no encoding (`bigint`, `Date`). An enum member (or element)
        // and the record are declarations the generator ranks and builds.
        const form = codec.form({ k: "ref", decl: decl.id })
        if ("refused" in form) throw new TslValueError(form.refused, "$")
        yield* each(decl.members)
        return
      }
      case "enum":
        return
    }
  }
  walked(visit(ty))
}

const refKey = (id: string, level: number): string => `${id}#${level}`

/** Finite-inhabitant ranks (T-P4-10). A declaration's rank is the height of
 * its smallest finite value, counted in declaration hops: a record is one more
 * than its highest-ranked REQUIRED field (optional fields can be absent), a
 * union one more than its lowest-ranked variant, an alias one more than its
 * target, an enum 1 when it has a member. Primitives, literals, options (none)
 * and arrays/sets/maps (empty) have rank 0; a tuple has the rank of its
 * highest element. A declaration without a rank has NO finite value: every
 * value of it contains another value of a recursive declaration through
 * required fields (`interface R { next: R }`).
 *
 * They are found from the lowest up (T-P6-530): a declaration has rank `n + 1` when the last it needs has rank `n`, and a union
 * when the first of its variants has. So each is given its rank once, also where declarations need each other (`Policy` ↔ `Rule`),
 * and the cost grows with what the declarations mention and not with the length of a chain of them. Every required field and
 * every smallest variant of a ranked declaration has a strictly lower rank, so the smallest-value construction
 * (`smallestDeclOf`) descends and terminates. Function, library-model, opaque and bigint types count as rank 0 here:
 * `arbitraryFor` has refused them (by their form) before any rank is read. */
export function finiteRanks(decls: ReadonlyMap<TypeId, TsirTypeDecl>): ReadonlyMap<TypeId, number> {
  const ranks = new Map<TypeId, number>()
  /** Who needs a declaration, and for how many more each waits. */
  const neededBy = new Map<TypeId, TypeId[]>()
  const waits = new Map<TypeId, number>()
  let found: TypeId[] = []
  for (const [id, decl] of decls) {
    if (decl.k === "enum" && decl.members.length === 0) continue
    const needs = needsOf(decl)
    // One variant is enough for a union.
    const count = decl.k === "union" ? 1 : needs.size
    if (count === 0) found.push(id)
    waits.set(id, count)
    for (const need of needs) {
      const users = neededBy.get(need)
      if (users === undefined) neededBy.set(need, [id])
      else users.push(id)
    }
  }
  for (let rank = 1; found.length > 0; rank += 1) {
    const next: TypeId[] = []
    for (const id of found) {
      ranks.set(id, rank)
      for (const user of neededBy.get(id) ?? []) {
        const left = waits.get(user)! - 1
        waits.set(user, left)
        if (left === 0) next.push(user)
      }
    }
    found = next
  }
  return ranks
}

/** The declarations of which every value of `decl` holds a value; of a union, those of which one does. */
function needsOf(decl: TsirTypeDecl): ReadonlySet<TypeId> {
  switch (decl.k) {
    case "enum": return new Set()
    // At least two members, at most one a record (T-P6-135): the lowest is a primitive, an enum with a member, or an
    // array of strings (the empty one is a value), so a record that holds the union always has a smallest value.
    case "typeofUnion": return new Set()
    case "alias": return heldBy([decl.target])
    case "union": return new Set(decl.variants.map((variant) => variant.record))
    case "record": return heldBy(decl.fields.filter((field) => !field.optional).map((field) => field.type))
  }
}

/** The declarations that `types` name themselves or in a tuple. One type can be at many places of a tuple: each is read once. */
function heldBy(types: readonly TsirType[]): ReadonlySet<TypeId> {
  const held = new Set<TypeId>()
  const met = new Set(types)
  // A set gives what is added while it is read.
  for (const type of met) {
    if (type.k === "ref") held.add(type.decl)
    else if (type.k === "tuple") for (const elem of type.elems) met.add(elem)
  }
  return held
}

/** The rank of a type under `ranks` (see `finiteRanks`); `undefined` when the
 * type has no finite value. */
function typeRank(ty: TsirType, ranks: ReadonlyMap<TypeId, number>, met = new Map<TsirType, number | undefined>()): number | undefined {
  switch (ty.k) {
    case "ref": return ranks.get(ty.decl)
    case "tuple": {
      // One type can be at many places of it: each is asked once (T-P6-448).
      if (met.has(ty)) return met.get(ty)
      let highest: number | undefined = 0
      for (const elem of ty.elems) {
        const rank = typeRank(elem, ranks, met)
        highest = rank === undefined || highest === undefined ? undefined : Math.max(highest, rank)
      }
      met.set(ty, highest)
      return highest
    }
    default: return 0
  }
}

/** The most values one generated value is made of (T-P6-448). A type that mentions another twice has a value of it for each path, and every
 * sample is a tree (EL-COMP-009 §8.7), so a chain of 30 such types has no value that fits in memory. */
export const VALUE_LIMIT = 100_000

/** The most levels one generated value has (T-P6-496): a number has one, a record or a list one more than its deepest part. fast-check
 * and the codec descend a level at a time, so without a limit of our own the free stack of the engine would decide which values are
 * drawn, encoded and shrunk, and the same program and seed could give two reports. Measured with the stack that Node gives itself
 * (984 kB): the first to overflow is the shrinking of records and unions in turn, beyond 734 levels; with half of it, beyond 374. */
export const DEPTH_LIMIT = 200

/** What a value of a type measures: `of` its parts when it has them all, how many of its elements a list counts, and what is no list,
 * record or reference by its type and the level it is drawn at (-1: the smallest). */
interface Measure {
  readonly of: (parts: readonly number[]) => number
  readonly several: number
  readonly leaf: (ty: TsirType, level: number) => number
}
/** Of how many values it is made; a list has its mean length. */
const parts = (maxLength: number): Measure => ({ of: (each) => each.reduce((sum, part) => sum + part, 1), several: Math.max(1, maxLength / 2), leaf: () => 1 })
/** How many levels it has. A set has members; a value typed `unknown` is drawn with one nesting more than its level (`buildTypeAt`), and a primitive in the last. */
const LEVELS: Measure = { of: (each) => 1 + maxOf([0, ...each]), several: 1, leaf: (ty, level) => (level < 0 ? 1 : ty.k === "set" ? 2 : isUnknownType(ty) ? level + 2 : 1) }

/** Whether one of `values` has more than {@link DEPTH_LIMIT} levels. By the level and not by a call each: the stack decides nothing. */
function anyTooDeep(values: readonly unknown[]): boolean {
  let at = values
  for (let levels = 0; at.length > 0; levels += 1) {
    if (levels === DEPTH_LIMIT) return true
    at = at.flatMap((x) => (x === null || typeof x !== "object" ? [] : x instanceof Map || x instanceof Set ? [...x.values()] : Object.values(x)))
  }
  return false
}

/** What a value of a type measures: the smallest one, and about what one does that {@link buildTypeAt} draws at a level (no less than any
 * part of it, so the parts fit where the whole does). */
class Sizes {
  readonly #decls: ReadonlyMap<TypeId, TsirTypeDecl>
  readonly #ranks: ReadonlyMap<TypeId, number>
  readonly #measure: Measure
  /** By the level; -1 for the smallest values. */
  readonly #sizes = new Map<number, Map<TsirType | TypeId, number>>()

  constructor(decls: ReadonlyMap<TypeId, TsirTypeDecl>, ranks: ReadonlyMap<TypeId, number>, measure: Measure) {
    this.#decls = decls
    this.#ranks = ranks
    this.#measure = measure
  }

  /** At a level of the drawing; -1 for the smallest value. */
  at(ty: TsirType, level: number): number {
    return walked(this.#typeOf(ty, level))
  }

  #known(level: number): Map<TsirType | TypeId, number> {
    let known = this.#sizes.get(level)
    if (known === undefined) this.#sizes.set(level, (known = new Map()))
    return known
  }

  *#whole(types: readonly TsirType[], level: number): Walk<number> {
    const each: number[] = []
    for (const type of types) each.push(yield* deeper(this.#typeOf(type, level)))
    return this.#measure.of(each)
  }

  *#most(types: readonly TsirType[], level: number): Walk<number> {
    const sizes: number[] = []
    for (const type of types) sizes.push(yield* deeper(this.#typeOf(type, level)))
    return maxOf(sizes)
  }

  /** A walk: a chain of declarations may be as long as the program is (T-P6-484). */
  *#typeOf(ty: TsirType, level: number): Walk<number> {
    const { several, leaf } = this.#measure
    switch (ty.k) {
      case "tuple": {
        const known = this.#known(level)
        let size = known.get(ty)
        if (size === undefined) known.set(ty, (size = yield* this.#whole(ty.elems, level)))
        return size
      }
      case "array": return level < 0 ? 1 : 1 + several * (yield* deeper(this.#typeOf(ty.elem, level)))
      case "map": return level < 0 ? 1 : 1 + several * (yield* deeper(this.#typeOf(ty.value, level)))
      case "option": return level < 0 ? 1 : 1 + (yield* deeper(this.#typeOf(ty.some, level)))
      // At level 0 a reference is a smallest value.
      case "ref": return yield* this.#declOf(ty.decl, level <= 0 ? -1 : level - 1)
      default: return leaf(ty, level)
    }
  }

  *#declOf(id: TypeId, level: number): Walk<number> {
    const decl = this.#decls.get(id)
    const rank = this.#ranks.get(id)
    if (decl === undefined || rank === undefined) return 0
    const known = this.#known(level)
    let size = known.get(id)
    if (size === undefined) known.set(id, (size = yield* this.#sizeOf(decl, rank, level)))
    return size
  }

  *#sizeOf(decl: TsirTypeDecl, rank: number, level: number): Walk<number> {
    switch (decl.k) {
      case "enum": return 1
      case "alias": return yield* deeper(this.#typeOf(decl.target, level))
      // Every member is a leaf, or an array of them, but the record.
      case "typeofUnion": return level < 0 ? 1 : yield* this.#most(decl.members, level)
      case "union": {
        const variants = decl.variants.filter((variant) => (level < 0 ? this.#ranks.get(variant.record) === rank - 1 : this.#ranks.has(variant.record)))
        const sizes: number[] = []
        for (const variant of variants) sizes.push(yield* deeper(this.#declOf(variant.record, level)))
        return maxOf(sizes)
      }
      case "record":
        return yield* this.#whole(decl.fields.flatMap((field) => (!field.optional ? [field.type] : level < 0 ? [] : [presentType(field.type)])), level)
    }
  }
}

/** Everything the builders share: the tie of `fc.letrec`, the finiteness
 * ranks, and the memoized smallest-value arbitraries. */
interface Builder {
  readonly codec: ValueCodec
  readonly tie: (id: string) => fc.Arbitrary<unknown>
  readonly decls: ReadonlyMap<TypeId, TsirTypeDecl>
  readonly ranks: ReadonlyMap<TypeId, number>
  readonly smallest: Map<TypeId, fc.Arbitrary<unknown>>
  readonly maxLength: number
  readonly literals: LiteralPools
}

/** A leaf arbitrary mixed with a literal pool at `weight` % (unchanged
 * without one); `extra` (composite strings) shares the pool's weight. */
function withPool<T>(random: fc.Arbitrary<T>, pool: readonly T[] | undefined, weight = LITERAL_WEIGHT, extra?: fc.Arbitrary<T>): fc.Arbitrary<T> {
  if (pool === undefined || pool.length === 0) return random
  const literal = extra === undefined ? fc.constantFrom(...pool) : fc.oneof(fc.constantFrom(...pool), extra)
  return fc.oneof(
    { weight, arbitrary: literal },
    { weight: 100 - weight, arbitrary: random },
  )
}

/** A one-character punctuation literal: what a module splits or joins on. */
const isSeparator = (s: string): boolean => s.length === 1 && /[^\p{L}\p{N}\s]/u.test(s)

/** Composite strings (T-P4-07): one or two literals of the pool and a last
 * part (mostly a literal the module compares against), joined by one of the
 * pool's one-character punctuation literals — the separator the code splits
 * or joins on. `spec.split(".")` followed by `terminal === "*"` needs
 * `"a.b.*"`, which no single literal and no random string is. Undefined when
 * the pool has no separator. */
function composite(pool: readonly string[] | undefined, compared: readonly string[] | undefined): fc.Arbitrary<string> | undefined {
  if (pool === undefined) return undefined
  const separators = pool.filter(isSeparator)
  const parts = pool.filter((s) => s.length > 0)
  if (separators.length === 0 || parts.length === 0) return undefined
  const lasts = (compared ?? []).filter((s) => s.length > 0)
  const last = lasts.length === 0 ? fc.constantFrom(...parts) : fc.oneof({ weight: 3, arbitrary: fc.constantFrom(...lasts) }, { weight: 1, arbitrary: fc.constantFrom(...parts) })
  return fc
    .tuple(fc.constantFrom(...separators), fc.array(fc.constantFrom(...parts), { minLength: 1, maxLength: 2 }), last)
    .map(([sep, xs, end]) => [...xs, end].join(sep))
}

const finite = (ty: TsirType, b: Builder): boolean => typeRank(ty, b.ranks) !== undefined

/** Whether `member` is the record member of a `typeofUnion` (`tsir/0.18`). */
const isRecordMember = (member: TsirType, b: Builder): boolean => member.k === "ref" && b.decls.get(member.decl)?.k === "record"

/** The refusal for a type with no finite value (never an ill-typed sample). */
function noFiniteValue(ty: TsirType, decls: ReadonlyMap<TypeId, TsirTypeDecl>): Error {
  const name = ty.k === "ref" ? (decls.get(ty.decl)?.name ?? ty.decl) : ty.k
  return new Error(
    `tsl-value: type ${name} has no finite value (every value of it contains another value of a recursive declaration through required fields); DRT refuses to generate it`,
  )
}

/** A fresh empty collection per sample: a shared constant would leak one
 * run's mutations (`push`, `set`) into the next sample. */
const emptyArray = (): fc.Arbitrary<unknown> => fc.constant(0).map(() => [])
const emptySet = (): fc.Arbitrary<unknown> => fc.constant(0).map(() => new Set())
const emptyMap = (): fc.Arbitrary<unknown> => fc.constant(0).map(() => new Map())

/** The empty value of a `map` type: a fresh `Map`, or a fresh plain object `{}` for a string-keyed plain object
 * (`Record<string, V>`, the `map` marked `plain`, T-P2-158). Fresh per draw: the slots are mutated in place. */
const emptyMapOf = (ty: Extract<TsirType, { k: "map" }>): fc.Arbitrary<unknown> => (ty.plain === true ? fc.constant(0).map(() => ({})) : emptyMap())

/** Property names a string-keyed plain object is drawn with besides the key form's own strings (T-P2-158): the names
 * `Object.prototype` defines (a read of one the object does not own walks the prototype chain), and array-index names,
 * which a plain object orders first, ascending ([[OwnPropertyKeys]], ECMA-262 §10.1.11.1), whatever the insertion order. */
export const PLAIN_OBJECT_KEYS: readonly string[] = ["toString", "constructor", "__proto__", "valueOf", "hasOwnProperty", "0", "1", "2", "10"]

/** The absent side of an option: `undefined` for `T | undefined`; for `T | null | undefined` (the option whose `none` is
 * `both`, T-P6-56) each nil, `undefined` and `null`, equally often (`null === undefined` is false, so each is its own
 * case); `null` for `T | null`. */
const noneOf = (ty?: Extract<TsirType, { readonly k: "option" }>): fc.Arbitrary<unknown> =>
  ty?.none === "both" ? fc.constantFrom<unknown>(undefined, null) : fc.constant(ty?.none === "null" ? null : undefined)

const DAY_MS = 86_400_000
/** Instants beside which two dates are easily mixed up: the epoch, both sides of a year, of a leap day and of a month of 30 days, the years
 * that `new Date(y, …)` reads as 19xx, and both changes of the clock of a year in Europe and in America. */
const NEAR_INSTANTS: readonly number[] = [
  0, Date.UTC(2000, 0, 1), Date.UTC(1999, 11, 31), Date.UTC(2024, 1, 29), Date.UTC(2023, 1, 28), Date.UTC(2023, 2, 1), Date.UTC(1900, 1, 28), Date.UTC(2021, 3, 30), Date.UTC(2020, 11, 31),
  new Date(0).setUTCFullYear(0, 0, 1), new Date(0).setUTCFullYear(99, 11, 31), Date.UTC(2023, 2, 26, 1), Date.UTC(2023, 9, 29, 1), Date.UTC(2023, 2, 12, 7), Date.UTC(2023, 10, 5, 6),
]
/** A `Date` (T-P6-632): an invalid one in one draw of eight; the two ends of the range; days near {@link NEAR_INSTANTS}, on the day, one
 * millisecond beside it and within it; any day of the years a program is likely to meet; and any instant. With `instants`, two in five are
 * within three hours of one of them, to the millisecond on either side of a quarter of an hour. */
const dateArb = (instants: readonly number[] = []): fc.Arbitrary<unknown> => {
  const end = MAX_TIME_VALUE
  return fc.oneof(
    { weight: 2, arbitrary: fc.constant(Number.NaN) },
    { weight: 1, arbitrary: fc.constantFrom(end, -end, end - 1, 1 - end) },
    { weight: 6, arbitrary: fc.tuple(fc.constantFrom(...NEAR_INSTANTS), fc.integer({ min: -2, max: 2 }), fc.oneof(fc.constantFrom(-1, 0, 1), fc.integer({ min: 0, max: DAY_MS - 1 }))).map(([at, days, ms]) => at + days * DAY_MS + ms) },
    { weight: 6, arbitrary: fc.integer({ min: Date.UTC(1970, 0, 1), max: Date.UTC(2040, 0, 1) }) },
    { weight: 1, arbitrary: fc.integer({ min: -end, max: end }) },
    ...(instants.length === 0 ? [] : [{ weight: 11, arbitrary: fc.tuple(fc.constantFrom(...instants), fc.integer({ min: -12, max: 12 }), fc.integer({ min: -1, max: 1 })).map(([at, quarters, ms]) => at + quarters * 900_000 + ms) }]),
  ).map((time) => new Date(time))
}

/** The values a key form admits, and only those (`KeyForm`): the primitive
 * kinds draw as a leaf of that kind (literal pools included), the `*In`
 * kinds draw their members. */
function keyArb(key: DrawnKeyForm, b: Builder): fc.Arbitrary<unknown> {
  switch (key.k) {
    case "num": return withPool(numberArb(), b.literals.numbers)
    case "str": return withPool(stringArb(), b.literals.strings, LITERAL_WEIGHT, composite(b.literals.strings, b.literals.compared))
    case "bool": return fc.boolean()
    case "strIn": case "numIn": case "boolIn": return fc.constantFrom<unknown[]>(...key.members)
  }
}

/** A leaf's arbitrary, from the form of its type: random, mixed with the
 * module pool, and (for a field or parameter the code compares against
 * literals) with its directed pool. A structural type (list, tuple, option,
 * map, set) and a reference to a declaration are not leaves. */
function leafArb(ty: TsirType, b: Builder, pool?: LeafPool): fc.Arbitrary<unknown> | undefined {
  if (ty.k === "ref") return undefined
  const form = formAt(ty, b.codec)
  switch (form.k) {
    case "num": return withPool(withPool(numberArb(), b.literals.numbers), pool?.numbers, DIRECTED_WEIGHT)
    case "str": return withPool(withPool(withPool(stringArb(), b.literals.strings, LITERAL_WEIGHT, composite(b.literals.strings, b.literals.compared)), pool?.texts, textWeight(pool?.texts?.length ?? 0)), pool?.strings, DIRECTED_WEIGHT)
    case "bool": return fc.boolean()
    case "undef": return fc.constant(undefined)
    case "null": return fc.constant(null)
    case "date": return dateArb(b.literals.instants)
    case "numLit": return fc.constant(form.value)
    case "boolLit": return fc.constant(form.value)
    case "strIn": return fc.constantFrom(...form.members)
    default: return undefined
  }
}

/** The own keys of the plain objects a value typed `unknown` holds: those of a string-keyed plain object (`PLAIN_OBJECT_KEYS`) and the
 * names the module reads (its literals and its compared fields), a few of each, so that two draws often meet. */
function unknownKeyArb(b: Builder): fc.Arbitrary<string> {
  const named = [...new Set([...(b.literals.strings ?? []), ...Object.keys(b.literals.fields ?? {})])]
  return fc.oneof(
    { weight: 4, arbitrary: fc.constantFrom("a", "b", "id") },
    { weight: 3, arbitrary: fc.constantFrom(...PLAIN_OBJECT_KEYS) },
    { weight: 2, arbitrary: named.length === 0 ? stringArb() : fc.constantFrom(...named) },
    { weight: 1, arbitrary: stringArb() },
  )
}

/** Values typed `unknown` (T-P6-412): what a caller may pass and the wire can carry, JSON or not. `undefined`, `null`, a boolean, a
 * number (NaN, the infinities, -0), a string, and `level` levels of lists and plain objects, empty ones too. What the model holds only
 * as `TsLean.Unknown.other` (a function, a symbol, a bigint, a `Date`, a `Map`, a class instance) has no encoding and is not drawn.
 * `objects` weighs the plain objects against 5 for the rest: more of them outside, where a function reads a name. */
function unknownArb(level: number, b: Builder, objects = 6): fc.Arbitrary<unknown> {
  const leaf = fc.oneof(
    { weight: 1, arbitrary: fc.constant(undefined) },
    { weight: 1, arbitrary: fc.constant(null) },
    { weight: 1, arbitrary: fc.boolean() },
    { weight: 1, arbitrary: fc.constant(Number.NaN) },
    { weight: 3, arbitrary: withPool(numberArb(), b.literals.numbers) },
    { weight: 3, arbitrary: withPool(stringArb(), b.literals.strings) },
  )
  if (level <= 0) return leaf
  const inner = unknownArb(level - 1, b, 3)
  // Half the elements of a list are primitives: `includes` answers for no other.
  return fc.oneof(
    { weight: 2, arbitrary: leaf },
    { weight: 3, arbitrary: fc.array(fc.oneof({ weight: 1, arbitrary: leaf }, { weight: 2, arbitrary: inner }), { maxLength: b.maxLength }) },
    { weight: objects, arbitrary: plainObjectOf(unknownKeyArb(b), inner, b.maxLength) },
  )
}

/** Plain objects of at most `maxLength` own keys (`Object.fromEntries`: an own key per name, a repeated name keeps its last value,
 * `__proto__` an own data property, never the prototype). */
const plainObjectOf = (key: fc.Arbitrary<unknown>, value: fc.Arbitrary<unknown>, maxLength: number): fc.Arbitrary<unknown> =>
  fc.array(fc.tuple(key, value), { minLength: 0, maxLength }).map((pairs) => Object.fromEntries(pairs as (readonly [string, unknown])[]))

/** A union's variants, from its form (`unionForm`). */
function variantsOf(decl: Extract<TsirTypeDecl, { readonly k: "union" }>, b: Builder): readonly { readonly tag: TsirTag; readonly record: TypeId }[] {
  const form = b.codec.unionForm(decl.id)
  if (form.variants === undefined) throw new TslValueError("refused" in form ? form.refused : `type ${decl.name} has no union form`, "$")
  return form.variants
}

/** The values of a union's variant: those of its record with the tag it has in this union, which is not the record's own where two variants
 * share one. */
function variantArb(decl: Extract<TsirTypeDecl, { readonly k: "union" }>, tag: TsirTag, record: fc.Arbitrary<unknown>): fc.Arbitrary<unknown> {
  return record.map((fields) => ({ ...(fields as Record<string, unknown>), [decl.tagField]: tag }))
}

/** The records `model` draws, each with the tags its declaration leaves out: a value without its tag is none of the variant (T-P6-352). */
function taggedRecord(decl: Extract<TsirTypeDecl, { readonly k: "record" }>, model: fc.Arbitrary<Record<string, unknown>>, b: Builder): fc.Arbitrary<unknown> {
  const tags = Object.fromEntries(tagsLeftOut(decl, b.codec.types).map(({ field, tag }) => [field, tag]))
  return model.map((fields) => ({ ...tags, ...fields }))
}

/** A record's declared fields in declaration order, from its form
 * (`recordForm`: name, optionality), with the declared type of each and whether an optional one that is there may hold
 * `undefined` (`admitsUndefined`, `tsir/0.19`). */
function recordFieldsOf(decl: Extract<TsirTypeDecl, { readonly k: "record" }>, b: Builder): readonly { readonly name: string; readonly optional: boolean; readonly admitsUndefined: boolean; readonly type: TsirType }[] {
  const form = b.codec.recordForm(decl.id)
  if (form.fields === undefined) throw new TslValueError("refused" in form ? form.refused : `type ${decl.name} has no record form`, "$")
  return form.fields.map((field, i) => ({ name: field.name, optional: field.optional, admitsUndefined: decl.fields[i]!.admitsUndefined === true, type: decl.fields[i]!.type }))
}

/** The type of an optional field's value when the key is there. A field of a reference type is written as an option, so
 * that its absence is observable (`mapPropertyField`), and that `none` is the absent key, never a value of the field. One of `T | null` has
 * both nils (T-P6-766): a key that is there holds `null` or a `T`. */
const presentType = (type: TsirType): TsirType => (type.k !== "option" ? type : type.none === "both" ? { ...type, none: "null" } : type.none === "undef" ? type.some : type)

/** The smallest values of a type: what a `{ref}` at the depth bound yields.
 * Collections are empty, options are none, and a declaration is built by
 * `smallestDeclOf`. Primitives stay random (they add no nesting). */
const smallestType = (ty: TsirType, b: Builder, pool?: LeafPool): fc.Arbitrary<unknown> => walked(smallestOf(ty, b, pool))

function* smallestOf(ty: TsirType, b: Builder, pool?: LeafPool): Walk<fc.Arbitrary<unknown>> {
  const leaf = leafArb(ty, b, pool)
  if (leaf !== undefined) return leaf
  switch (ty.k) {
    case "array": return emptyArray()
    case "set": return emptySet()
    case "map": return emptyMapOf(ty)
    case "option": return noneOf(ty)
    case "tuple": {
      const elems: fc.Arbitrary<unknown>[] = []
      for (const elem of ty.elems) elems.push(yield* deeper(smallestOf(elem, b)))
      return fc.tuple(...elems)
    }
    case "opaque": return unknownArb(0, b)
    case "ref": return yield* deeper(smallestDeclOf(ty.decl, b))
    default: throw new Error(`ts-lean internal error: no smallest value for ${ty.k}`)
  }
}

/** The smallest values of a declaration: a record with only its required
 * fields (each smallest), a union over its lowest-ranked variants, an enum's
 * members, an alias's target. Every declaration visited has a strictly lower
 * rank than its parent, so this terminates (see `finiteRanks`). */
function* smallestDeclOf(id: TypeId, b: Builder): Walk<fc.Arbitrary<unknown>> {
  const cached = b.smallest.get(id)
  if (cached !== undefined) return cached
  const decl = b.decls.get(id)
  const rank = b.ranks.get(id)
  if (decl === undefined || rank === undefined) throw noFiniteValue({ k: "ref", decl: id }, b.decls)
  const each = function* (parts: readonly TsirType[]): Walk<fc.Arbitrary<unknown>[]> {
    const found: fc.Arbitrary<unknown>[] = []
    for (const part of parts) found.push(yield* deeper(smallestOf(part, b)))
    return found
  }
  let arb: fc.Arbitrary<unknown>
  switch (decl.k) {
    case "enum":
      arb = fc.constantFrom(...decl.members)
      break
    case "typeofUnion":
      // Never the record member (T-P6-135): another member is smaller, and the record may hold the union.
      arb = fc.oneof(...(yield* each(decl.members.filter((member) => !isRecordMember(member, b)))))
      break
    case "alias":
      arb = yield* deeper(smallestOf(decl.target, b))
      break
    case "union": {
      const lowest = variantsOf(decl, b).filter((variant) => b.ranks.get(variant.record) === rank - 1)
      const records = yield* each(lowest.map((variant) => ({ k: "ref", decl: variant.record })))
      arb = fc.oneof(...lowest.map((variant, i) => variantArb(decl, variant.tag, records[i]!)))
      break
    }
    case "record": {
      const model: Record<string, fc.Arbitrary<unknown>> = {}
      for (const field of recordFieldsOf(decl, b)) {
        if (!field.optional) model[field.name] = yield* deeper(smallestOf(field.type, b, b.literals.fields?.[field.name]))
      }
      arb = taggedRecord(decl, fc.record(model), b)
      break
    }
  }
  b.smallest.set(id, arb)
  return arb
}

/** Values of `ty` whose `{ref}` hops are bounded by `level`: a ref below
 * the bound ties the declaration one level down; at the bound it yields the
 * declaration's smallest values (never `undefined`, T-P4-10). A part whose
 * type has no finite value is never generated: its array/set/map stays
 * empty, its option none. */
function buildTypeAt(ty: TsirType, level: number, b: Builder, pool?: LeafPool): fc.Arbitrary<unknown> {
  const leaf = leafArb(ty, b, pool)
  if (leaf !== undefined) return leaf
  switch (ty.k) {
    case "array":
      if (!finite(ty.elem, b)) return emptyArray()
      return fc.array(buildTypeAt(ty.elem, level, b), { minLength: 0, maxLength: b.maxLength })
    case "tuple":
      return fc.tuple(...ty.elems.map((elem) => buildTypeAt(elem, level, b)))
    case "option":
      if (!finite(ty.some, b)) return noneOf(ty)
      // The present side twice as often (T-P4-07): a recursive structure
      // behind options (`left?: Node`) is otherwise mostly empty.
      return fc.oneof({ weight: 1, arbitrary: noneOf(ty) }, { weight: 2, arbitrary: buildTypeAt(ty.some, level, b, pool) })
    case "map": {
      const form = keyFormAt(ty, b.codec)
      const drawn = keyArb(form, b)
      if (!finite(ty.value, b)) return emptyMapOf(ty)
      // A string-keyed plain object (T-P2-158) is a plain object built by `Object.fromEntries`: an own key per name (a
      // repeated name keeps its last value), `__proto__` an own data property, never the prototype. Its keys mix the
      // prototype-chain and array-index names in, where the key form is `string`.
      const key = ty.plain === true && form.k === "str" ? fc.oneof(drawn, fc.integer({ min: 0, max: PLAIN_OBJECT_KEYS.length - 1 }).map((i) => PLAIN_OBJECT_KEYS[i]!)) : drawn
      const value = buildTypeAt(ty.value, level, b)
      if (ty.plain === true) return plainObjectOf(isUnknownType(ty.value) && form.k === "str" ? unknownKeyArb(b) : key, value, b.maxLength)
      // A `Map` keeps one entry per SameValueZero key, as the key forms require.
      return fc.array(fc.tuple(key, value), { minLength: 0, maxLength: b.maxLength }).map((pairs) => new Map(pairs))
    }
    case "set": {
      const key = keyArb(keyFormAt(ty, b.codec), b)
      return fc
        .array(key, { minLength: 0, maxLength: b.maxLength })
        .map((values) => new Set(values))
    }
    case "ref":
      if (!finite(ty, b)) throw noFiniteValue(ty, b.decls)
      if (level <= 0) return walked(smallestDeclOf(ty.decl, b))
      return b.tie(refKey(ty.decl, level - 1))
    case "opaque":
      // Only an `unknown` gets here (`formAt` refuses any other): one more level of nesting than a declaration has, so that a walk with
      // a depth bound meets values on both sides of it.
      return unknownArb(level + 1, b)
    default:
      throw new Error(`ts-lean internal error: no arbitrary for ${ty.k}`)
  }
}

function buildDeclAt(decl: TsirTypeDecl, level: number, b: Builder): fc.Arbitrary<unknown> {
  // A letrec node per declaration, aliases included: dispatch on the kind.
  switch (decl.k) {
    case "alias":
      return buildTypeAt(decl.target, level, b)
    case "enum":
      return fc.constantFrom(...decl.members)
    case "typeofUnion":
      // One member drawn per sample: a leaf (a primitive, a literal, an enum), an array of strings (T-P6-22) or the record
      // (T-P6-135), which is never drawn when it has no finite value.
      return fc.oneof(...decl.members.filter((member) => finite(member, b)).map((member) => buildTypeAt(member, level, b)))
    case "union":
      return buildUnionAt(decl, level, b)
    case "record":
      return buildRecordAt(decl, level, b)
  }
}

function buildUnionAt(decl: Extract<TsirTypeDecl, { readonly k: "union" }>, level: number, b: Builder): fc.Arbitrary<unknown> {
  // A variant whose record has no finite value is never generated.
  const tagged = variantsOf(decl, b).filter((variant) => b.ranks.has(variant.record)).map((variant) => variantArb(decl, variant.tag, b.tie(refKey(variant.record, level))))
  return fc.oneof(...tagged)
}

function buildRecordAt(decl: Extract<TsirTypeDecl, { readonly k: "record" }>, level: number, b: Builder): fc.Arbitrary<unknown> {
  const model: Record<string, fc.Arbitrary<unknown>> = {}
  const required: string[] = []
  for (const field of recordFieldsOf(decl, b)) {
    const pool = b.literals.fields?.[field.name]
    if (field.optional) {
      // Non-required record keys may be omitted entirely (absent). A present one holds `undefined` only where the declared
      // type admits it (T-P6-277): elsewhere the call would be ill-typed, and a spread of the record would report a
      // divergence that no typed caller sees. Where it does, both EL-COMP-009 §2 corners fire.
      const present = presentType(field.type)
      if (finite(present, b)) {
        const value = buildTypeAt(present, level, b, pool)
        model[field.name] = field.admitsUndefined ? fc.oneof({ weight: 1, arbitrary: fc.constant(undefined) }, { weight: 2, arbitrary: value }) : value
      } else if (field.admitsUndefined) model[field.name] = fc.constant(undefined)
      // Else no value of the field is finite: the key is always absent.
    } else {
      model[field.name] = buildTypeAt(field.type, level, b, pool)
      required.push(field.name)
    }
  }
  return taggedRecord(decl, fc.record(model, { requiredKeys: required }), b)
}

interface Bounds {
  readonly decls: ReadonlyMap<TypeId, TsirTypeDecl>
  readonly ranks: ReadonlyMap<TypeId, number>
  readonly sizes: Sizes
  readonly depths: Sizes
  /** The deepest level, `from` at most, at which a drawn value keeps to {@link VALUE_LIMIT} and {@link DEPTH_LIMIT}; -1 when only a
   * smallest one does. */
  readonly level: (from: number) => number
}

function boundsOf(ty: TsirType, codec: ValueCodec, maxLength: number): Bounds {
  const decls = new Map<TypeId, TsirTypeDecl>()
  declGraph(ty, codec, decls)
  const ranks = finiteRanks(decls)
  const sizes = new Sizes(decls, ranks, parts(maxLength))
  const depths = new Sizes(decls, ranks, LEVELS)
  const level = (from: number): number => {
    let level = from
    while (level >= 0 && (sizes.at(ty, level) > VALUE_LIMIT || depths.at(ty, level) > DEPTH_LIMIT)) level -= 1
    return level
  }
  return { decls, ranks, sizes, depths, level }
}

/** The depth {@link arbitraryFor} draws the values of `ty` to because further ones would be too large (T-P6-448) or too deep (T-P6-496); -1
 * when it draws only the smallest ones, `undefined` when it draws them as deep as those of any type. */
export function shallowerDepth(ty: TsirType, codec: ValueCodec): number | undefined {
  const { ranks, level } = boundsOf(ty, codec, DEFAULT_MAX_LENGTH)
  if (typeRank(ty, ranks) === undefined) return undefined
  const drawn = level(DEFAULT_MAX_DEPTH)
  return drawn === DEFAULT_MAX_DEPTH ? undefined : drawn
}

/** Build a fast-check arbitrary for every `TsirType` the model supports.
 *
 * Numbers are weighted toward special and boundary values, strings include
 * astral characters and lone surrogates, records keep declaration order with
 * an optional field absent or present (and `undefined` when present only where
 * its declared type admits it, `admitsUndefined`), unions dispatch by tag, collections
 * are size-bounded, and `{ref}` types recurse through `fc.letrec` under
 * `maxDepth`: each ref hop consumes one level (a union and the record of
 * its chosen variant share one), and a ref at the bound yields
 * the smallest values of its declaration (required fields only, empty
 * collections, none, the lowest-ranked variants; T-P4-10), so every sample
 * inhabits `ty`. Random expansion never exceeds `maxDepth` hops; the
 * smallest-value tail adds at most the declaration's finite rank.
 *
 * Every decision comes from `codec.form` (T-VAL-06): a type without a form
 * (`null`, `bigint`, a function, an option whose none is `null`, an
 * unresolved or ill-formed declaration) throws `TslValueError(<the form's
 * refusal>)` and is never sampled, the text being the translator oracle's
 * refusal for the same type; a raw position (`lib`, any `opaque` but `unknown`) and a map/set
 * key that is no primitive, literal or enum have no generator
 * (`RAW_POSITION`, `NO_KEY_GENERATOR`); a type with no finite value (a
 * declaration recursive through required fields only) is refused too. Map
 * and set keys draw only what their key form admits; records and unions
 * have the declared fields and variants only. Every sample is a tree: no
 * object is reachable twice (ADR-EL-014 as amended by CCR-EL-284, EL-COMP-009
 * §8.7).
 *
 * Invariant: every value yielded satisfies `codec.encodeAt(x, ty).ok` and
 * `codec.inhabits(codec.encode(x, ty), ty) === null`. */
export function arbitraryFor(
  ty: TsirType,
  codec: ValueCodec,
  options: ArbitraryOptions = {},
): fc.Arbitrary<unknown> {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH
  const maxLength = options.maxLength ?? DEFAULT_MAX_LENGTH
  // The form decides first: a type without one is refused with the codec's own
  // text (the oracle's refusal, byte for byte), a raw position has no generator.
  formAt(ty, codec)
  const { decls, ranks, sizes, depths, level: levelFrom } = boundsOf(ty, codec, maxLength)
  if (typeRank(ty, ranks) === undefined) throw noFiniteValue(ty, decls)
  const named = ty.k === "ref" ? decls.get(ty.decl)!.name : ty.k
  const [least, levels] = [sizes.at(ty, -1), depths.at(ty, -1)]
  if (least > VALUE_LIMIT) throw new Error(`not compared with Node beyond ${VALUE_LIMIT} parts of a value, and the smallest value of the type ${named} has ${least < 1e6 ? least : least.toExponential(1)}`)
  if (levels > DEPTH_LIMIT) throw new Error(`not compared with Node beyond ${DEPTH_LIMIT} levels of a value, and the value drawn as the smallest of the type ${named} has ${levels}`)
  const level = levelFrom(maxDepth)
  return fc
    .letrec(
      (tie) => {
        const b: Builder = { codec, tie, decls, ranks, smallest: new Map(), maxLength, literals: options.literals ?? {} }
        const nodes: Record<string, fc.Arbitrary<unknown>> & {
          __root: fc.Arbitrary<unknown>
        } = { __root: fc.constant(undefined) }
        // Register every declaration that has a finite value at every level,
        // so a ref at level `n` ties the declaration built with level `n - 1`. One that is too large there stands in no drawn value: the
        // parts of a value fit where the whole does. To build it can take a step for each of its parts (T-P6-450).
        for (let level = maxDepth - 1; level >= 0; level -= 1) {
          for (const [id, decl] of decls) {
            if (ranks.has(id) && sizes.at({ k: "ref", decl: id }, level + 1) <= VALUE_LIMIT) nodes[refKey(id, level)] = buildDeclAt(decl, level, b)
          }
        }
        nodes.__root = level < 0 ? smallestType(ty, b, options.pool) : buildTypeAt(ty, level, b, options.pool)
        return nodes
      },
    )
    .__root
}

/* ---------------- correlated values (T-P4-07) ---------------- */

/** One correlation step of a case: pick a group of same-typed positions
 * (`group`), a target and a source in it, and give the target the source's
 * value (a number shifted by `delta`: the boundary neighbours; `tiedNumber`). Indices are
 * taken modulo the sizes found in the value, so every step applies. */
export interface Tie {
  readonly group: number
  readonly target: number
  readonly source: number
  readonly delta: -1 | 0 | 1
  /** Broadcast: EVERY other position of the group takes the source's value
   * (shifted by `delta`), so a comparison deep in a structure meets its
   * operand wherever it is. */
  readonly all: boolean
}

/** How many times a group of positions of this type is offered to a tie
 * (default: 2 for other leaves, 1 for structures). Numbers weigh most: a
 * number comparison is where a boundary operator differs from its sibling. */
const GROUP_WEIGHT: Readonly<Record<string, number>> = { num: 4, unknown: 8 }

/** The share (per 100 cases) of cases with at least one tie. */
export const TIE_WEIGHT = 75
/** At most this many ties per case. */
export const MAX_TIES = 4

const tieArb: fc.Arbitrary<Tie> = fc.record({
  group: fc.nat(),
  target: fc.nat(),
  source: fc.nat(),
  delta: fc.oneof({ weight: 3, arbitrary: fc.constant(0 as const) }, { weight: 1, arbitrary: fc.constant(1 as const) }, { weight: 1, arbitrary: fc.constant(-1 as const) }),
  all: fc.oneof({ weight: 1, arbitrary: fc.constant(false) }, { weight: 2, arbitrary: fc.constant(true) }),
})

/** A position of a generated case that a tie can overwrite. `key` is the
 * position's type (positions with equal keys take each other's values and
 * stay well-typed); a `leaf` is a number, string, boolean or enum member. */
interface Slot {
  readonly key: string
  readonly leaf: boolean
  /** A string field with a directed pool: a tie may copy it elsewhere but
   * never overwrite it (a random string there would undo the pool). */
  readonly pinned: boolean
  /** In a value typed `unknown` (T-P6-412): how deep, 0 for such a value itself and for a dictionary of them. */
  readonly level?: number
  /** Of a record: its fields. */
  readonly fields?: readonly { readonly name: string; readonly type: TsirType }[]
  readonly get: () => unknown
  readonly set: (v: unknown) => void
}

/** The kind of position a primitive inside a value typed `unknown` is, by its `typeof`. */
const PRIMITIVE_KEYS: Readonly<Record<string, string>> = { number: "num", string: "str", boolean: "bool" }

/** The positions of `args` (the argument tuple, mutated in place later), in
 * a deterministic pre-order. Not positions: literal types, map keys and set
 * members (overwriting them could merge entries), the tag field of a union
 * member, and absent optional parts. */
function slotsOf(args: unknown[], params: readonly TsirType[], codec: ValueCodec, fields: LiteralPools["fields"]): Slot[] {
  const types: TypeTable = codec.types
  const out: Slot[] = []
  // A value typed `unknown` (T-P6-412): each primitive in it is a position of its kind (it meets the parameters of that type), and
  // each value in it, itself included, a position any other `unknown` may take the place of.
  const visitUnknown = (x: unknown, get: () => unknown, set: (v: unknown) => void, depth: number, level: number): void => {
    out.push({ key: "unknown", leaf: false, pinned: false, level, get, set })
    const kind = PRIMITIVE_KEYS[typeof x]
    if (kind !== undefined) out.push({ key: kind, leaf: true, pinned: false, level, get, set })
    if (depth > 64 || x === null || typeof x !== "object") return
    if (Array.isArray(x)) x.forEach((e, i) => visitUnknown(e, () => x[i], (v) => { x[i] = v }, depth + 1, level + 1))
    else {
      const o = x as Record<string, unknown>
      for (const k of Object.keys(o)) visitUnknown(o[k], () => o[k], (v) => { Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }) }, depth + 1, level + 1)
    }
  }
  const visit = (x: unknown, ty: TsirType, get: () => unknown, set: (v: unknown) => void, depth: number, field?: string): void => {
    if (isUnknownType(ty)) return visitUnknown(x, get, set, depth, 0)
    if (depth > 64 || x === undefined || x === null) return
    if (isDate(x)) {
      // Two dates meet, or are a moment apart. A `Date` member of a union is a position of the same kind.
      out.push({ key: "date", leaf: true, pinned: false, get, set })
      return
    }
    switch (ty.k) {
      case "num":
      case "str":
      case "bool": {
        const pinned = ty.k === "str" && field !== undefined && (fields?.[field]?.strings?.length ?? 0) > 0
        if (typeof x === (ty.k === "num" ? "number" : ty.k === "str" ? "string" : "boolean")) out.push({ key: ty.k, leaf: true, pinned, get, set })
        return
      }
      case "option":
        visit(x, ty.some, get, set, depth, field)
        return
      case "array":
      case "tuple": {
        if (!Array.isArray(x)) return
        out.push({ key: typeKey(ty), leaf: false, pinned: false, get, set })
        x.forEach((_e, i) => visit(x[i], ty.k === "array" ? ty.elem : ty.elems[i]!, () => x[i], (v) => { x[i] = v }, depth + 1))
        return
      }
      case "map":
        if (ty.plain === true) {
          // A plain object (T-P2-158): its own keys, in [[OwnPropertyKeys]] order; a write defines the own data property.
          if (typeof x !== "object" || x instanceof Map || Array.isArray(x)) return
          const o = x as Record<string, unknown>
          out.push({ key: typeKey(ty), leaf: false, pinned: false, ...(isUnknownType(ty.value) ? { level: 0 } : {}), get, set })
          for (const k of Object.keys(o)) visit(o[k], ty.value, () => o[k], (v) => { Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }) }, depth + 1)
          return
        }
        if (!(x instanceof Map)) return
        out.push({ key: typeKey(ty), leaf: false, pinned: false, get, set })
        for (const k of [...x.keys()]) visit(x.get(k), ty.value, () => x.get(k), (v) => { x.set(k, v) }, depth + 1)
        return
      case "set":
        if (x instanceof Set) out.push({ key: typeKey(ty), leaf: false, pinned: false, get, set })
        return
      case "ref": {
        const resolved = types.resolve(ty)
        if (resolved.k === "unresolved") return
        if (resolved.k === "type") {
          visit(x, resolved.ty, get, set, depth + 1)
          return
        }
        const decl = resolved.decl
        if (decl.k === "enum") {
          out.push({ key: `enum:${decl.id}`, leaf: true, pinned: false, get, set })
          return
        }
        if (decl.k === "typeofUnion") {
          // The position holds the member its value's `typeof` names: it is a position of that member's type (an array is
          // the `object` member, `tsir/0.16`, any other object the record member, `tsir/0.18`, never both in one union; no
          // member value is `null`).
          const member = decl.members.find((m) => {
            const kind = memberKindOf(m, (id) => types.decl(id)?.k)
            return kind !== undefined && typeofOfKind(kind) === typeof x
          })
          if (member !== undefined) visit(x, member, get, set, depth + 1, field)
          return
        }
        if (typeof x !== "object" || Array.isArray(x)) return
        const o = x as Record<string, unknown>
        let fields: readonly { readonly name: string; readonly type: TsirType }[]
        if (decl.k === "union") {
          const variant = decl.variants.find((v) => v.tag === o[decl.tagField])
          const record = variant === undefined ? undefined : types.decl(variant.record)
          if (record === undefined || record.k !== "record") {
            out.push({ key: `ref:${decl.id}`, leaf: false, pinned: false, get, set })
            return
          }
          fields = record.fields.filter((f) => f.name !== decl.tagField)
        } else fields = decl.fields
        out.push({ key: `ref:${decl.id}`, leaf: false, pinned: false, fields, get, set })
        for (const f of fields) {
          if (f.name in o) visit(o[f.name], f.type, () => o[f.name], (v) => { o[f.name] = v }, depth + 1, f.name)
        }
        return
      }
      default:
        return
    }
  }
  params.forEach((p, i) => visit(args[i], p, () => args[i], (v) => { args[i] = v }, 0))
  return out
}

/** A list or an object that is not empty. */
const holdsAny = (x: unknown): boolean => x !== null && typeof x === "object" && Object.keys(x).length > 0

/** What a tie gives of a number: the number, or one next to it. The copy of a zero is the other zero: to `===`, `>=` and `<=` the two are equal as two copies are, and
 * only there does `a >= b ? a : b` answer another number than with `>` (T-P6-683). Which position is the target takes no more than the low digits of `target`; a
 * small one, to which a failing case shrinks, copies the zero as it is, so that a minimal input has -0 only where the failure needs it. */
const tiedNumber = (v: number, { delta, target }: Tie): number => (delta !== 0 ? v + delta : v === 0 && target >= OTHER_ZERO_FROM ? -v : v)
const OTHER_ZERO_FROM = 2 ** 16

/** A value next to `v`, of another kind where there is one: `null` for `undefined` and back, 1 for "1" and `true`, a number ±1. What a
 * comparison of two `unknown`s must keep apart (T-P6-412). */
function nextTo(v: unknown, delta: -1 | 1): unknown {
  if (v === null) return undefined
  if (v === undefined) return null
  if (typeof v === "boolean") return delta === 1 ? Number(v) : !v
  if (typeof v === "number") return delta === 1 ? v + 1 : String(v)
  if (typeof v === "string" && String(Number(v)) === v) return Number(v)
  return structuredClone(v)
}

/** The `n`-th of `slots`; of the values typed `unknown`, three `n` of four pick among those at `level` only, if there are any. Most
 * values in one are deep in it, but a function reads it from the outside: `xs.includes(x)` meets the elements, a path starts at the root. */
function nearest(slots: readonly Slot[], n: number, level: number): Slot {
  const near = n % 4 === 3 ? [] : slots.filter((s) => s.level === level)
  return near.length === 0 ? slots[n % slots.length]! : near[Math.floor(n / 4) % near.length]!
}

/** Apply `ties` to a COPY of `args` (fast-check keeps the original for
 * shrinking). Each tie picks a group of same-typed positions (weighted by
 * `GROUP_WEIGHT`), a target (never a pinned position) and a distinct source
 * in it, and copies the source's value into the target, or into every
 * unpinned position of a leaf group for a broadcast; a number is shifted by
 * `delta`. The result inhabits the same types: a position only receives a
 * value of its own type. A copy that would give a value more than {@link DEPTH_LIMIT} levels is not made. */
export function correlate(args: readonly unknown[], params: readonly TsirType[], codec: ValueCodec, ties: readonly Tie[], literals?: LiteralPools): unknown[] {
  if (ties.length === 0) return [...args]
  const value = structuredClone(args) as unknown[]
  for (const tie of ties) {
    const groups = new Map<string, Slot[]>()
    for (const slot of slotsOf(value, params, codec, literals?.fields)) groups.set(slot.key, [...(groups.get(slot.key) ?? []), slot])
    const choices = [...groups.values()].filter((g) => g.length >= 2 && g.some((s) => !s.pinned)).flatMap((g) => Array.from({ length: GROUP_WEIGHT[g[0]!.key] ?? (g[0]!.leaf ? 2 : 1) }, () => g))
    if (choices.length === 0) break
    const group = choices[tie.group % choices.length]!
    const targets = group.filter((s) => !s.pinned)
    // A value of `unknown` that holds others keeps them where another can take the copy: `xs.includes(x)` needs both.
    const open = targets.filter((s) => s.level === 0 && !holdsAny(s.get()))
    const target = nearest(open.length === 0 || tie.target % 4 === 3 ? targets : open, tie.target, 0)
    const others = group.filter((s) => s !== target)
    const source = nearest(others, tie.source, 1)
    const v = source.get()
    const shifted = (): unknown => (tie.delta !== 0 && group[0]!.key === "unknown" ? nextTo(v, tie.delta) : typeof v === "number" ? tiedNumber(v, tie) : isDate(v) ? new Date(v.getTime() + tie.delta) : structuredClone(v))
    // A broadcast writes leaves only: overwriting nested structures in
    // sequence would detach the positions collected inside them.
    if (tie.all && group[0]!.leaf) {
      for (const slot of targets) if (slot !== source) slot.set(shifted())
    } else {
      const before = target.get()
      target.set(shifted())
      // A structure in another place can stand deeper than its type is drawn (T-P6-496).
      if (anyTooDeep(value)) target.set(before)
    }
  }
  return value
}

/** Values of one case that the source asks for together (T-P6-696). `fields`: a record gets the literals of one entry of
 * {@link LiteralPools.together}, the outermost record three times of four. `number`: one number is not finite while the others keep their
 * values, which no copy of a number gives. */
export interface Asked {
  readonly fields: { readonly holder: number; readonly pick: number } | null
  readonly number: { readonly target: number; readonly value: number } | null
}

/** The share (per 100 cases) of cases with literals that one branch asks together, where the module has such. */
export const TOGETHER_WEIGHT = 35
/** The share (per 100 cases) of cases with one number that is not finite, where the module asks for that and the case has two numbers. */
export const NOT_FINITE_WEIGHT = 30

const askedArb: fc.Arbitrary<Asked> = fc.record({
  fields: fc.oneof({ weight: 100 - TOGETHER_WEIGHT, arbitrary: fc.constant(null) }, { weight: TOGETHER_WEIGHT, arbitrary: fc.record({ holder: fc.nat(), pick: fc.nat() }) }),
  number: fc.oneof({ weight: 100 - NOT_FINITE_WEIGHT, arbitrary: fc.constant(null) }, { weight: NOT_FINITE_WEIGHT, arbitrary: fc.record({ target: fc.nat(), value: fc.constantFrom(Infinity, -Infinity, Number.NaN) }) }),
})

/** Whether a value of `ty` may be the literal `value`. */
function takesLiteral(ty: TsirType, value: string | number, types: TypeTable): boolean {
  if (ty.k === "option") return takesLiteral(ty.some, value, types)
  if (ty.k === "str" || ty.k === "num") return typeof value === (ty.k === "str" ? "string" : "number")
  if (ty.k !== "ref") return false
  const resolved = types.resolve(ty)
  if (resolved.k === "type") return takesLiteral(resolved.ty, value, types)
  return resolved.k === "decl" && resolved.decl.k === "enum" && (resolved.decl.members as readonly unknown[]).includes(value)
}

/** Apply `asked` to a COPY of `args`. */
export function correlateAsked(args: readonly unknown[], params: readonly TsirType[], codec: ValueCodec, asked: Asked, literals: LiteralPools): unknown[] {
  const together = literals.together ?? []
  const value = structuredClone(args) as unknown[]
  const slots = slotsOf(value, params, codec, literals.fields)
  if (asked.fields !== null && together.length > 0) {
    const wanted = Object.entries(together[asked.fields.pick % together.length]!)
    const holders = slots.filter((s) => wanted.every(([name, literal]) => s.fields?.some((f) => f.name === name && takesLiteral(f.type, literal, codec.types)) === true))
    if (holders.length > 0) {
      const { holder } = asked.fields
      const held = (holder % 4 === 3 ? holders[Math.floor(holder / 4) % holders.length]! : holders[0]!).get() as Record<string, unknown>
      for (const [name, literal] of wanted) held[name] = literal
    }
  }
  const numbers = slots.filter((s) => s.key === "num" && s.level === undefined)
  if (asked.number !== null && literals.asksFinite === true && numbers.length > 1) numbers[asked.number.target % numbers.length]!.set(asked.number.value)
  return value
}

/** One read of a case (T-P6-412): the `target`-th string of the case becomes the names on a way into one of its plain objects, `steps`
 * deep, a name being chosen by `picks`. With `again`, the next string shares the start of the way before and ends in a literal: `"a.b"` and
 * `"a.*"`, two questions to one object. `end` says what the last name is: the one on the way, one that is not there, or a literal the
 * module compares with (`"*"`), after the first name of a path. Two more relate the literal to the object (T-P6-696): with `key`, a name
 * on the outside of the object BECOMES the literal, and the string asks for it, alone or with a second literal behind it (`"*"` or `"*.*"`
 * of `{ "*": … }`); with `alone`, the string is the literal, and in half the cases one value beside it is `null`, whose `typeof` is an object's.
 * With `past`, the string asks an object of the outermost one for a name it has not (`"a._"`), and no literal is asked for. */
export interface KeyTie {
  readonly target: number
  readonly holder: number
  readonly picks: readonly number[]
  readonly end: "own" | "missing" | "literal" | "key" | "alone" | "past"
  readonly pick: number
  readonly again: boolean
}

const keyTieOf = (end: fc.Arbitrary<KeyTie["end"]>): fc.Arbitrary<KeyTie> => fc.record({
  target: fc.nat(),
  holder: fc.nat(),
  picks: fc.array(fc.nat(), { minLength: 1, maxLength: 3 }),
  end,
  pick: fc.nat(),
  again: fc.boolean(),
})
const keyTieArb = keyTieOf(fc.oneof({ weight: 6, arbitrary: fc.constant("own" as const) }, { weight: 1, arbitrary: fc.constant("missing" as const) }, { weight: 2, arbitrary: fc.constant("literal" as const) }))
const loneTieArb = keyTieOf(fc.oneof({ weight: 6, arbitrary: fc.constant("key" as const) }, { weight: 4, arbitrary: fc.constant("alone" as const) }, { weight: 3, arbitrary: fc.constant("past" as const) }))

/** The share (per 100 cases) of cases with at least one {@link KeyTie}, of a function that takes both a string and a value with keys
 * that no type names. */
export const KEY_TIE_WEIGHT = 80
/** Of these, the cases (per 100 of all) with one read `key`, `alone` or `past`, and no other: chosen read by read among the others, such reads
 * put a literal into most cases, and what shows only without one (`"a._"`, no `"*"`) was drawn less than half as often (T-P6-696). */
export const LONE_TIE_WEIGHT = 45

/** A plain object with at least one own key. */
const isKeyed = (x: unknown): boolean => x !== null && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length > 0

/** `o` with its key `from` called `to`, in place and in the same order; as it is where it has a key `to`. */
function renameKey(o: Record<string, unknown>, from: string, to: string): void {
  if (Object.hasOwn(o, to)) return
  const entries = Object.entries(o)
  for (const [key] of entries) delete o[key]
  for (const [key, value] of entries) Object.defineProperty(o, key === from ? to : key, { value, writable: true, enumerable: true, configurable: true })
}

/** Apply `reads` to a COPY of `args`. A module that splits or joins on a separator gets a path of names, any other one name: a random
 * string is almost never a key of the same case, and a read of a key that is not there tells little. The strings inside a value typed
 * `unknown` are data and stay. */
export function correlateKeys(args: readonly unknown[], params: readonly TsirType[], codec: ValueCodec, reads: readonly KeyTie[], literals?: LiteralPools): unknown[] {
  if (reads.length === 0) return [...args]
  const value = structuredClone(args) as unknown[]
  const slots = slotsOf(value, params, codec, literals?.fields)
  const strings = slots.filter((s) => s.key === "str" && !s.pinned && s.level === undefined)
  const holders = slots.filter((s) => s.level !== undefined && isKeyed(s.get()))
  if (strings.length === 0 || holders.length === 0) return value
  const lasts = (literals?.compared ?? []).filter((s) => s.length > 0)
  // A separator is an ASCII mark the module has as a literal and compares nothing with.
  const separators = (literals?.strings ?? []).filter((s) => isSeparator(s) && s <= "~" && !lasts.includes(s))
  let before: { readonly names: readonly string[]; readonly target: number } | undefined
  for (const read of reads) {
    if (read.again && before !== undefined && strings.length > 1 && before.names.length > 0 && lasts.length > 0) {
      const { names, target } = before
      strings[(target + 1) % strings.length]!.set([...names.slice(0, read.pick % names.length), lasts[read.holder % lasts.length]!].join(separators[0] ?? ""))
      continue
    }
    const separator = separators[read.pick % separators.length]
    if ((read.end === "key" || read.end === "alone") && lasts.length > 0) {
      const literal = lasts[read.pick % lasts.length]!
      const object = nearest(holders, read.holder, 0).get() as Record<string, unknown>
      const keys = Object.keys(object)
      const names = [literal]
      if (read.end === "key") {
        // Most often one with an object behind it, put there if there is none: a way goes on there.
        const inner = keys.filter((key) => isKeyed(object[key]))
        const from = inner.length === 0 || read.picks[0]! % 4 === 3 ? keys : inner
        renameKey(object, from[read.picks[0]! % from.length]!, literal)
        const held = object[literal]
        if (inner.length === 0 && read.picks[0]! % 4 !== 3) {
          object[literal] = { a: held }
          if (anyTooDeep(value)) object[literal] = held
        }
        if (separator !== undefined && read.picks.length > 1 && read.picks[1]! % 4 !== 3) names.push(lasts[Math.floor(read.picks[1]! / 4) % lasts.length]!)
      } else if (read.picks[0]! % 2 === 0) object[keys[read.holder % keys.length]!] = null
      strings[read.target % strings.length]!.set(names.join(separator ?? ""))
      // The last read of the case: one after it would mostly ask for something else with the same string.
      break
    }
    let at = nearest(holders, read.holder, 0).get()
    const names: string[] = []
    for (const pick of separator === undefined || read.end === "past" ? read.picks.slice(0, 1) : read.picks) {
      if (!isKeyed(at)) break
      const all = Object.keys(at as object)
      const inner = read.end === "past" ? all.filter((key) => isKeyed((at as Record<string, unknown>)[key])) : []
      const keys = inner.length > 0 ? inner : all
      const name = keys[pick % keys.length]!
      names.push(name)
      at = (at as Record<string, unknown>)[name]
    }
    if (read.end === "past" || (read.end === "missing" && read.target % 2 === 1)) names.push("_")
    else if (read.end === "missing") names[names.length - 1] += "_"
    if (read.end === "literal" && lasts.length > 0) names[separator === undefined ? 0 : Math.max(1, names.length - 1)] = lasts[read.pick % lasts.length]!
    strings[read.target % strings.length]!.set(names.join(separator ?? ""))
    before = { names, target: read.target }
  }
  return value
}

/** The inputs of one call (T-P4-07): each parameter from `arbitraryFor`
 * (with its parameter-directed pool), then, in `TIE_WEIGHT` % of the cases,
 * up to `MAX_TIES` ties that make values of the case EQUAL or ADJACENT
 * across parameters, fields and elements (`field === bound`, `x` and
 * `x ± 1`, two equal paths). Independent draws almost never coincide, yet
 * boundary conditions (`<` against `<=`) and equality branches differ only
 * there. Deterministic under a seed, and shrinkable: fast-check shrinks the
 * ties toward none.
 *
 * Every case is a tree: no object is reachable twice, across parameters
 * too, because a tie copies a structure (`structuredClone`) and never shares
 * it. Under Tier-1 ownership a runnable declaration cannot observe argument
 * aliasing within its contract, so shared references are not drawn
 * (ADR-EL-014 as amended by CCR-EL-284, EL-COMP-009 §8.7). */
export function argumentsArbitrary(
  params: readonly TsirType[],
  codec: ValueCodec,
  options: ArbitraryOptions & { readonly paramPools?: readonly (LeafPool | null)[] } = {},
): fc.Arbitrary<unknown[]> {
  const { paramPools, ...base } = options
  const each = params.map((p, i) => {
    const pool = paramPools?.[i]
    return arbitraryFor(p, codec, pool === null || pool === undefined ? base : { ...base, pool })
  })
  const ties = fc.oneof(
    { weight: 100 - TIE_WEIGHT, arbitrary: fc.constant<Tie[]>([]) },
    { weight: TIE_WEIGHT, arbitrary: fc.array(tieArb, { minLength: 1, maxLength: MAX_TIES }) },
  )
  const copied = fc.tuple(fc.tuple(...each), ties).map(([args, t]) => correlate(args as unknown[], params, codec, t, base.literals))
  const { literals } = base
  const tied = literals === undefined || ((literals.together ?? []).length === 0 && literals.asksFinite !== true)
    ? copied
    : fc.tuple(copied, askedArb).map(([args, asked]) => correlateAsked(args, params, codec, asked, literals))
  if (!readsByKey(params, codec)) return tied
  const reads = fc.oneof(
    { weight: 100 - KEY_TIE_WEIGHT, arbitrary: fc.constant<KeyTie[]>([]) },
    { weight: KEY_TIE_WEIGHT - LONE_TIE_WEIGHT, arbitrary: fc.array(keyTieArb, { minLength: 1, maxLength: MAX_TIES }) },
    { weight: LONE_TIE_WEIGHT, arbitrary: loneTieArb.map((read) => [read]) },
  )
  return fc.tuple(tied, reads).map(([args, r]) => correlateKeys(args, params, codec, r, base.literals))
}

/** Whether `params` hold a value typed `unknown` and, elsewhere, a string: only then has a case a string that may name a key of it. */
function readsByKey(params: readonly TsirType[], codec: ValueCodec): boolean {
  let holder = false
  let string = false
  const seen = new Set<TypeId>()
  /** What to read, each once: a tuple can hold one type at many places (T-P6-448). A set gives what is added while it is read. */
  const open = new Set(params)
  const add = (types: readonly TsirType[]): void => types.forEach((ty) => open.add(ty))
  for (const ty of open) {
    if (isUnknownType(ty)) holder = true
    switch (ty.k) {
      case "str": string = true; break
      case "array": add([ty.elem]); break
      case "tuple": add(ty.elems); break
      case "option": add([ty.some]); break
      case "map": add([ty.value]); break
      case "ref": {
        if (seen.has(ty.decl)) break
        seen.add(ty.decl)
        const decl = codec.types.decl(ty.decl)
        if (decl?.k === "record") add(decl.fields.map((f) => f.type))
        else if (decl?.k === "alias") add([decl.target])
        else if (decl?.k === "union") add(decl.variants.map((v) => ({ k: "ref", decl: v.record })))
        else if (decl?.k === "typeofUnion") add(decl.members)
        break
      }
    }
  }
  return holder && string
}

/** The `--smt-inputs` integration (T-PS-05): mix SMT-enumerated
 * precondition-satisfying inputs (see `enumerateInputs` in
 * `@ts-lean/smt`) into a random generator stream. `weight` (per 100
 * samples) is drawn from `smtInputs` and the rest from `random`. Both
 * sides are deterministic for a given seed: fast-check draws are
 * seed-driven and the enumerator is deterministic by construction. */
export function withSmtInputs<T>(
  random: fc.Arbitrary<T>,
  smtInputs: readonly T[],
  weight = 50,
): fc.Arbitrary<T> {
  if (smtInputs.length === 0) return random
  const share = Math.min(100, Math.max(0, weight))
  // An fc.nat index keeps the arbitrary pure and seed-replayable (a
  // stateful cursor inside a map would break fast-check's determinism).
  const smt = fc.nat(smtInputs.length - 1).map((i) => smtInputs[i]!)
  return fc.oneof({ weight: share, arbitrary: smt }, { weight: 100 - share, arbitrary: random })
}
