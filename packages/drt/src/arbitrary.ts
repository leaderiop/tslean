import * as fc from "fast-check"
import type { TsirType, TsirTypeDecl, TypeId, TypeTable } from "@ts-lean/tsir"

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
}

/** The share (per 100 draws) of a `str`/`num` leaf taken from its literal pool. */
export const LITERAL_WEIGHT = 25

/** The share (per 100 draws) of a `str`/`num` leaf with a directed pool (a
 * field or parameter the code compares against literals) taken from that
 * pool; the rest keeps the undirected mix, so the "no literal matched" path
 * is still exercised. */
export const DIRECTED_WEIGHT = 85

const DEFAULT_MAX_DEPTH = 3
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
 * where boundary operators differ. */
function numberArb(): fc.Arbitrary<number> {
  return fc.oneof(
    { weight: 30, arbitrary: fc.constantFrom(...SPECIAL_NUMBERS) },
    { weight: 30, arbitrary: fc.integer({ min: -16, max: 16 }) },
    { weight: 40, arbitrary: fc.double() },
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

/** Walk a type and collect every referenced declaration, so `fc.letrec` can
 * tie the whole recursion graph in one knot. */
function collectDecls(
  ty: TsirType,
  types: TypeTable,
  into: Map<TypeId, TsirTypeDecl>,
): void {
  const visit = (t: TsirType): void => {
    if (t.k === "ref") {
      if (into.has(t.decl)) return
      const decl = types.decl(t.decl)
      if (decl === undefined) throw new Error(`tsl-value: unresolved declaration ${t.decl}`)
      into.set(t.decl, decl)
      visitDecl(decl)
    } else if (t.k === "array") {
      visit(t.elem)
    } else if (t.k === "tuple") {
      t.elems.forEach(visit)
    } else if (t.k === "option") {
      visit(t.some)
    } else if (t.k === "map") {
      visit(t.key)
      visit(t.value)
    } else if (t.k === "set") {
      visit(t.elem)
    } else if (t.k === "fn") {
      t.params.forEach(visit)
      visit(t.result)
    } else if (t.k === "lib") {
      t.args.forEach(visit)
    }
  }
  // The declaration graph (aliases are nodes of the letrec knot, not resolved away): dispatch on the kind.
  const visitDecl = (decl: TsirTypeDecl): void => {
    switch (decl.k) {
      case "record":
        decl.fields.forEach((field) => visit(field.type))
        return
      case "union":
        decl.variants.forEach((variant) => visit({ k: "ref", decl: variant.record }))
        return
      case "alias":
        visit(decl.target)
        return
      case "enum":
        return
    }
  }
  visit(ty)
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
 * The ranks are the least fixpoint of those equations over the whole
 * declaration graph (mutual recursion such as `Policy` ↔ `Rule` included),
 * reached by Kleene iteration from "no rank" (∞): the equations are monotone
 * and ranks are naturals, so the iteration decreases and terminates. At the
 * fixpoint every required field and every smallest variant of a ranked
 * declaration has a strictly lower rank, so the smallest-value construction
 * (`smallestDecl`) descends and terminates. Function, library-model, opaque
 * and bigint types count as rank 0 here: the builders refuse them with their
 * own reason. */
function finiteRanks(decls: ReadonlyMap<TypeId, TsirTypeDecl>): ReadonlyMap<TypeId, number> {
  let ranks = new Map<TypeId, number>()
  const declRank = (decl: TsirTypeDecl, at: ReadonlyMap<TypeId, number>): number | undefined => {
    switch (decl.k) {
      case "enum":
        return decl.members.length > 0 ? 1 : undefined
      case "alias": {
        const target = typeRank(decl.target, at)
        return target === undefined ? undefined : target + 1
      }
      case "union": {
        const variants = decl.variants
          .map((variant) => at.get(variant.record))
          .filter((rank): rank is number => rank !== undefined)
        return variants.length === 0 ? undefined : Math.min(...variants) + 1
      }
      case "record": {
        let highest = 0
        for (const field of decl.fields) {
          if (field.optional) continue
          const rank = typeRank(field.type, at)
          if (rank === undefined) return undefined
          highest = Math.max(highest, rank)
        }
        return highest + 1
      }
    }
  }
  for (let changed = true; changed; ) {
    changed = false
    const next = new Map<TypeId, number>()
    for (const [id, decl] of decls) {
      const rank = declRank(decl, ranks)
      if (rank !== undefined) next.set(id, rank)
      if (rank !== ranks.get(id)) changed = true
    }
    ranks = next
  }
  return ranks
}

/** The rank of a type under `ranks` (see `finiteRanks`); `undefined` when the
 * type has no finite value. */
function typeRank(ty: TsirType, ranks: ReadonlyMap<TypeId, number>): number | undefined {
  switch (ty.k) {
    case "ref": return ranks.get(ty.decl)
    case "tuple": {
      let highest = 0
      for (const elem of ty.elems) {
        const rank = typeRank(elem, ranks)
        if (rank === undefined) return undefined
        highest = Math.max(highest, rank)
      }
      return highest
    }
    default: return 0
  }
}

/** Everything the builders share: the tie of `fc.letrec`, the finiteness
 * ranks, and the memoized smallest-value arbitraries. */
interface Builder {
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

/** Composite strings (T-P4-07): one or two literals of the pool and a last
 * part (mostly a literal the module compares against), joined by one of the
 * pool's one-character punctuation literals — the separator the code splits
 * or joins on. `spec.split(".")` followed by `terminal === "*"` needs
 * `"a.b.*"`, which no single literal and no random string is. Undefined when
 * the pool has no separator. */
function composite(pool: readonly string[] | undefined, compared: readonly string[] | undefined): fc.Arbitrary<string> | undefined {
  if (pool === undefined) return undefined
  const separators = pool.filter((s) => s.length === 1 && /[^\p{L}\p{N}\s]/u.test(s))
  const parts = pool.filter((s) => s.length > 0)
  if (separators.length === 0 || parts.length === 0) return undefined
  const lasts = (compared ?? []).filter((s) => s.length > 0)
  const last = lasts.length === 0 ? fc.constantFrom(...parts) : fc.oneof({ weight: 3, arbitrary: fc.constantFrom(...lasts) }, { weight: 1, arbitrary: fc.constantFrom(...parts) })
  return fc
    .tuple(fc.constantFrom(...separators), fc.array(fc.constantFrom(...parts), { minLength: 1, maxLength: 2 }), last)
    .map(([sep, xs, end]) => [...xs, end].join(sep))
}

const finite = (ty: TsirType, b: Builder): boolean => typeRank(ty, b.ranks) !== undefined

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

function noneOf(ty: Extract<TsirType, { k: "option" }>): fc.Arbitrary<unknown> {
  return ty.none === "undef"
    ? fc.constant(undefined)
    : ty.none === "null"
      ? fc.constant(null)
      : fc.constantFrom(undefined, null)
}

/** A leaf's arbitrary: random, mixed with the module pool, and (for a field
 * or parameter the code compares against literals) with its directed pool. */
function leafArb(ty: TsirType, b: Builder, pool?: LeafPool): fc.Arbitrary<unknown> | undefined {
  switch (ty.k) {
    case "num": return withPool(withPool(numberArb(), b.literals.numbers), pool?.numbers, DIRECTED_WEIGHT)
    case "str": return withPool(withPool(stringArb(), b.literals.strings, LITERAL_WEIGHT, composite(b.literals.strings, b.literals.compared)), pool?.strings, DIRECTED_WEIGHT)
    case "bool": return fc.boolean()
    case "undef": return fc.constant(undefined)
    case "null": return fc.constant(null)
    case "void": return fc.constant(undefined)
    case "lit": return fc.constant(ty.value)
    case "bigint":
      // tsl-value/0 carries no bigint form today; the merged encoder refuses
      // it, so generating one would only produce cases the oracle rejects.
      throw new Error("tsl-value: bigint values are outside DRT generation (EL-COMP-009)")
    case "fn":
    case "lib":
    case "opaque":
      throw new Error(`tsl-value: type kind "${ty.k}" is outside DRT generation`)
    default:
      return undefined
  }
}

/** The smallest values of a type: what a `{ref}` at the depth bound yields.
 * Collections are empty, options are none, and a declaration is built by
 * `smallestDecl`. Primitives stay random (they add no nesting). */
function smallestType(ty: TsirType, b: Builder, pool?: LeafPool): fc.Arbitrary<unknown> {
  const leaf = leafArb(ty, b, pool)
  if (leaf !== undefined) return leaf
  switch (ty.k) {
    case "array": return emptyArray()
    case "set": return emptySet()
    case "map": return emptyMap()
    case "option": return noneOf(ty)
    case "tuple": return fc.tuple(...ty.elems.map((elem) => smallestType(elem, b)))
    case "ref": return smallestDecl(ty.decl, b)
    default: throw new Error(`ts-lean internal error: no smallest value for ${ty.k}`)
  }
}

/** The smallest values of a declaration: a record with only its required
 * fields (each smallest), a union over its lowest-ranked variants, an enum's
 * members, an alias's target. Every declaration visited has a strictly lower
 * rank than its parent, so this terminates (see `finiteRanks`). */
function smallestDecl(id: TypeId, b: Builder): fc.Arbitrary<unknown> {
  const cached = b.smallest.get(id)
  if (cached !== undefined) return cached
  const decl = b.decls.get(id)
  const rank = b.ranks.get(id)
  if (decl === undefined || rank === undefined) throw noFiniteValue({ k: "ref", decl: id }, b.decls)
  let arb: fc.Arbitrary<unknown>
  switch (decl.k) {
    case "enum":
      arb = fc.constantFrom(...decl.members)
      break
    case "alias":
      arb = smallestType(decl.target, b)
      break
    case "union": {
      const lowest = decl.variants.filter((variant) => b.ranks.get(variant.record) === rank - 1)
      arb = fc.oneof(...lowest.map((variant) =>
        smallestDecl(variant.record, b).map(
          (inner) => ({ [decl.tagField]: variant.tag, ...(inner as Record<string, unknown>) }),
        )))
      break
    }
    case "record": {
      const model: Record<string, fc.Arbitrary<unknown>> = {}
      for (const field of decl.fields) {
        if (!field.optional) model[field.name] = smallestType(field.type, b, b.literals.fields?.[field.name])
      }
      arb = fc.record(model)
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
    case "map":
      if (!finite(ty.key, b) || !finite(ty.value, b)) return emptyMap()
      return fc
        .array(fc.tuple(buildTypeAt(ty.key, level, b), buildTypeAt(ty.value, level, b)), { minLength: 0, maxLength: b.maxLength })
        .map((entries) => new Map(entries))
    case "set":
      if (!finite(ty.elem, b)) return emptySet()
      return fc
        .array(buildTypeAt(ty.elem, level, b), { minLength: 0, maxLength: b.maxLength })
        .map((values) => new Set(values))
    case "ref":
      if (!finite(ty, b)) throw noFiniteValue(ty, b.decls)
      if (level <= 0) return smallestDecl(ty.decl, b)
      return b.tie(refKey(ty.decl, level - 1))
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
    case "union":
      return buildUnionAt(decl, level, b)
    case "record":
      return buildRecordAt(decl, level, b)
  }
}

function buildUnionAt(decl: Extract<TsirTypeDecl, { readonly k: "union" }>, level: number, b: Builder): fc.Arbitrary<unknown> {
  // A variant whose record has no finite value is never generated.
  const tagged = decl.variants
    .filter((variant) => b.ranks.has(variant.record))
    .map((variant) =>
      b.tie(refKey(variant.record, level)).map(
        (inner) => ({ [decl.tagField]: variant.tag, ...(inner as Record<string, unknown>) }),
      ))
  return fc.oneof(...tagged)
}

function buildRecordAt(decl: Extract<TsirTypeDecl, { readonly k: "record" }>, level: number, b: Builder): fc.Arbitrary<unknown> {
  const model: Record<string, fc.Arbitrary<unknown>> = {}
  const required: string[] = []
  for (const field of decl.fields) {
    const pool = b.literals.fields?.[field.name]
    if (field.optional) {
      // An optional field with no finite value is always absent.
      if (!finite(field.type, b)) continue
      // Non-required record keys may be omitted entirely (absent) and the
      // oneof may yield `undefined`, so both EL-COMP-009 §2 corners fire.
      model[field.name] = fc.oneof(fc.constant(undefined), buildTypeAt(field.type, level, b, pool))
    } else {
      model[field.name] = buildTypeAt(field.type, level, b, pool)
      required.push(field.name)
    }
  }
  return fc.record(model, { requiredKeys: required })
}

/** Build a fast-check arbitrary for every `TsirType` the model supports.
 *
 * Numbers are weighted toward special and boundary values, strings include
 * astral characters and lone surrogates, records keep declaration order with
 * absent-vs-undefined optional corners, unions dispatch by tag, collections
 * are size-bounded, and `{ref}` types recurse through `fc.letrec` under
 * `maxDepth`: each ref hop consumes one level (a union and the record of
 * its chosen variant share one), and a ref at the bound yields
 * the smallest values of its declaration (required fields only, empty
 * collections, none, the lowest-ranked variants; T-P4-10), so every sample
 * inhabits `ty`. Random expansion never exceeds `maxDepth` hops; the
 * smallest-value tail adds at most the declaration's finite rank.
 *
 * Refused (thrown `tsl-value:` errors, never an ill-typed sample): function,
 * library-model, opaque and bigint types (bigints have no tsl-value/0 form
 * yet), and a type with no finite value (a declaration recursive through
 * required fields only). For identity aliasing use `heapShapedFor`. */
export function arbitraryFor(
  ty: TsirType,
  types: TypeTable,
  options: ArbitraryOptions = {},
): fc.Arbitrary<unknown> {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH
  const maxLength = options.maxLength ?? DEFAULT_MAX_LENGTH
  const decls = new Map<TypeId, TsirTypeDecl>()
  collectDecls(ty, types, decls)
  const ranks = finiteRanks(decls)
  if (typeRank(ty, ranks) === undefined) throw noFiniteValue(ty, decls)
  return fc
    .letrec(
      (tie) => {
        const b: Builder = { tie, decls, ranks, smallest: new Map(), maxLength, literals: options.literals ?? {} }
        const nodes: Record<string, fc.Arbitrary<unknown>> & {
          __root: fc.Arbitrary<unknown>
        } = { __root: fc.constant(undefined) }
        // Register every declaration that has a finite value at every level,
        // so a ref at level `n` ties the declaration built with level `n - 1`.
        for (let level = maxDepth - 1; level >= 0; level -= 1) {
          for (const [id, decl] of decls) {
            if (ranks.has(id)) nodes[refKey(id, level)] = buildDeclAt(decl, level, b)
          }
        }
        nodes.__root = buildTypeAt(ty, maxDepth, b, options.pool)
        return nodes
      },
    )
    .__root
}

/* ---------------- correlated values (T-P4-07) ---------------- */

/** One correlation step of a case: pick a group of same-typed positions
 * (`group`), a target and a source in it, and give the target the source's
 * value (a number shifted by `delta`: the boundary neighbours). Indices are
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
const GROUP_WEIGHT: Readonly<Record<string, number>> = { num: 4 }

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
  readonly get: () => unknown
  readonly set: (v: unknown) => void
}

/** The positions of `args` (the argument tuple, mutated in place later), in
 * a deterministic pre-order. Not positions: literal types, map keys and set
 * members (overwriting them could merge entries), the tag field of a union
 * member, and absent optional parts. */
function slotsOf(args: unknown[], params: readonly TsirType[], types: TypeTable, fields: LiteralPools["fields"]): Slot[] {
  const out: Slot[] = []
  const visit = (x: unknown, ty: TsirType, get: () => unknown, set: (v: unknown) => void, depth: number, field?: string): void => {
    if (depth > 64 || x === undefined || x === null) return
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
        out.push({ key: JSON.stringify(ty), leaf: false, pinned: false, get, set })
        x.forEach((_e, i) => visit(x[i], ty.k === "array" ? ty.elem : ty.elems[i]!, () => x[i], (v) => { x[i] = v }, depth + 1))
        return
      }
      case "map":
        if (!(x instanceof Map)) return
        out.push({ key: JSON.stringify(ty), leaf: false, pinned: false, get, set })
        for (const k of [...x.keys()]) visit(x.get(k), ty.value, () => x.get(k), (v) => { x.set(k, v) }, depth + 1)
        return
      case "set":
        if (x instanceof Set) out.push({ key: JSON.stringify(ty), leaf: false, pinned: false, get, set })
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
        if (typeof x !== "object" || Array.isArray(x)) return
        const o = x as Record<string, unknown>
        out.push({ key: `ref:${decl.id}`, leaf: false, pinned: false, get, set })
        let fields: readonly { readonly name: string; readonly type: TsirType }[]
        if (decl.k === "union") {
          const variant = decl.variants.find((v) => v.tag === o[decl.tagField])
          const record = variant === undefined ? undefined : types.decl(variant.record)
          if (record === undefined || record.k !== "record") return
          fields = record.fields.filter((f) => f.name !== decl.tagField)
        } else fields = decl.fields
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

/** Apply `ties` to a COPY of `args` (fast-check keeps the original for
 * shrinking). Each tie picks a group of same-typed positions (weighted by
 * `GROUP_WEIGHT`), a target (never a pinned position) and a distinct source
 * in it, and copies the source's value into the target, or into every
 * unpinned position of a leaf group for a broadcast; a number is shifted by
 * `delta`. The result inhabits the same types: a position only receives a
 * value of its own type. */
export function correlate(args: readonly unknown[], params: readonly TsirType[], types: TypeTable, ties: readonly Tie[], literals?: LiteralPools): unknown[] {
  if (ties.length === 0) return [...args]
  const value = structuredClone(args) as unknown[]
  for (const tie of ties) {
    const groups = new Map<string, Slot[]>()
    for (const slot of slotsOf(value, params, types, literals?.fields)) groups.set(slot.key, [...(groups.get(slot.key) ?? []), slot])
    const choices = [...groups.values()].filter((g) => g.length >= 2 && g.some((s) => !s.pinned)).flatMap((g) => Array.from({ length: GROUP_WEIGHT[g[0]!.key] ?? (g[0]!.leaf ? 2 : 1) }, () => g))
    if (choices.length === 0) break
    const group = choices[tie.group % choices.length]!
    const targets = group.filter((s) => !s.pinned)
    const target = targets[tie.target % targets.length]!
    const others = group.filter((s) => s !== target)
    const source = others[tie.source % others.length]!
    const v = source.get()
    const shifted = (): unknown => (typeof v === "number" ? (tie.delta === 0 ? v : v + tie.delta) : structuredClone(v))
    // A broadcast writes leaves only: overwriting nested structures in
    // sequence would detach the positions collected inside them.
    if (tie.all && group[0]!.leaf) {
      for (const slot of targets) if (slot !== source) slot.set(shifted())
    } else target.set(shifted())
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
 * ties toward none. */
export function argumentsArbitrary(
  params: readonly TsirType[],
  types: TypeTable,
  options: ArbitraryOptions & { readonly paramPools?: readonly (LeafPool | null)[] } = {},
): fc.Arbitrary<unknown[]> {
  const { paramPools, ...base } = options
  const each = params.map((p, i) => {
    const pool = paramPools?.[i]
    return arbitraryFor(p, types, pool === null || pool === undefined ? base : { ...base, pool })
  })
  const ties = fc.oneof(
    { weight: 100 - TIE_WEIGHT, arbitrary: fc.constant<Tie[]>([]) },
    { weight: TIE_WEIGHT, arbitrary: fc.array(tieArb, { minLength: 1, maxLength: MAX_TIES }) },
  )
  return fc.tuple(fc.tuple(...each), ties).map(([args, t]) => correlate(args as unknown[], params, types, t, base.literals))
}

/** Heap-shaped generator for array-of-records types: the second element of
 * each generated array is the same object as the first (identity aliasing),
 * which is what exercises P3's escape and identity refusals. */
export function heapShapedFor(
  elemTy: TsirType,
  types: TypeTable,
  options: ArbitraryOptions = {},
): fc.Arbitrary<unknown> {
  const inner = arbitraryFor(elemTy, types, options)
  return inner.map((value) => {
    if (Array.isArray(value) && value.length >= 2 && typeof value[0] === "object" && value[0] !== null) {
      const shared = value[0] as object
      const aliased = [shared, shared, ...value.slice(2)]
      return aliased
    }
    return value
  })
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
