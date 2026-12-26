import { isUnknownType, pushAll, UNKNOWN_TYPE } from "@ts-lean/tsir"
import { createHash } from "node:crypto"
import { effectConversion } from "./effect.ts"
import { declarationGroups, fieldValueType, restSplit, typeTable, unaliased } from "@ts-lean/tsir"
import type { DeclFlows, FlowRule, FlowSite, FunctionType, Resolved, TsirExpr, TsirTag, TsirType, TsirTypeDecl, MemberKind } from "@ts-lean/tsir"
import { ident, paren, raw } from "./leandoc.ts"
import { projName } from "./names.ts"
import { jsStringTerm, print } from "./print.ts"
import { TranslatorRefusal } from "./refusal.ts"
import { canonicalShape } from "./shapes.ts"
import { isNeverType, isNilType, isOptionType, leanType, readsCarrierElement, tupleOfType } from "./types.ts"
import type { DeclarationScope } from "./scope.ts"
import type { Emission } from "./expr.ts"
import { asFnName, ctorName, tagTerm, unionOf, variantOf } from "./unions.ts"
import { memberOfTag, memberTagOf, memberTags, typeofCtorName, typeofNarrowing, typeofUnionOf } from "./typeof-unions.ts"
import type { TypeofUnionDecl } from "./typeof-unions.ts"

/** The one place a conversion is emitted (D-02 Decision 6, T-FLOW-05).
 *
 * Every value of the program lands at a declared type through the flow sites `programFlows` enumerates (T-FLOW-03);
 * `emitExpr` asks `conversion(expr.type, target, site, scope)` ONCE per expression and applies the answer. Nothing
 * else in the translator converts a value, and nothing is left to Lean's own unification: a value whose type is
 * neither the target's nor convertible to it is a located refusal (`TSL-E512`), never an ill-typed term.
 *
 * The catalogue:
 *  - identity: the same canonical type, or two types with one Lean spelling (`readonly`, a literal type and its
 *    carrier, an enum and `JsString`, two declarations of one record or union, an alias and its target);
 *  - record → record of another declaration: rebuilt field by field. A slot the source lacks is `none`, and only when
 *    the target slot is optional; those slots are `absent`, the paths where a value's EXCESS own key would be read as
 *    `none` (front `missingOnWidening` reports the same first path, so exactness refuses them unless the value is exact);
 *  - record → union: the variant constructor, when the source is the variant's own record; or, for a separately
 *    declared record, the variant its discriminant names, rebuilt into the variant's record, then injected;
 *  - union → another union that holds all its variants, each of one Lean record: constructor by constructor (T-P6-164);
 *  - a member kind → a union of primitive members (`string` → `string | number`): the constructor of its `typeof` tag;
 *    one such union → another holding every kind it holds: rebuilt constructor by constructor (T-P6-08);
 *  - option → option (`Option.map`), a value → option (`some`), `undefined` / `null` → option (`none`);
 *  - `void | undefined` → `void`: the value is discarded (no caller reads a `void` value, T-FLOW-28);
 *  - array → array, element-wise (`List.map`);
 *  - tuple → tuple of the same length, member by member (T-P6-166);
 *  - map → map of the same keys, value by value, in the same order (T-P6-176);
 *  - `fn` → `fn`: parameters converted contravariantly, the result covariantly, over the parameters the VALUE
 *    declares (a 1-parameter callback at a 3-parameter calling type is never expanded to 3);
 *  - the unwrap at an `assumeCast`, `Option T` → `T`, under its ASSUMED id: the non-null assertion `x!` (`a:nonNull.N`) and
 *    the cast `x as T` (`a:cast.N`) are one construct in the model and take the same total unwrap (T-FLOW-16);
 *    a `T | null | undefined` (`TsLean.Nilable`) is unwrapped the same way, a model failure at either nil (T-P6-132);
 *  - the projection at an `assumeCast` `x as V`, a union → one of its arms (the arm record, a separately declared
 *    record of the arm's shape, the arm written inline), under its ASSUMED id: the union's `tsAs_<V>` bound through
 *    `getDM` (a model failure where the value is another variant), the same total unwrap (T-FLOW-24). Over an
 *    `Option` of a union it follows the option unwrap: two bindings, two model failures in sequence. A union of
 *    primitive members cast to one of its kinds (`x as string`) is projected the same way (`Sum_X.tsAs_<tag>`, T-P6-08).
 *
 * The same module owns the optional-slot wrap (an optional slot's flow site has the target `Option T`, so a value
 * lands in it by the `some` rule above) and the one named case that is NOT a conversion: a `let` initialised from an
 * index read keeps the `Option` the read returns ({@link declaredIndexKeepsOption}). */

/** A narrowing that the front-end proved (`x !== undefined`) but Lean's `Option` does not know: unreachable at
 * runtime, a model failure if wrong. */
export const NARROW_FAIL = "TsLean.failModel TsLean.ModelError.unsupported"

export type Conversion =
  | { readonly k: "identity" }
  /** `apply` takes an argument-position term. `absent`: the field paths filled with `none`. */
  | { readonly k: "term"; readonly apply: (term: string) => string; readonly absent: readonly string[] }
  /** The unwrap of an `assumeCast` (`x!`, `x as T`): the value is `Option T`; it is bound through `getDM` (a model failure on `none`), then `then` converts the payload.
   * `both`: the value is `TsLean.Nilable T`, read as an option of its payload first (`val?`, `none` at either nil, T-P6-132). */
  | { readonly k: "unwrap"; readonly both: boolean; readonly then: Conversion; readonly absent: readonly string[] }
  /** The union-arm projection of an `assumeCast` (`s as Circle`, T-FLOW-24): the value is a union; it is bound through
   * `(<asFn> value).getDM` (a model failure where it is another variant), then `then` converts the arm record. */
  | { readonly k: "project"; readonly asFn: string; readonly then: Conversion; readonly absent: readonly string[] }

/** What a flow site is, for the conversion and its refusal. */
export interface ConversionSite {
  readonly rule: FlowRule
  readonly path: string
  /** The assumption id of the `assumeCast` whose operand this is: `a:nonNull.N` for `x!`, `a:cast.N` for `x as T`
   * (T-FLOW-16). The only place an `Option T` becomes a `T`. */
  readonly assumed?: string
  /** The target is the Lean type of the place the value lands in, so a function value is adapted to its arity
   * (`etaFunction`). Default: the value's own arity. */
  readonly calling?: boolean
}

/** A `let` whose initialiser is an index read of a non-optional element keeps the `Option` the read returns
 * (`const x = a[i]; if (x === undefined) …` compares the option itself): the local is `Option T`, and later uses
 * narrow it. This is not a conversion of the element to its declared type but the one place the declared type is
 * deliberately NOT applied, so it is named here and the `let` asks for it ({@link keptIndexConversion}). */
export function declaredIndexKeepsOption(init: TsirExpr, decls: ReadonlyMap<string, TsirTypeDecl> = new Map()): boolean {
  // A tuple member read (through aliases) is the product's projection: it always exists, so there is no `Option` to keep.
  if (init.k === "index" && tupleOfType(init.arr.type, decls) !== undefined) return false
  // An `unknown` element: the carrier holds `undefined` itself, so the local is the carrier (T-P6-100).
  if (init.k === "index" && readsCarrierElement(init, decls)) return false
  return init.k === "index" && !isOptionType(init.type) && !isNilType(init.type)
}

// ---------------------------------------------------------------------------
// Sites
// ---------------------------------------------------------------------------

const siteIndex = new WeakMap<DeclFlows, ReadonlyMap<TsirExpr, FlowSite>>()

/** The flow site that converts `expr` (its non-`checkOnly` site), or undefined when it is at no site. */
export function siteOf(flows: DeclFlows, expr: TsirExpr): FlowSite | undefined {
  let index = siteIndex.get(flows)
  if (index === undefined) {
    const built = new Map<TsirExpr, FlowSite>()
    for (const site of flows.sites) if (!site.checkOnly && !built.has(site.value)) built.set(site.value, site)
    index = built
    siteIndex.set(flows, built)
  }
  return index.get(expr)
}

// ---------------------------------------------------------------------------
// The catalogue
// ---------------------------------------------------------------------------

type RecordDecl = Extract<TsirTypeDecl, { readonly k: "record" }>
type UnionDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

interface Rebuild {
  readonly apply: (term: string) => string
  readonly absent: readonly string[]
}

/** `undefined`: there is no conversion. `"identity"`: the value is already a value of the target. */
type Planned = "identity" | Rebuild | undefined

const MAX_DEPTH = 16

const typeKey = (t: TsirType): string => JSON.stringify(t, (name, field) => (name === "readonly" ? undefined : field))

const tyOf = (type: TsirType, scope: DeclarationScope): string => leanType(type, { decls: scope.program.facts.types, names: scope.lean, err: scope.errName })

/** `ref id` read through the declaration lens, with the ids the lens looked up on the way, in order: the alias chain
 * it followed and the declaration it stopped on (or the missing id). The lens follows the chain; the caller only
 * observes it, through the `{ resolve }` form of a `DeclTable` (T-VAL-08). `leanKey` and `restMarks` need the
 * intermediate aliases of a chain: their re-entry guard holds every alias being expanded, exactly as the walks they
 * replace did, so a type recursive through an alias and a container stops at the same alias. */
function resolveTraced(decls: ReadonlyMap<string, TsirTypeDecl>, id: string): { readonly resolved: Resolved; readonly chain: readonly string[] } {
  const chain: string[] = []
  const resolved = typeTable({ resolve: (next) => (chain.push(next), decls.get(next)) }).resolve({ k: "ref", decl: id } as TsirType)
  return { resolved, chain }
}

/** The Lean type a TSIR type is, up to everything Lean treats as one type: an enum is `JsString`, an alias is its
 * target, a record or a union is its canonical shape, a literal type is its carrier. `undefined` when the type mapper throws
 * (since T-P6-56 gave the option that holds both `null` and `undefined` its carrier `TsLean.Nilable`, only an internal
 * error of the record shapes does). An alias is read through the declaration lens (T-VAL-08); `stack` holds every alias being expanded (each alias of each chain on the way), and the first alias of a
 * chain that is already on it stays its name: a type recursive through an alias and a container. */
export function leanKey(type: TsirType, scope: DeclarationScope, stack: readonly string[] = []): string | undefined {
  const decls = scope.program.facts.types
  try {
    return leanType(type, {
      decls,
      names: scope.lean,
      err: scope.errName,
      refLean: (id) => {
        const { resolved, chain } = resolveTraced(decls, id)
        // Only aliases are ever on the stack, so the declaration a chain stops on (or a missing id) never matches.
        const entered = chain.find((step) => stack.includes(step))
        if (entered !== undefined) return scope.lean.ref(entered, "alias")
        // An unknown id names itself (`detail`); an alias-only cycle is the alias that closes it, the last id of the
        // lens's chain (`A -> B -> A`): the opaque type the cycle is emitted as, which an alias leading into it unfolds to.
        if (resolved.k === "unresolved") return resolved.reason === "unknown-id" ? scope.lean.ref(resolved.detail, undefined) : scope.lean.ref(resolved.detail.split(" -> ").at(-1)!, "alias")
        // A structural target: every id of the chain is an alias; without a Lean carrier the type is the chain's last alias.
        if (resolved.k === "type") return leanKey(resolved.ty, scope, [...stack, ...chain]) ?? scope.lean.ref(chain.at(-1)!, "alias")
        const decl = resolved.decl
        if (decl.k === "enum") return "TsLean.JsString"
        // A declaration with no Lean carrier (`canonicalShape` throws: an internal error since T-P6-56, which gave the field
        // option of null and undefined its carrier): reached
        // through an alias, the type is the chain's last alias (`chain` ends with the declaration), as each alias of the old
        // walk caught the throw in its own `leanKey`; a direct reference keeps the throw (the whole key is `undefined`).
        try {
          return canonicalShape(decl, decls, scope.lean)?.qualified ?? scope.lean.ref(decl.id, decl.k)
        } catch (error) {
          if (chain.length > 1) return scope.lean.ref(chain.at(-2)!, "alias")
          throw error
        }
      },
    })
  } catch {
    return undefined
  }
}

/** The tag every value of a record has in the field `tagField` (T-P6-337): its own field when it is not optional and is a string or boolean
 * literal; or, when the record has no such field, the tag of the variant it is of a union told apart by that field (a variant record
 * does not hold its tag). The same rule as front `missingOnWidening`. */
function tagOfRecord(record: RecordDecl, tagField: string, decls: ReadonlyMap<string, TsirTypeDecl>): TsirTag | undefined {
  const own = record.fields.find((f) => f.name === tagField)
  if (own !== undefined) return own.optional ? undefined : literalTag(own.type)
  const variant = variantOf({ k: "ref", decl: record.id } as TsirType, decls)
  return variant?.union.tagField === tagField ? variant.tag : undefined
}

const literalTag = (type: TsirType): TsirTag | undefined => (type.k === "lit" && typeof type.value !== "number" ? type.value : undefined)

/** Can a slot of `type` hold the tag, by its value? A literal and a string enum have the Lean type of every text, so {@link plan}
 * does not ask. */
function admitsTag(type: TsirType, tag: TsirTag, decls: ReadonlyMap<string, TsirTypeDecl>): boolean {
  const slot = unaliased(type, decls)
  if (slot.k === "option") return admitsTag(slot.some, tag, decls)
  if (slot.k === "lit") return slot.value === tag
  const named = slot.k === "ref" ? decls.get(slot.decl) : undefined
  return named?.k !== "enum" || named.members.includes(String(tag))
}

/** Rebuild `source` as `target` field by field; the rebuilt value is the same value at the target type (TypeScript
 * records are structural and immutable). Fields the target lacks are dropped (the v0 static record type carries no
 * extra keys). `into` is the type text of the target. */
function rebuildRecord(source: RecordDecl, target: RecordDecl, into: string, scope: DeclarationScope, depth: number, calling: boolean): Planned {
  const parts: string[] = []
  const absent: string[] = []
  for (const slot of target.fields) {
    const own = source.fields.find((f) => f.name === slot.name)
    const wanted = fieldValueType(slot)
    if (own === undefined) {
      // A variant record holds no tag field (its union's constructor carries it), but its value has it: a slot of that name
      // takes the variant's own tag, known statically, as a slot takes any literal (a text, an enum, an option of them, a
      // union of kinds, `unknown`). It is never `none` (T-P6-337); a slot that cannot hold the tag has no conversion.
      const variant = variantOf({ k: "ref", decl: source.id } as TsirType, scope.program.facts.types)
      if (variant !== undefined && variant.union.tagField === slot.name) {
        const held = admitsTag(wanted, variant.tag, scope.program.facts.types) ? plan({ k: "lit", value: variant.tag }, wanted, scope, depth + 1, calling) : undefined
        if (held === undefined) return undefined
        const tag = tagTerm(variant.tag)
        parts.push(`${projName(slot.name)} := ${held === "identity" ? tag : held.apply(tag)}`)
        continue
      }
      // A required slot the source lacks cannot be filled; an optional one is `none`.
      if (wanted.k !== "option") return undefined
      parts.push(`${projName(slot.name)} := none`)
      absent.push(slot.name)
      continue
    }
    const read = `x.${projName(slot.name)}`
    const inner = plan(fieldValueType(own), wanted, scope, depth + 1, calling)
    if (inner === undefined) return undefined
    if (inner === "identity") {
      parts.push(`${projName(slot.name)} := ${read}`)
      continue
    }
    parts.push(`${projName(slot.name)} := ${inner.apply(read)}`)
    pushAll(absent, inner.absent.map((p) => `${slot.name}.${p}`))
  }
  return { apply: (term) => `(let x := ${term}; ({ ${parts.join(", ")} } : ${into}))`, absent }
}

/** The conversion of a value of `from` to `to`, without the non-null unwrap. */
/** The conversion of a value of `src` into the carrier of `unknown` (T-P0-45). */
function intoUnknown(src: TsirType, scope: DeclarationScope, depth: number, calling: boolean): Planned {
  const ctor = (name: string): Planned => ({ apply: (term) => `(TsLean.Unknown.${name} ${term})`, absent: [] })
  switch (src.k) {
    case "undef":
    case "void":
      return { apply: () => "TsLean.Unknown.undef", absent: [] }
    case "null":
      return { apply: () => "TsLean.Unknown.null", absent: [] }
    case "str":
      return ctor("str")
    case "num":
      return ctor("num")
    case "bool":
      return ctor("bool")
    case "lit":
      return ctor(typeof src.value === "string" ? "str" : typeof src.value === "number" ? "num" : "bool")
    case "array": {
      const inner = plan(src.elem, UNKNOWN_TYPE, scope, depth + 1, calling)
      if (inner === undefined) return undefined
      return inner === "identity"
        ? ctor("arr")
        : { apply: (term) => `(TsLean.Unknown.arr (_root_.List.map (fun x => ${inner.apply("x")}) ${term}))`, absent: inner.absent }
    }
    case "option": {
      const inner = plan(src.some, UNKNOWN_TYPE, scope, depth + 1, calling)
      if (inner === undefined) return undefined
      // `T | null | undefined` (T-P6-56): each nil is the carrier's own, the payload converted.
      if (src.none === "both") {
        const some = inner === "identity" ? "_root_.id" : `(fun x => ${inner.apply("x")})`
        return { apply: (term) => `(TsLean.Nilable.elim ${term} TsLean.Unknown.undef TsLean.Unknown.null ${some})`, absent: inner === "identity" ? [] : inner.absent }
      }
      const none = src.none === "null" ? "TsLean.Unknown.null" : "TsLean.Unknown.undef"
      const some = inner === "identity" ? "_root_.id" : `(fun x => ${inner.apply("x")})`
      return { apply: (term) => `(_root_.Option.elim ${term} ${none} ${some})`, absent: inner === "identity" ? [] : inner.absent }
    }
    case "map": {
      // A string-keyed plain object (`Record<string, V>`, the `map` marked `plain`, T-P2-158) is the carrier's `obj` of its
      // own entries (T-P6-74): `JsMap.ownEntries` reads them in [[OwnPropertyKeys]] order, the order the carrier's `obj`
      // keeps (`lean/TsLean/Value.lean`), each value converted in turn. An ES `Map` (no `plain` mark) is no plain object:
      // no conversion.
      if (src.plain !== true || unaliased(src.key, scope.program.facts.types).k !== "str") return undefined
      const inner = plan(src.value, UNKNOWN_TYPE, scope, depth + 1, calling)
      if (inner === undefined) return undefined
      return inner === "identity"
        ? { apply: (term) => `(TsLean.Unknown.obj (TsLean.JsMap.ownEntries ${term}))`, absent: [] }
        : {
            apply: (term) => {
              const p = scope.names.fresh("p")
              return `(TsLean.Unknown.obj (_root_.List.map (fun ${p} => (${p}.1, ${inner.apply(`${p}.2`)})) (TsLean.JsMap.ownEntries ${term})))`
            },
            absent: inner.absent,
          }
    }
    default:
      return undefined
  }
}

function plan(from: TsirType, to: TsirType, scope: DeclarationScope, depth: number, calling: boolean): Planned {
  if (depth > MAX_DEPTH) return undefined
  if (typeKey(from) === typeKey(to)) return "identity"
  const decls = scope.program.facts.types
  const src = unaliased(from, decls)
  const dst = unaliased(to, decls)
  if (typeKey(src) === typeKey(dst)) return "identity"
  const sameLean = leanKey(src, scope)
  // Two types with one Lean type are one value, unless a function inside them differs in being a REST function: it is called
  // with a packed list at each call site, while the other takes its arguments one for one (`tsir/0.6`, T-CHK-25). A
  // rest function and a one-list-parameter function have the same Lean type and are different calling conventions.
  if (sameLean !== undefined && sameLean === leanKey(dst, scope) && restMarks(src, scope) === restMarks(dst, scope)) return "identity"

  // A `never` value (the success of `yield* Effect.fail(e)`, T-P5-03b) lands anywhere: control never reaches the landing.
  if (isNeverType(src)) return { apply: (term) => `(_root_.Empty.elim ${term})`, absent: [] }
  // An Effect into another Effect type (EL-COMP-011 §4, T-P5-03b): the channels embed (`effect.ts`), the success value
  // converts under `mapM`.
  const effect = effectConversion(src, dst, scope, (a, b) => {
    const inner = plan(a, b, scope, depth + 1, calling) ?? unionIntoRecord(a, b, scope, depth + 1, calling)
    return inner === undefined || inner === "identity" ? inner : inner.absent.length > 0 ? undefined : inner.apply
  })
  if (effect !== undefined) return effect === "identity" ? "identity" : { apply: effect, absent: [] }

  // `void | undefined` → `void` (T-FLOW-28): the value of an optional void call (`cb?.()`) returned where the target is
  // `void` (a declared result, a callback's result). No caller reads a `void` value, so it is discarded; the effect of
  // the call is in the bindings, which stay. A `void` target only: into anything else the option is refused below.
  if (dst.k === "void" && src.k === "option" && src.none === "undef" && unaliased(src.some, decls).k === "void") {
    return { apply: (term) => `(_root_.Function.const _ () ${term})`, absent: [] }
  }

  // Into an `unknown` (T-P0-45): a value of a kind the carrier `TsLean.Unknown` holds is that kind's constructor (an
  // array element by element, an option its payload or its own absent value); anything else has no conversion.
  if (isUnknownType(dst)) return intoUnknown(src, scope, depth, calling)

  // Into `T | null | undefined` (T-P6-56, the carrier `TsLean.Nilable`): each nil is its own constructor, an option
  // keeps its one nil (`undefined` or `null`), a present value is `val`. Out of it there is no conversion: a read of it at
  // a narrower type is a narrowing (`expr.ts#narrow`), and an assertion an unwrap ({@link conversion}); each may fail as a model
  // failure, never a converted value.
  if (dst.k === "option" && dst.none === "both") {
    if (isNilType(src)) return { apply: () => (src.k === "null" ? "TsLean.Nilable.null" : "TsLean.Nilable.undef"), absent: [] }
    if (src.k === "option") {
      const inner = plan(src.some, dst.some, scope, depth + 1, calling)
      if (inner === undefined) return undefined
      if (src.none === "both") return inner === "identity" ? "identity" : { apply: (term) => `(TsLean.Nilable.map (fun x => ${inner.apply("x")}) ${term})`, absent: inner.absent }
      const lift = src.none === "null" ? "TsLean.Nilable.ofNullOption" : "TsLean.Nilable.ofUndefOption"
      return inner === "identity"
        ? { apply: (term) => `(${lift} ${term})`, absent: [] }
        : { apply: (term) => `(${lift} (_root_.Option.map (fun x => ${inner.apply("x")}) ${term}))`, absent: inner.absent }
    }
    const inner = plan(src, dst.some, scope, depth + 1, calling)
    if (inner === undefined) return undefined
    return inner === "identity" ? { apply: (term) => `(TsLean.Nilable.val ${term})`, absent: [] } : { apply: (term) => `(TsLean.Nilable.val ${inner.apply(term)})`, absent: inner.absent }
  }
  // Out of `T | null | undefined` into any other type: no conversion (see above).
  if (src.k === "option" && src.none === "both") return undefined

  if (dst.k === "option") {
    if (isNilType(src)) return { apply: () => "none", absent: [] }
    if (src.k === "option") {
      const inner = plan(src.some, dst.some, scope, depth + 1, calling)
      if (inner === undefined || inner === "identity") return inner
      return { apply: (term) => `(_root_.Option.map (fun x => ${inner.apply("x")}) ${term})`, absent: inner.absent }
    }
    const inner = plan(src, dst.some, scope, depth + 1, calling)
    if (inner === undefined) return undefined
    return inner === "identity" ? { apply: (term) => `(some ${term})`, absent: [] } : { apply: (term) => `(some ${inner.apply(term)})`, absent: inner.absent }
  }

  // Into a union of primitive members (T-P6-08): a value of one member's kind is that member's constructor; a value of
  // another such union is rebuilt constructor by constructor, each of its members landing in the target's member of the
  // same `typeof` tag. A kind the target does not hold has no conversion.
  const into = typeofUnionOf(dst, decls)
  if (into !== undefined) return intoTypeofUnion(src, into, scope, depth, calling)

  if (dst.k === "ref" && src.k === "ref") {
    const target = decls.get(dst.decl)
    const source = decls.get(src.decl)
    if (target === undefined || source === undefined) return undefined
    if (target.k === "record") {
      return source.k === "record" ? rebuildRecord(source, target, tyOf(to, scope), scope, depth, calling) : undefined
    }
    if (target.k === "union") {
      // The variant record of THIS union: only the constructor.
      const own = variantOf(src, decls)
      if (own !== undefined && own.union.id === target.id) {
        return { apply: (term) => `(${ctorName(scope.lean, target, own.tag)} ${term})`, absent: [] }
      }
      if (source.k === "union") return unionIntoUnion(source, target, scope, depth, calling)
      if (source.k !== "record") return undefined
      // A record of ANOTHER declaration: the variant its discriminant names, rebuilt into the variant's record.
      const tag = tagOfRecord(source, target.tagField, decls)
      const variant = tag === undefined ? undefined : target.variants.find((v) => v.tag === tag)
      const into = variant === undefined ? undefined : decls.get(variant.record)
      if (variant === undefined || into === undefined || into.k !== "record") return undefined
      const rebuilt = rebuildRecord(source, into, tyOf({ k: "ref", decl: variant.record } as TsirType, scope), scope, depth, calling)
      if (rebuilt === undefined) return undefined
      const ctor = ctorName(scope.lean, target, variant.tag)
      return rebuilt === "identity"
        ? { apply: (term) => `(${ctor} ${term})`, absent: [] }
        : { apply: (term) => `(${ctor} ${rebuilt.apply(term)})`, absent: rebuilt.absent }
    }
    return undefined
  }

  if (dst.k === "array" && src.k === "array") {
    const inner = plan(src.elem, dst.elem, scope, depth + 1, calling)
    if (inner === undefined || inner === "identity") return inner
    return { apply: (term) => `(_root_.List.map (fun x => ${inner.apply("x")}) ${term})`, absent: inner.absent.map((p) => `[].${p}`) }
  }

  // A tuple into a tuple of the same length, member by member (T-P6-166; into the carrier of `unknown` since T-P6-74). A
  // tuple into an array has no conversion: it is a product, not a list.
  if (dst.k === "tuple" && src.k === "tuple" && dst.elems.length === src.elems.length) return tupleIntoTuple(src, dst, scope, depth, calling)

  if (dst.k === "map" && src.k === "map") return mapIntoMap(src, dst, scope, depth, calling)

  if (dst.k === "fn" && src.k === "fn") return etaFunction(src, dst, scope, depth, calling)

  return undefined
}

type MapType = Extract<TsirType, { readonly k: "map" }>
type TupleType = Extract<TsirType, { readonly k: "tuple" }>

/** Whether every Lean term of `type` names its whole type. A bare `none` leaves the payload of an option open, and a lambda
 * its error type; so may a library type (an `Effect`'s channels). A record or a union is named by its constructor.
 * (The front end refuses an alias that is recursive through these types alone, so the walk ends.) */
function namesItsType(type: TsirType, scope: DeclarationScope): boolean {
  const t = unaliased(type, scope.program.facts.types)
  switch (t.k) {
    case "array":
      return namesItsType(t.elem, scope)
    case "map":
      return namesItsType(t.value, scope)
    case "tuple":
      return t.elems.every((elem) => namesItsType(elem, scope))
    case "option":
    case "fn":
    case "lib":
      return false
    default:
      return true
  }
}

/** Types a term as `type` where the term may not say it ({@link namesItsType}). */
const typedAs = (type: TsirType, scope: DeclarationScope): ((term: string) => string) => (namesItsType(type, scope) ? (term) => term : (term) => `(${term} : ${tyOf(type, scope)})`)

/** A map into a map of the same keys, of the same kind (an ES `Map`, or a string-keyed plain object): each value lands in the
 * target's value type, the entries kept in their order (T-P6-176). The result is another Lean value, never a second name of one
 * JavaScript map that is written later: the front end refuses that write (`TSL-E313`). A value that would gain a field as
 * `none` has no conversion: front `missingOnWidening` does not look into a map, so nothing would check it for an excess key. */
function mapIntoMap(src: MapType, dst: MapType, scope: DeclarationScope, depth: number, calling: boolean): Planned {
  if (src.plain !== dst.plain || plan(src.key, dst.key, scope, depth + 1, calling) !== "identity") return undefined
  const value = plan(src.value, dst.value, scope, depth + 1, calling)
  if (value === undefined || value === "identity") return value
  if (value.absent.length > 0) return undefined
  const [from, into] = [typedAs(src, scope), typedAs(dst, scope)]
  return {
    apply: (term) => {
      const p = scope.names.fresh("p")
      return into(`(TsLean.JsMap.mk (_root_.List.map (fun ${p} => (${p}.1, ${value.apply(`${p}.2`)})) (TsLean.JsMap.entriesOf ${from(term)})))`)
    },
    absent: [],
  }
}

/** A tuple into a tuple of the same length: each member lands in the target's member at its place, under one `match` on the
 * Lean product (`a × b × c` is `a × (b × c)`, which the anonymous constructor pattern spells flat), so the tuple is
 * evaluated once. `undefined` when a member has no conversion. The one member of a `[T]` is the Lean value itself. */
function tupleIntoTuple(src: TupleType, dst: TupleType, scope: DeclarationScope, depth: number, calling: boolean): Planned {
  const members: Exclude<Planned, undefined>[] = []
  const absent: string[] = []
  for (const [i, elem] of src.elems.entries()) {
    const planned = plan(elem, dst.elems[i]!, scope, depth + 1, calling)
    if (planned === undefined) return undefined
    members.push(planned)
    if (planned !== "identity") pushAll(absent, planned.absent.map((p) => `[].${p}`))
  }
  if (members.every((m) => m === "identity")) return "identity"
  const landed = (i: number, term: string): string => {
    const member = members[i]!
    return member === "identity" ? term : member.apply(term)
  }
  // Each side is typed where a term may not say it: a pattern needs the whole type of what it matches, and a member that lands
  // as a bare `none` names no payload to a `let` that holds the tuple.
  const [from, into] = [typedAs(src, scope), typedAs(dst, scope)]
  if (members.length === 1) return { apply: (term) => into(landed(0, term)), absent }
  return {
    apply: (term) => {
      const names = members.map(() => scope.names.fresh("e"))
      const values = names.map((name, i) => landed(i, name))
      // A member that is only a nil is not read (`undefined` → `none`): `_`, for Lean's unused-variable linter.
      const binders = names.map((name, i) => (values[i]!.includes(name) ? name : "_"))
      return `(match ${from(term)} with | (${binders.join(", ")}) => ${into(`(${values.join(", ")})`)})`
    },
    absent,
  }
}

/** A value of the tagged union `from` into another tagged union that holds all its variants (`NotB` into `Shape`, T-P6-164),
 * under a `match` on `from`'s constructors: each variant takes the constructor of its tag. `undefined` when `into` lacks a
 * variant, or holds it at a record that is another Lean type (a wider field, a variant that holds its own union). */
function unionIntoUnion(from: UnionDecl, into: UnionDecl, scope: DeclarationScope, depth: number, calling: boolean): Planned {
  const refTo = (record: string): TsirType => ({ k: "ref", decl: record }) as TsirType
  for (const variant of from.variants) {
    const target = into.variants.find((v) => v.tag === variant.tag)
    if (target === undefined || plan(refTo(variant.record), refTo(target.record), scope, depth + 1, calling) !== "identity") return undefined
  }
  return {
    apply: (term) => {
      const v = scope.names.fresh("v")
      return `(match ${term} with ${from.variants.map(({ tag }) => `| ${ctorName(scope.lean, from, tag)} ${v} => ${ctorName(scope.lean, into, tag)} ${v}`).join(" ")})`
    },
    absent: [],
  }
}

/** The success value of an `Effect.gen` block whose returns TypeScript inferred as a union of object literals
 * (`{ _tag: "Stored", … } | { _tag: "Charged", … }`), landing in a declared record (`PaymentOutcome`, T-P5-03b): each
 * variant record is rebuilt as the record (its tag from the variant), under a `match` on the union's constructors.
 * `undefined` when `from` is no union, `to` no record, or a variant has no total rebuild. Only the success channel of an
 * Effect conversion asks for it (`effectConversion`): a plain value of the union keeps the rules above. */
function unionIntoRecord(from: TsirType, to: TsirType, scope: DeclarationScope, depth: number, calling: boolean): Planned {
  const decls = scope.program.facts.types
  const union = unionOf(unaliased(from, decls), decls)
  const dst = unaliased(to, decls)
  if (union === undefined || dst.k !== "ref" || decls.get(dst.decl)?.k !== "record") return undefined
  const arms: string[] = []
  for (const variant of union.variants) {
    const rebuilt = plan({ k: "ref", decl: variant.record } as TsirType, to, scope, depth + 1, calling)
    if (rebuilt === undefined || (rebuilt !== "identity" && rebuilt.absent.length > 0)) return undefined
    arms.push(`| ${ctorName(scope.lean, union, variant.tag)} v => ${rebuilt === "identity" ? "v" : rebuilt.apply("v")}`)
  }
  return { apply: (term) => `(match ${term} with ${arms.join(" ")})`, absent: [] }
}

/** A value of `src` into the `typeofUnion` `into` (see `plan`): a member kind takes its constructor, over the member's own
 * conversion (a literal or an enum into a `string` member is one Lean value); another `typeofUnion` is matched, each arm
 * into the target member of its tag. A record of another declaration into the record member (T-P6-108) is rebuilt field by
 * field, as into that record: its fields filled with `none` are the plan's `absent`. */
function intoTypeofUnion(src: TsirType, into: TypeofUnionDecl, scope: DeclarationScope, depth: number, calling: boolean): Planned {
  const decls = scope.program.facts.types
  const wrap = (tag: MemberKind, member: TsirType, from: TsirType): { readonly arm: (term: string) => string; readonly absent: readonly string[] } | undefined => {
    const inner = plan(from, member, scope, depth + 1, calling)
    if (inner === undefined) return undefined
    const ctor = typeofCtorName(scope.lean, into, tag)
    return inner === "identity" ? { arm: (term) => `(${ctor} ${term})`, absent: [] } : { arm: (term) => `(${ctor} ${inner.apply(term)})`, absent: inner.absent }
  }
  const from = typeofUnionOf(src, decls)
  if (from !== undefined) {
    const arms: { readonly tag: MemberKind; readonly arm: (term: string) => string }[] = []
    const fromTags = memberTags(from, decls)
    const absent: string[] = []
    for (const [i, member] of from.members.entries()) {
      const tag = fromTags[i]!
      const target = memberOfTag(into, tag, decls)
      const wrapped = target === undefined ? undefined : wrap(tag, target, member)
      if (wrapped === undefined) return undefined
      pushAll(absent, wrapped.absent)
      arms.push({ tag, arm: wrapped.arm })
    }
    return {
      apply: (term) => {
        const v = scope.names.fresh("v")
        return `(match ${term} with ${arms.map(({ tag, arm }) => `| ${typeofCtorName(scope.lean, from, tag)} ${v} => ${arm(v)}`).join(" ")})`
      },
      absent,
    }
  }
  const tag = memberTagOf(src, decls)
  const target = tag === undefined ? undefined : memberOfTag(into, tag, decls)
  if (tag === undefined || target === undefined) return undefined
  const wrapped = wrap(tag, target, src)
  return wrapped === undefined ? undefined : { apply: wrapped.arm, absent: wrapped.absent }
}

/** `fn` → `fn`: `fun p₁ … pₙ => f (conv p₁) … >>= fun r => pure (conv r)` over the `n` parameters the VALUE
 * declares. A parameter is converted from the target's parameter type (what the caller passes) to the value's
 * (contravariant); the result from the value's to the target's (covariant). A value that declares more parameters
 * than the calling type has none to convert.
 *
 * With `calling` the target is the Lean type of the place the function lands in (a same-program callee's
 * parameter, a declared local, a result): the function is adapted to the target's arity too, the parameters beyond
 * the value's own being passed and dropped (JavaScript ignores the extra arguments of a call). Without it the arity
 * is the value's (a library row picks the callback shape by the callback's own arity, T-FLOW-06). */
function etaFunction(src: Extract<TsirType, { readonly k: "fn" }>, dst: Extract<TsirType, { readonly k: "fn" }>, scope: DeclarationScope, depth: number, calling: boolean): Planned {
  if (src.rest === true || dst.rest === true) return etaRestFunction(src, dst, scope, depth, calling)
  const n = src.params.length
  if (n > dst.params.length) return undefined
  const arity = calling ? dst.params.length : n
  const params: Planned[] = []
  const absent: string[] = []
  for (let i = 0; i < n; i++) {
    const p = plan(dst.params[i] as TsirType, src.params[i] as TsirType, scope, depth + 1, calling)
    if (p === undefined) return undefined
    params.push(p)
    if (p !== "identity") pushAll(absent, p.absent.map((path) => `(param ${i + 1}).${path}`))
  }
  const result = plan(src.result, dst.result, scope, depth + 1, calling)
  if (result === undefined) return undefined
  if (result !== "identity") pushAll(absent, result.absent.map((path) => `(result).${path}`))
  if (result === "identity" && arity === n && params.every((p) => p === "identity")) return "identity"
  return {
    apply: (term) => {
      // Fresh names are drawn when the term is built, once, so a plan that is discarded takes none.
      const names = Array.from({ length: arity }, () => scope.names.fresh("p"))
      const passed = names.slice(0, n).map((name, i) => (params[i] === "identity" ? name : (params[i] as Rebuild).apply(name)))
      const args = n === 0 ? "()" : passed.join(" ")
      const binder = arity === 0 ? "()" : names.join(" ")
      const call = `${term} ${args}`
      if (result === "identity") return `(fun ${binder} => ${call})`
      const r = scope.names.fresh("r")
      // `>>=`, not a one-line `do let r ← …; pure …`: a lambda value is a multi-line term whose continuation lines sit
      // left of the `let`'s column, which ends a `do` item (Lean's layout rule). Parenthesised, a term has no layout.
      return `(fun ${binder} => ${call} >>= fun ${r} => pure ${result.apply(r)})`
    },
    absent,
  }
}

type FnType = FunctionType

/** `fn` → `fn` where one side has a REST parameter (T-CHK-25): a rest function takes ONE list, a caller of the other type
 * passes its arguments separately (or packs its own list), so the value is adapted at the site, in both directions that
 * are sound.
 *   - a rest value into a fixed-arity slot of `m` parameters (`apply2(sum)`): `fun d₁ … dₘ => f (conv d₁) … [conv dₖ₊₁, …, conv dₘ]`, the
 *     arguments past the value's own fixed parameters packed into the list. A slot with fewer parameters than the value's
 *     fixed ones would leave a parameter unsupplied (`undefined` in JavaScript): no conversion.
 *   - a rest value into a rest slot: the fixed parameters one for one, the slot's fixed parameters past the value's own
 *     joined to the front of the list (`[d₍ₖ₊₁₎, …] ++ rest`), the list converted element by element. A value with MORE fixed
 *     parameters than the slot has none to feed them from the list: no conversion.
 *   - a fixed-arity value into a rest slot: the slot's callers pass any number of arguments, and the value reads exactly
 *     its own parameters (a call with fewer reads `undefined`, a call with more drops them): no conversion, refused with the
 *     site's rule rather than guessed. */
function etaRestFunction(src: FnType, dst: FnType, scope: DeclarationScope, depth: number, calling: boolean): Planned {
  void calling
  const s = restSplit(src)
  const d = restSplit(dst)
  if (s.elem === undefined) return undefined
  const absent: string[] = []
  const result = plan(src.result, dst.result, scope, depth + 1, true)
  if (result === undefined) return undefined
  if (result !== "identity") pushAll(absent, result.absent.map((path) => `(result).${path}`))
  const convert = (from: TsirType, to: TsirType, index: number): Planned => {
    const planned = plan(from, to, scope, depth + 1, true)
    if (planned !== undefined && planned !== "identity") pushAll(absent, planned.absent.map((path) => `(param ${index + 1}).${path}`))
    return planned
  }
  const wrap = (binder: string, call: string): string => {
    if (result === "identity") return `(fun ${binder} => ${call})`
    const r = scope.names.fresh("r")
    return `(fun ${binder} => ${call} >>= fun ${r} => pure ${result.apply(r)})`
  }
  const termOf = (planned: Planned, name: string): string => (planned === "identity" ? name : (planned as Rebuild).apply(name))
  if (d.elem === undefined) {
    const k = s.fixed.length
    const m = dst.params.length
    if (m < k) return undefined
    const fixed: Planned[] = []
    for (let i = 0; i < k; i++) {
      const p = convert(dst.params[i] as TsirType, s.fixed[i] as TsirType, i)
      if (p === undefined) return undefined
      fixed.push(p)
    }
    const extras: Planned[] = []
    for (let i = k; i < m; i++) {
      const p = convert(dst.params[i] as TsirType, s.elem, i)
      if (p === undefined) return undefined
      extras.push(p)
    }
    return {
      apply: (term) => {
        const names = Array.from({ length: m }, () => scope.names.fresh("p"))
        const args = names.slice(0, k).map((name, i) => termOf(fixed[i] as Planned, name))
        args.push(`[${names.slice(k).map((name, i) => termOf(extras[i] as Planned, name)).join(", ")}]`)
        return wrap(m === 0 ? "()" : names.join(" "), `${term} ${args.join(" ")}`)
      },
      absent,
    }
  }
  const ks = s.fixed.length
  const kd = d.fixed.length
  if (ks > kd) return undefined
  const fixed: Planned[] = []
  for (let i = 0; i < ks; i++) {
    const p = convert(d.fixed[i] as TsirType, s.fixed[i] as TsirType, i)
    if (p === undefined) return undefined
    fixed.push(p)
  }
  const joined: Planned[] = []
  for (let i = ks; i < kd; i++) {
    const p = convert(d.fixed[i] as TsirType, s.elem, i)
    if (p === undefined) return undefined
    joined.push(p)
  }
  const list = convert(dst.params[dst.params.length - 1] as TsirType, src.params[src.params.length - 1] as TsirType, kd)
  if (list === undefined) return undefined
  if (result === "identity" && ks === kd && list === "identity" && fixed.every((p) => p === "identity")) return "identity"
  return {
    apply: (term) => {
      const names = Array.from({ length: kd + 1 }, () => scope.names.fresh("p"))
      const args = names.slice(0, ks).map((name, i) => termOf(fixed[i] as Planned, name))
      const tail = termOf(list, names[kd] as string)
      const front = names.slice(ks, kd).map((name, i) => termOf(joined[i] as Planned, name))
      args.push(front.length === 0 ? tail : `(_root_.List.append [${front.join(", ")}] ${tail})`)
      return wrap(names.join(" "), `${term} ${args.join(" ")}`)
    },
    absent,
  }
}

/** The rest flags of the function types a type holds, in order (through aliases and the fields of records and variants): two types
 * of one Lean type are one value only when these agree (`plan`). An alias is read through the declaration lens (T-VAL-08).
 *
 * The marks of a declaration are found once for the program and written once ({@link declarationMarks}, T-P6-335): written out on
 * every path to it, they were as long as the paths are many, which is exponential in the depth of types that mention another twice. */
export const restMarks = (type: TsirType, scope: DeclarationScope): string => marksOf(type, programMarks(scope.program.facts.types), undefined)

/** The marks of the declarations of one program. */
interface ProgramMarks {
  readonly decls: ReadonlyMap<string, TsirTypeDecl>
  /** The declarations that refer to each other, for each declaration. */
  readonly groups: ReadonlyMap<string, readonly string[]>
  readonly byId: Map<string, string>
}

/** The reading of one group of declarations that refer to each other, from the one it was entered at. */
interface GroupMarks {
  readonly group: readonly string[] | undefined
  /** What is being read: a recursive type and an alias-only cycle mark nothing more. */
  readonly open: Set<string>
  /** The marks of each declaration read to its end: they are taken where it is met again. */
  readonly met: Map<string, string>
}

const marksByProgram = new WeakMap<ReadonlyMap<string, TsirTypeDecl>, ProgramMarks>()

function programMarks(decls: ReadonlyMap<string, TsirTypeDecl>): ProgramMarks {
  let marks = marksByProgram.get(decls)
  if (marks === undefined) marksByProgram.set(decls, (marks = { decls, groups: declarationGroups(decls), byId: new Map() }))
  return marks
}

/** The longest marks a declaration has written out where it is mentioned; longer ones are named by their digest. */
const WRITTEN_MARKS = 100

function marksOf(type: TsirType, program: ProgramMarks, within: GroupMarks | undefined): string {
  const marks = (t: TsirType): string => marksOf(t, program, within)
  switch (type.k) {
    case "fn":
      return `(${type.rest === true ? "r" : "f"}${type.params.map(marks).join("")}${marks(type.result)})`
    case "array":
      return marks(type.elem)
    case "set":
      return marks(type.elem)
    case "option":
      return marks(type.some)
    case "map":
      return marks(type.key) + marks(type.value)
    case "tuple":
      return type.elems.map(marks).join("")
    // What a library value holds (`Effect<(...xs: number[]) => void>`, T-P6-255).
    case "lib":
      return type.args.map(marks).join("")
    case "ref": {
      const { resolved, chain } = resolveTraced(program.decls, type.decl)
      if (resolved.k === "unresolved") return ""
      if (resolved.k === "decl") return declarationMarks(resolved.decl, program, within)
      // An alias of no declaration has no name of its own: it is its target.
      const reading = within ?? { group: undefined, open: new Set<string>(), met: new Map<string, string>() }
      if (chain.some((alias) => reading.open.has(alias))) return ""
      for (const alias of chain) reading.open.add(alias)
      const target = marksOf(resolved.ty, program, reading)
      for (const alias of chain) reading.open.delete(alias)
      return target
    }
    default:
      return ""
  }
}

/** The marks of a record or a union. Outside its group they depend on the declaration alone. Inside, where each member leads to
 * every other, they depend on what is being read, so what a member was first read as holds for this reading alone. */
function declarationMarks(decl: Exclude<TsirTypeDecl, { readonly k: "alias" }>, program: ProgramMarks, within: GroupMarks | undefined): string {
  const group = program.groups.get(decl.id)
  const inside = within !== undefined && within.group === group
  if (inside && within.open.has(decl.id)) return ""
  const reading: GroupMarks = inside ? within : { group, open: new Set(), met: new Map() }
  const answers = inside ? within.met : program.byId
  const known = answers.get(decl.id)
  if (known !== undefined) return known
  reading.open.add(decl.id)
  const text = memberMarks(decl, (type) => marksOf(type, program, reading))
  reading.open.delete(decl.id)
  const marks = text.length > WRITTEN_MARKS ? `#${createHash("sha256").update(text).digest("hex")}` : text
  answers.set(decl.id, marks)
  return marks
}

/** The marks of the members of a declaration, in the order of their names: the order they are declared in is no part of a type. */
function memberMarks(decl: Exclude<TsirTypeDecl, { readonly k: "alias" }>, marks: (type: TsirType) => string): string {
  const named = (members: readonly (readonly [string, TsirType])[]): readonly string[] =>
    members.map(([name, type]) => [`${name}:`, type] as const).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([name, type]) => `${name}${marks(type)}`)
  switch (decl.k) {
    case "record":
      return named(decl.fields.map((f) => [f.name, f.type])).join(",")
    case "union":
      return named(decl.variants.map((v) => [String(v.tag), { k: "ref", decl: v.record }])).join("|")
    // At most one member, the record, holds a function.
    case "typeofUnion":
      return decl.members.map(marks).sort().join("|")
    case "enum":
      return ""
  }
}

/** A short description of a type for a refusal. */
function describe(type: TsirType, scope: DeclarationScope): string {
  switch (type.k) {
    case "ref": {
      const name = scope.program.facts.types.get(type.decl)?.name
      return name ?? type.decl
    }
    case "array":
      return `${describe(type.elem, scope)}[]`
    case "tuple":
      return `[${type.elems.map((e) => describe(e, scope)).join(", ")}]`
    case "option":
      return `${describe(type.some, scope)} | ${type.none === "null" ? "null" : type.none === "undef" ? "undefined" : "null | undefined"}`
    case "fn":
      return `(${type.params.map((p) => describe(p, scope)).join(", ")}) => ${describe(type.result, scope)}`
    case "lit":
      return JSON.stringify(type.value)
    case "map":
      return `Map<${describe(type.key, scope)}, ${describe(type.value, scope)}>`
    case "set":
      return `Set<${describe(type.elem, scope)}>`
    case "lib":
      return type.model
    case "opaque":
      return "an opaque type"
    default:
      return type.k
  }
}

/** The conversion of a value of type `from` that lands at `to` (a flow site), or the refusal naming the site's rule
 * and path when there is none. Invariant: a `term` whose `absent` is non-empty exists only where front
 * `missingOnWidening(from, to)` reports the same first path. */
export function conversion(from: TsirType, to: TsirType, site: ConversionSite, scope: DeclarationScope): Conversion | TranslatorRefusal {
  const calling = site.calling === true
  const planned = plan(from, to, scope, 0, calling)
  if (planned === "identity") return { k: "identity" }
  if (planned !== undefined) return { k: "term", apply: planned.apply, absent: planned.absent }
  const decls = scope.program.facts.types
  const src = unaliased(from, decls)
  if (site.assumed !== undefined && src.k === "option" && !isNilType(unaliased(to, decls)) && !isOptionType(unaliased(to, decls))) {
    const both = src.none === "both"
    const payload = plan(src.some, to, scope, 0, calling)
    if (payload === "identity") return { k: "unwrap", both, then: { k: "identity" }, absent: [] }
    if (payload !== undefined) return { k: "unwrap", both, then: { k: "term", apply: payload.apply, absent: payload.absent }, absent: payload.absent }
    // `Shape | undefined` cast to an arm: the option unwrap, then the projection (two failures in sequence).
    const projected = projection(src.some, to, scope, calling)
    if (projected !== undefined) return { k: "unwrap", both, then: projected, absent: [] }
    const member = typeofNarrowing(src.some, to, decls, scope.lean)
    if (member !== undefined) return { k: "unwrap", both, then: { k: "project", asFn: member, then: { k: "identity" }, absent: [] }, absent: [] }
  }
  if (site.assumed !== undefined) {
    const projected = projection(from, to, scope, calling)
    if (projected !== undefined) return projected
    // `x as string` on a union of primitive members (T-P6-08): the member, under the cast's ASSUMED id.
    const member = typeofNarrowing(from, to, decls, scope.lean)
    if (member !== undefined) return { k: "project", asFn: member, then: { k: "identity" }, absent: [] }
  }
  return new TranslatorRefusal("TSL-E512", `${site.rule} at ${site.path}: ${describe(from, scope)} → ${describe(to, scope)} has no conversion`)
}

/** The tag a value of a union with this tag field has when it is a `target`: the one the target holds, or the only one its optional
 * field admits, since the value has a tag. */
function claimedTag(target: RecordDecl, tagField: string, decls: ReadonlyMap<string, TsirTypeDecl>): TsirTag | undefined {
  const own = target.fields.find((f) => f.name === tagField)
  return own?.optional === true ? literalTag(own.type) : tagOfRecord(target, tagField, decls)
}

/** The union-arm projection of an `assumeCast` (T-FLOW-24): `from` is a union (through aliases), `to` a record that
 * is one of its arms, by its own variant (the arm record of this union) or by the discriminant it holds (a separately
 * declared record of the arm's shape). The arm record then converts to `to` by the catalogue (identity for the arm
 * record, the record rebuild otherwise). `undefined` for a non-member target, a union target, or a rebuild that would
 * fill a field with `none`: front `missingOnWidening` reads no path through a union-to-record cast, so a projection
 * that reads an absent field would have no exactness check behind it (the parity invariant of `conversion`). */
function projection(from: TsirType, to: TsirType, scope: DeclarationScope, calling: boolean): Extract<Conversion, { readonly k: "project" }> | undefined {
  const decls = scope.program.facts.types
  const union = unionOf(unaliased(from, decls), decls)
  const dst = unaliased(to, decls)
  if (union === undefined || dst.k !== "ref") return undefined
  const target = decls.get(dst.decl)
  if (target === undefined || target.k !== "record") return undefined
  const own = variantOf(dst, decls)
  const tag = own !== undefined && own.union.id === union.id ? own.tag : claimedTag(target, union.tagField, decls)
  const variant = tag === undefined ? undefined : union.variants.find((v) => v.tag === tag)
  if (variant === undefined) return undefined
  const payload = plan({ k: "ref", decl: variant.record } as TsirType, to, scope, 0, calling)
  if (payload === undefined) return undefined
  const asFn = asFnName(scope.lean, union, variant.tag)
  if (payload === "identity") return { k: "project", asFn, then: { k: "identity" }, absent: [] }
  if (payload.absent.length > 0) return undefined
  return { k: "project", asFn, then: { k: "term", apply: payload.apply, absent: [] }, absent: [] }
}

/** Apply a conversion to an emitted value. An unwrap binds the payload through `getDM` (a model failure on `none`). */
export function applyConversion(e: Emission, c: Conversion, scope: DeclarationScope): Emission {
  switch (c.k) {
    case "identity":
      return e
    case "term":
      return { bindings: e.bindings, doc: raw(c.apply(print(paren(e.doc)))) }
    case "unwrap": {
      const name = scope.names.fresh("nonNull")
      const value = print(paren(e.doc))
      const option = c.both ? `(TsLean.Nilable.val? ${value})` : value
      const bound: Emission = { bindings: [...e.bindings, `let ${name} ← ${option}.getDM (${NARROW_FAIL})`], doc: ident(name) }
      return applyConversion(bound, c.then, scope)
    }
    case "project": {
      const name = scope.names.fresh("nonNull")
      const bound: Emission = { bindings: [...e.bindings, `let ${name} ← (${c.asFn} ${print(paren(e.doc))}).getDM (${NARROW_FAIL})`], doc: ident(name) }
      return applyConversion(bound, c.then, scope)
    }
  }
}

/** The `Option` an index read keeps for a `let` ({@link declaredIndexKeepsOption}), at the declared type: the
 * element converts under the option exactly like any other value (identity when the declared type is the
 * element's own). */
export function keptIndexConversion(kept: Emission, element: TsirType, declared: TsirType, site: ConversionSite, scope: DeclarationScope): Emission {
  const c = conversion({ k: "option", some: element, none: "undef" }, { k: "option", some: declared, none: "undef" }, site, scope)
  if (c instanceof TranslatorRefusal) throw c
  return applyConversion(kept, c, scope)
}

/** A field of a spread source, read (`spread.f`) into the merged record's slot: the one value of a merge that is not an
 * expression of the TSIR (so it has no flow site), converted by the same catalogue. A REQUIRED key's read is the value:
 * it lands in an optional slot as `some …`. An OPTIONAL key's read is an option whose payload converts under the
 * `match`'s `some p` arm (`some p => <p at the slot>`, under `some` for an optional slot; `p` a fresh name of the
 * declaration's supply, T-P2-116, so it never captures a source local), and whose `none` keeps
 * `earlier`, the value the sources before it decided (`none` when there is none, T-FLOW-26). A read that would rebuild a
 * record with a field filled by `none` is refused, because the spread's key set is checked at the spread, not at the
 * field, and nothing observes the excess key there. */
export function spreadReadAt(read: string, source: SpreadField, slot: SpreadField, scope: DeclarationScope, earlier?: string): string {
  const at = spreadConversion(source, slot, scope)
  if (!source.optional) return at === null ? read : at(read)
  if (!slot.optional && earlier === undefined) {
    throw new Error(`ts-lean internal error: spreadMerge required field ${slot.name} has only optional sources (the checker rejects a required slot no source always supplies)`)
  }
  // Nothing earlier and nothing to convert: the source's option is the slot's value.
  if (earlier === undefined && at === null) return read
  const payload = scope.names.fresh("present")
  const value = at === null ? payload : at(payload)
  return `(match ${read} with | some ${payload} => ${slot.optional ? `some ${value}` : value} | none => ${earlier ?? "none"})`
}

/** The option an optional key of a spread source gives the slot: its payload at the slot, or `none` when the key is absent. The
 * value of a slot with many such sources is the last one present (T-P6-234). */
export function spreadPresentAt(read: string, source: SpreadField, slot: SpreadField, scope: DeclarationScope): string {
  const at = spreadConversion(source, slot, scope)
  if (at === null) return read
  const payload = scope.names.fresh("present")
  return `(match ${read} with | some ${payload} => some ${at(payload)} | none => none)`
}

type SpreadField = { readonly name: string; readonly type: TsirType; readonly optional: boolean }

/** How the value a spread reads converts to the slot's, or `null` when it is that value. */
function spreadConversion(source: SpreadField, slot: SpreadField, scope: DeclarationScope): ((term: string) => string) | null {
  // An optional key's `none` never reaches the conversion: only its payload converts, to the slot's payload type
  // (`some` is added below for an optional slot). A required key's value converts to the slot's value type.
  const payloadOf = (field: SpreadField): TsirType => {
    const value = fieldValueType(field)
    return value.k === "option" ? value.some : value
  }
  const from = source.optional ? payloadOf(source) : fieldValueType({ type: source.type, optional: false })
  const to = source.optional && slot.optional ? payloadOf(slot) : fieldValueType(slot)
  const c = conversion(from, to, { rule: "slot", path: `sources.spread.${slot.name}` }, scope)
  if (c instanceof TranslatorRefusal) throw c
  if (c.k !== "identity" && (c.k !== "term" || c.absent.length > 0)) {
    throw new TranslatorRefusal("TSL-E512", `slot at sources.spread.${slot.name}: the spread's field converts through a position nothing checks for an excess key (${c.k === "term" ? c.absent.join(", ") : c.k})`)
  }
  return c.k === "identity" ? null : c.apply
}
