import * as fc from "fast-check"
import type { TsirType, TsirTypeDecl, TypeId, ValueTypeContext } from "@ts-lean/tsir"

/** Arbitrary-derivation options. `maxDepth` bounds how deeply `{ref}` types
 * are expanded (P4-03: recursive types via `fc.letrec` with a depth bound);
 * `maxLength` bounds arrays, maps, tuples and sets. */
export interface ArbitraryOptions {
  readonly maxDepth?: number
  readonly maxLength?: number
}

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

function fromType(
  ty: TsirType,
  tie: (id: string) => fc.Arbitrary<unknown>,
  ctx: ValueTypeContext,
  depth: number,
  maxLength: number,
): fc.Arbitrary<unknown> {
  switch (ty.k) {
    case "num": return numberArb()
    case "str": return stringArb()
    case "bool": return fc.boolean()
    case "undef": return fc.constant(undefined)
    case "null": return fc.constant(null)
    case "void": return fc.constant(undefined)
    case "lit": return fc.constant(ty.value)
    case "bigint":
      // tsl-value/0 carries no bigint form today; the merged encoder refuses
      // it, so generating one would only produce cases the oracle rejects.
      throw new Error("tsl-value: bigint values are outside DRT generation (EL-COMP-009)")
    case "array":
      return fc.array(fromType(ty.elem, tie, ctx, depth, maxLength), {
        minLength: 0,
        maxLength,
      })
    case "tuple":
      return fc.tuple(...ty.elems.map((elem) => fromType(elem, tie, ctx, depth, maxLength)))
    case "option": {
      const some = fromType(ty.some, tie, ctx, depth, maxLength)
      const none =
        ty.none === "undef"
          ? fc.constant(undefined)
          : ty.none === "null"
            ? fc.constant(null)
            : fc.constantFrom(undefined, null)
      return fc.oneof(none, some)
    }
    case "map": {
      const key = fromType(ty.key, tie, ctx, depth, maxLength)
      const value = fromType(ty.value, tie, ctx, depth, maxLength)
      return fc
        .array(fc.tuple(key, value), { minLength: 0, maxLength })
        .map((entries) => new Map(entries))
    }
    case "set":
      return fc
        .array(fromType(ty.elem, tie, ctx, depth, maxLength), { minLength: 0, maxLength })
        .map((values) => new Set(values))
    case "ref":
      if (depth <= 0) return fc.constant(undefined)
      return tie(ty.decl)
    case "fn":
    case "lib":
    case "opaque":
      throw new Error(`tsl-value: type kind "${ty.k}" is outside DRT generation`)
  }
}

const refKey = (id: string, level: number): string => `${id}#${level}`

function buildTypeAt(
  ty: TsirType,
  level: number,
  tie: (id: string) => fc.Arbitrary<unknown>,
  ctx: ValueTypeContext,
  maxLength: number,
): fc.Arbitrary<unknown> {
  switch (ty.k) {
    case "num": return numberArb()
    case "str": return stringArb()
    case "bool": return fc.boolean()
    case "undef": return fc.constant(undefined)
    case "null": return fc.constant(null)
    case "void": return fc.constant(undefined)
    case "lit": return fc.constant(ty.value)
    case "bigint":
      // tsl-value/0 carries no bigint form today; the merged encoder refuses
      // it, so generating one would only produce cases the oracle rejects.
      throw new Error("tsl-value: bigint values are outside DRT generation (EL-COMP-009)")
    case "array":
      return fc.array(buildTypeAt(ty.elem, level, tie, ctx, maxLength), {
        minLength: 0,
        maxLength,
      })
    case "tuple":
      return fc.tuple(...ty.elems.map((elem) => buildTypeAt(elem, level, tie, ctx, maxLength)))
    case "option": {
      const some = buildTypeAt(ty.some, level, tie, ctx, maxLength)
      const none =
        ty.none === "undef"
          ? fc.constant(undefined)
          : ty.none === "null"
            ? fc.constant(null)
            : fc.constantFrom(undefined, null)
      return fc.oneof(none, some)
    }
    case "map": {
      const key = buildTypeAt(ty.key, level, tie, ctx, maxLength)
      const value = buildTypeAt(ty.value, level, tie, ctx, maxLength)
      return fc
        .array(fc.tuple(key, value), { minLength: 0, maxLength })
        .map((entries) => new Map(entries))
    }
    case "set":
      return fc
        .array(buildTypeAt(ty.elem, level, tie, ctx, maxLength), { minLength: 0, maxLength })
        .map((values) => new Set(values))
    case "ref":
      if (level <= 0) return fc.constant(undefined)
      return tie(refKey(ty.decl, level - 1))
    case "fn":
    case "lib":
    case "opaque":
      throw new Error(`tsl-value: type kind "${ty.k}" is outside DRT generation`)
  }
}

function buildDeclAt(
  decl: TsirTypeDecl,
  level: number,
  tie: (id: string) => fc.Arbitrary<unknown>,
  ctx: ValueTypeContext,
  maxLength: number,
): fc.Arbitrary<unknown> {
  if (decl.k === "alias") {
    return buildTypeAt(decl.target, level, tie, ctx, maxLength)
  }
  if (decl.k === "enum") {
    return fc.constantFrom(...decl.members)
  }
  if (decl.k === "union") {
    const tagged = decl.variants.map((variant) =>
      tie(refKey(variant.record, level)).map(
        (inner) => ({ [decl.tagField]: variant.tag, ...(inner as Record<string, unknown>) }),
      ),
    )
    return fc.oneof(...tagged)
  }
  const model: Record<string, fc.Arbitrary<unknown>> = {}
  const required: string[] = []
  for (const field of decl.fields) {
    const fieldArb = buildTypeAt(field.type, level, tie, ctx, maxLength)
    if (field.optional) {
      // Non-required record keys may be omitted entirely (absent) and the
      // oneof may yield `undefined`, so both EL-COMP-009 §2 corners fire.
      model[field.name] = fc.oneof(fc.constant(undefined), fieldArb)
    } else {
      model[field.name] = fieldArb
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
 * `maxDepth` — each ref hop consumes one level, so generated nesting never
 * exceeds the bound. Function, library-model, opaque and bigint types are
 * refused: DRT does not generate them (bigints have no tsl-value/0 form yet).
 * For identity aliasing use `heapShapedFor`. */
export function arbitraryFor(
  ty: TsirType,
  ctx: ValueTypeContext,
  options: ArbitraryOptions = {},
): fc.Arbitrary<unknown> {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH
  const maxLength = options.maxLength ?? DEFAULT_MAX_LENGTH
  const decls = new Map<TypeId, TsirTypeDecl>()
  collectDecls(ty, ctx, decls)
  return fc
    .letrec(
      (tie) => {
        const nodes: Record<string, fc.Arbitrary<unknown>> & {
          __root: fc.Arbitrary<unknown>
        } = { __root: fc.constant(undefined) }
        // Register every referenced declaration at every level, so a ref at
        // level `n` ties the declaration built with level `n - 1`.
        for (let level = maxDepth - 1; level >= 0; level -= 1) {
          for (const [id, decl] of decls) {
            nodes[refKey(id, level)] = buildDeclAt(decl, level, tie, ctx, maxLength)
          }
        }
        nodes.__root = buildTypeAt(ty, maxDepth, tie, ctx, maxLength)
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
