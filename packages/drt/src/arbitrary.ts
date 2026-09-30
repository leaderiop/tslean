import * as fc from "fast-check"
import { decodeNumber } from "@ts-lean/tsir"
import type { TslValue, TsirType, TsirTypeDecl, TypeId, ValueTypeContext } from "@ts-lean/tsir"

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
}

/** String and number literals mixed into `str`/`num` leaves (T-P4-05). */
export interface LiteralPools {
  readonly strings?: readonly string[]
  readonly numbers?: readonly number[]
}

/** The share (per 100 draws) of a `str`/`num` leaf taken from its literal pool. */
export const LITERAL_WEIGHT = 25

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
 * far above the ≥ 10 % distribution bar, per the Cedar generator lesson. */
function numberArb(): fc.Arbitrary<number> {
  return fc.oneof(
    { weight: 30, arbitrary: fc.constantFrom(...SPECIAL_NUMBERS) },
    { weight: 70, arbitrary: fc.double() },
  )
}

const ASTRAL_CHARS: readonly string[] = ["😀", "𝒜", "𐍈", "🄰"]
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
  return fc.oneof(
    { weight: 70, arbitrary: fc.string({ maxLength: 12 }) },
    { weight: 15, arbitrary: astral },
    { weight: 15, arbitrary: lone },
  )
}

/** Walk a type and collect every referenced declaration, so `fc.letrec` can
 * tie the whole recursion graph in one knot. */
function collectDecls(
  ty: TsirType,
  ctx: ValueTypeContext,
  into: Map<TypeId, TsirTypeDecl>,
): void {
  const visit = (t: TsirType): void => {
    if (t.k === "ref") {
      if (into.has(t.decl)) return
      const decl = ctx.resolve(t.decl)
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
  const visitDecl = (decl: TsirTypeDecl): void => {
    if (decl.k === "record") {
      decl.fields.forEach((field) => visit(field.type))
    } else if (decl.k === "union") {
      decl.variants.forEach((variant) => visit({ k: "ref", decl: variant.record }))
    } else if (decl.k === "alias") {
      visit(decl.target)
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

/** A leaf arbitrary mixed with its literal pool (unchanged without one). */
function withPool<T>(random: fc.Arbitrary<T>, pool: readonly T[] | undefined): fc.Arbitrary<T> {
  if (pool === undefined || pool.length === 0) return random
  return fc.oneof(
    { weight: LITERAL_WEIGHT, arbitrary: fc.constantFrom(...pool) },
    { weight: 100 - LITERAL_WEIGHT, arbitrary: random },
  )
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

function leafArb(ty: TsirType, b: Builder): fc.Arbitrary<unknown> | undefined {
  switch (ty.k) {
    case "num": return withPool(numberArb(), b.literals.numbers)
    case "str": return withPool(stringArb(), b.literals.strings)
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
function smallestType(ty: TsirType, b: Builder): fc.Arbitrary<unknown> {
  const leaf = leafArb(ty, b)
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
        if (!field.optional) model[field.name] = smallestType(field.type, b)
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
function buildTypeAt(ty: TsirType, level: number, b: Builder): fc.Arbitrary<unknown> {
  const leaf = leafArb(ty, b)
  if (leaf !== undefined) return leaf
  switch (ty.k) {
    case "array":
      if (!finite(ty.elem, b)) return emptyArray()
      return fc.array(buildTypeAt(ty.elem, level, b), { minLength: 0, maxLength: b.maxLength })
    case "tuple":
      return fc.tuple(...ty.elems.map((elem) => buildTypeAt(elem, level, b)))
    case "option":
      if (!finite(ty.some, b)) return noneOf(ty)
      return fc.oneof(noneOf(ty), buildTypeAt(ty.some, level, b))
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
  if (decl.k === "alias") {
    return buildTypeAt(decl.target, level, b)
  }
  if (decl.k === "enum") {
    return fc.constantFrom(...decl.members)
  }
  if (decl.k === "union") {
    // A variant whose record has no finite value is never generated.
    const tagged = decl.variants
      .filter((variant) => b.ranks.has(variant.record))
      .map((variant) =>
        b.tie(refKey(variant.record, level)).map(
          (inner) => ({ [decl.tagField]: variant.tag, ...(inner as Record<string, unknown>) }),
        ))
    return fc.oneof(...tagged)
  }
  const model: Record<string, fc.Arbitrary<unknown>> = {}
  const required: string[] = []
  for (const field of decl.fields) {
    if (field.optional) {
      // An optional field with no finite value is always absent.
      if (!finite(field.type, b)) continue
      // Non-required record keys may be omitted entirely (absent) and the
      // oneof may yield `undefined`, so both EL-COMP-009 §2 corners fire.
      model[field.name] = fc.oneof(fc.constant(undefined), buildTypeAt(field.type, level, b))
    } else {
      model[field.name] = buildTypeAt(field.type, level, b)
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
  ctx: ValueTypeContext,
  options: ArbitraryOptions = {},
): fc.Arbitrary<unknown> {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH
  const maxLength = options.maxLength ?? DEFAULT_MAX_LENGTH
  const decls = new Map<TypeId, TsirTypeDecl>()
  collectDecls(ty, ctx, decls)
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
        nodes.__root = buildTypeAt(ty, maxDepth, b)
        return nodes
      },
    )
    .__root
}

/** Heap-shaped generator for array-of-records types: the second element of
 * each generated array is the same object as the first (identity aliasing),
 * which is what exercises P3's escape and identity refusals. */
export function heapShapedFor(
  elemTy: TsirType,
  ctx: ValueTypeContext,
  options: ArbitraryOptions = {},
): fc.Arbitrary<unknown> {
  const inner = arbitraryFor(elemTy, ctx, options)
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

/** Does the JS value `x` inhabit the TSIR type, in the TypeScript meaning
 * (T-P4-10; moved here from the T-P4-02 oracle test)? Records need every
 * required field present and well-typed (an optional one may be absent or
 * `undefined`), unions a declared tag and that variant's record, enums a
 * declared member. Function, library-model and opaque types are never
 * generated, so nothing inhabits them here. */
export function inhabits(x: unknown, ty: TsirType, ctx: ValueTypeContext): boolean {
  return inhabitsVia(x, ty, ctx, NO_ALIASES)
}

const NO_ALIASES: ReadonlySet<string> = new Set()

/** `aliases`: the aliases expanded since the last structural step. Meeting
 * one again means an alias-only cycle (`type A = B; type B = A`), which no
 * value inhabits (the translator and `arbitraryFor` refuse such a type). A
 * step into a component of the value (element, field, entry) resets it, so
 * recursion through a container still terminates on the value; `option`
 * consumes nothing and keeps it. */
function inhabitsVia(x: unknown, ty: TsirType, ctx: ValueTypeContext, aliases: ReadonlySet<string>): boolean {
  const inhabits = (y: unknown, t: TsirType, c: ValueTypeContext): boolean => inhabitsVia(y, t, c, NO_ALIASES)
  switch (ty.k) {
    case "num": return typeof x === "number"
    case "str": return typeof x === "string"
    case "bool": return typeof x === "boolean"
    case "undef": case "void": return x === undefined
    case "null": return x === null
    case "bigint": return typeof x === "bigint"
    case "lit": return Object.is(x, ty.value) || x === ty.value
    case "array": return Array.isArray(x) && x.every((e) => inhabits(e, ty.elem, ctx))
    case "tuple": return Array.isArray(x) && x.length === ty.elems.length && ty.elems.every((t, i) => inhabits(x[i], t, ctx))
    case "option":
      if (x === undefined) return ty.none !== "null"
      if (x === null) return ty.none !== "undef"
      // No component consumed: an alias cycle through `T | undefined` is still a cycle.
      return inhabitsVia(x, ty.some, ctx, aliases)
    case "set": return x instanceof Set && [...x].every((e) => inhabits(e, ty.elem, ctx))
    case "map": return x instanceof Map && [...x].every(([k, v]) => inhabits(k, ty.key, ctx) && inhabits(v, ty.value, ctx))
    case "ref": {
      const decl = ctx.resolve(ty.decl)
      if (decl === undefined) return false
      switch (decl.k) {
        case "enum": return typeof x === "string" && decl.members.includes(x)
        case "alias": return !aliases.has(decl.id) && inhabitsVia(x, decl.target, ctx, new Set([...aliases, decl.id]))
        case "record": {
          if (x === null || typeof x !== "object" || Array.isArray(x)) return false
          const o = x as Record<string, unknown>
          return decl.fields.every((f) =>
            (f.optional && (!(f.name in o) || o[f.name] === undefined)) || (f.name in o && inhabits(o[f.name], f.type, ctx)))
        }
        case "union": {
          if (x === null || typeof x !== "object") return false
          const variant = decl.variants.find((c) => c.tag === (x as Record<string, unknown>)[decl.tagField])
          return variant !== undefined && inhabits(x, { k: "ref", decl: variant.record }, ctx)
        }
      }
      return false
    }
    case "fn": case "lib": case "opaque": return false
  }
}

const NUMBER_KINDS: ReadonlySet<TslValue["k"]> = new Set(["int", "negZero", "frac", "nan", "posInf", "negInf"])

/** The UTF-16 code units of a string encoding (`{str}` or `{utf16}`), the
 * way `decStr` sees it (`JsString` is its unit sequence). */
function stringUnits(v: TslValue): readonly number[] | undefined {
  if (v.k === "utf16") return v.units
  if (v.k !== "str") return undefined
  const units: number[] = []
  for (let i = 0; i < v.value.length; i += 1) units.push(v.value.charCodeAt(i))
  return units
}

/** `decEnum`/`decLitStr`: a plain or `{utf16}` string whose units are one
 * of the members'. */
function stringMember(v: TslValue, members: readonly string[]): boolean {
  const units = stringUnits(v)
  if (units === undefined) return false
  const text = String.fromCharCode(...units)
  return members.includes(text)
}

/** `checkDistinct` (lean/TsLean/Oracle.lean): map/set keys arrived distinct
 * under SameValueZero (ECMA-262 §7.2.11; `-0` is `0`, NaN is NaN, a string
 * is its units); an equal pair is malformed. Two `frac` keys cannot be told
 * apart by the model: the oracle answers `outside` (not malformed), so they
 * count as distinct here. */
function distinctKeys(keys: readonly TslValue[]): boolean {
  const id = (k: TslValue): string | undefined => {
    if (k.k === "frac") return undefined
    // Integers compare exactly (the model's `JsNum.int`), not as doubles.
    if (k.k === "int") return `n:${BigInt(k.digits).toString()}`
    if (k.k === "negZero") return "n:0"
    if (NUMBER_KINDS.has(k.k)) return `n:${k.k}`
    if (k.k === "bool") return `b:${k.value}`
    const units = stringUnits(k)
    return units === undefined ? undefined : `s:${units.join(",")}`
  }
  const seen = new Set<string>()
  for (const key of keys) {
    const k = id(key)
    if (k === undefined) continue
    if (seen.has(k)) return false
    seen.add(k)
  }
  return true
}

/** Does the tsl-value/0 encoding `v` decode, strictly, as a value of `ty`
 * (T-P4-10)? It follows the Lean oracle's decoders (EL-COMP-009 §1–§5,
 * `lean/TsLean/Oracle.lean` and the per-declaration codecs of
 * `packages/translate/src/oracle.ts`): numbers are number encodings (`-0`
 * inhabits the literal `0`), strings plain or `{utf16}` (an enum member or
 * string literal in either form), a record `{rec}` carries declared fields
 * only, each once, every required one present and an optional one possibly
 * `{undef}`; a union is `{variant}` with a declared tag; map/set keys are
 * distinct under SameValueZero; `undefined` is `{undef}`; a `{shared}`
 * envelope is its resolved root (`fromJson` resolves the slots). `null`
 * has no encoding, so a type whose none is `null` accepts only its `some`
 * side (the oracle refuses such a function outright).
 *
 * A map key / set element must inhabit its declared type, as the oracle's
 * key decoders check (`KeyKind.strIn`/`numIn`/`boolIn` for enum and literal
 * key types, T-P4-11). Deliberately STRICTER than the oracle only where its
 * decoder is lossy by design: a fractional number literal needs that exact
 * fraction (the model has one `frac`, so `decLitNum` admits any). An
 * alias-only cycle is inhabited by nothing. */
export function encodingInhabits(v: TslValue, ty: TsirType, ctx: ValueTypeContext): boolean {
  return encodingInhabitsVia(v, ty, ctx, NO_ALIASES)
}

function encodingInhabitsVia(v: TslValue, ty: TsirType, ctx: ValueTypeContext, aliases: ReadonlySet<string>): boolean {
  const encodingInhabits = (w: TslValue, t: TsirType, c: ValueTypeContext): boolean => encodingInhabitsVia(w, t, c, NO_ALIASES)
  if (v.k === "shared") return encodingInhabitsVia(v.root, ty, ctx, aliases)
  switch (ty.k) {
    case "num": return NUMBER_KINDS.has(v.k)
    case "str": return v.k === "str" || v.k === "utf16"
    case "bool": return v.k === "bool"
    case "undef": case "void": return v.k === "undef"
    case "null": case "bigint": case "fn": case "lib": case "opaque": return false
    case "lit":
      if (typeof ty.value === "number") return NUMBER_KINDS.has(v.k) && decodeNumber(v) === ty.value
      if (typeof ty.value === "boolean") return v.k === "bool" && v.value === ty.value
      return stringMember(v, [ty.value])
    case "array": return v.k === "arr" && v.items.every((e) => encodingInhabits(e, ty.elem, ctx))
    case "tuple": return v.k === "arr" && v.items.length === ty.elems.length && ty.elems.every((t, i) => encodingInhabits(v.items[i]!, t, ctx))
    case "option":
      if (v.k === "undef") return ty.none !== "null"
      return encodingInhabitsVia(v, ty.some, ctx, aliases)
    case "set": return v.k === "set" && distinctKeys(v.values) && v.values.every((e) => encodingInhabits(e, ty.elem, ctx))
    case "map": return v.k === "map" && distinctKeys(v.entries.map(([k]) => k)) && v.entries.every(([k, x]) => encodingInhabits(k, ty.key, ctx) && encodingInhabits(x, ty.value, ctx))
    case "ref": {
      const decl = ctx.resolve(ty.decl)
      if (decl === undefined) return false
      switch (decl.k) {
        case "enum": return stringMember(v, decl.members)
        case "alias": return !aliases.has(decl.id) && encodingInhabitsVia(v, decl.target, ctx, new Set([...aliases, decl.id]))
        case "union": {
          if (v.k !== "variant") return false
          const variant = decl.variants.find((c) => c.tag === v.tag)
          return variant !== undefined && encodingInhabits(v.value, { k: "ref", decl: variant.record }, ctx)
        }
        case "record": {
          if (v.k !== "rec") return false
          const names = v.fields.map(([name]) => name)
          if (new Set(names).size !== names.length) return false
          if (!names.every((name) => decl.fields.some((f) => f.name === name))) return false
          return decl.fields.every((f) => {
            const hit = v.fields.find(([name]) => name === f.name)
            if (hit === undefined) return f.optional
            if (f.optional && hit[1].k === "undef") return true
            return encodingInhabits(hit[1], f.type, ctx)
          })
        }
      }
      return false
    }
  }
}
