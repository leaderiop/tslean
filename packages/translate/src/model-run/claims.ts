import { deeper, fieldValueType, isDateMember, isUnknownType, walked } from "@ts-lean/tsir"
import type { TsirExpr, TsirType, Walk } from "@ts-lean/tsir"
import { checkedClaims, ofHeldKind, recordTags } from "../expr.ts"
import { typeofUnionOf } from "../typeof-unions.ts"
import { isNilType, isOptionType } from "../types.ts"
import { unionOf } from "../unions.ts"
import { unknownExtractor } from "../unknown-match.ts"
import { asked, leanTypeOf } from "./questions.ts"
import { present, tagOf } from "./places.ts"
import { at } from "./run.ts"
import type { Run } from "./run.ts"
import { fail } from "./stops.ts"
import { isArr, isMap, isNil, isNum, isRec } from "./values.ts"
import type { Rec, Scope, Value } from "./values.ts"
import type { ConversionOverride } from "../emission.ts"

/** What a read, a type predicate or a cast claims of a value, and whether the value has it. */

/** The values each extractor of the `unknown` carrier answers (`lean/TsLean/Value.lean`, `TsLean.Unknown.as…`); it fails on any other. */
const EXTRACTS: Readonly<Record<string, (v: Value) => boolean>> = {
  "TsLean.Unknown.asStr": (v) => typeof v === "string",
  "TsLean.Unknown.asNum": isNum,
  "TsLean.Unknown.asBool": (v) => typeof v === "boolean",
  "TsLean.Unknown.asArr": isArr,
  "TsLean.Unknown.asObj": isRec,
  "TsLean.Unknown.asNull": (v) => v === null,
  "TsLean.Unknown.asUndef": (v) => v === undefined,
}

/** The value `v` of a place declared at `declared`, read at the type `at_` the checker narrowed it to. An option read at a type
 * without `undefined` is unwrapped with `getDM`, which fails on `none`; a value declared `unknown` is extracted from its carrier;
 * a nil or a value of a union is taken to what the read claims ({@link claims}); what it claims of a container or of a record is
 * {@link judged} where the value lands. `use`: see {@link ev}. */
export function narrowed(run: Run, v: Value, e: TsirExpr, declared: TsirType | undefined, what: string, scope: Scope, use: ConversionOverride): Value {
  const held = use.held === true
  const at_ = e.type
  // A read at `void` says nothing of the value.
  if (run.types.resolve(at_).k === "void") return v
  if (declared !== undefined && isUnknownType(declared)) return extracted(run, v, at_, what)
  if (isNil(v) && declared !== undefined && run.types.resolve(declared).k === "option" && !isOptionType(run.types.resolve(at_)) && !isNilType(run.types.resolve(at_))) {
    return fail("unsupported", `${what} (an absent value narrowed to its value type)`)
  }
  const kind = (): TsirType => asked(run, scope, (ctx) => ofHeldKind(e, ctx).type, at_)
  const claimed = declared === undefined || (isNilType(run.types.resolve(at_)) ? claimsNil(run, v, e, declared, scope, held) : claims(run, v, kind(), declared, held))
  if (!claimed) return fail("unsupported", `${what} (a value narrowed to a type it does not have)`)
  return v
}

/** Whether `v`, the value of a place declared at `declared`, is one the emission takes to `at_`, the type the checker narrowed the
 * read to: always, unless it narrows a union (T-P6-172). A written type predicate may be false of the value, and the emission
 * then fails: one nil of a `T | null | undefined` read as the other's option, a kind of a union of primitive members, the variant
 * or some of the variants of a tagged union (`expr/narrowing.ts#narrow`, `#presentNarrowing`). A cast asserts a member the same way
 * (`convert.ts#conversion`, T-P6-180). A read narrowed to a nil is {@link claimsNil}'s. */
export function claims(run: Run, v: Value, at_: TsirType, declared: TsirType, held: boolean): boolean {
  const [from, to] = [run.types.resolve(declared), run.types.resolve(at_)]
  if (isNil(v)) return to.k !== "option" || holds(run, v, to)
  // The option of the whole union is read where it is, its payload as it is held.
  if (held && to.k === "option") return true
  const [stored, read] = [present(run, from), present(run, to)]
  const decls = run.program.facts.types
  if (typeofUnionOf(stored, decls) !== undefined) return holds(run, v, read)
  const union = unionOf(stored, decls)
  if (union === undefined) return true
  if (unionOf(read, decls) !== undefined) return holds(run, v, read)
  // One variant: its own record, or a record that holds the tag as a field (a class, an intersection with one).
  const tag = tagOf(run, read, union)
  return tag === undefined || (isRec(v) && v.f.get(union.tagField) === tag)
}

/** Whether `v`, the value of a place declared at `declared`, passes the check of the read `e` narrowed to a nil (T-P6-180). There
 * is none where the value lands at the very option the place holds: it is passed on as it is (`expr/held.ts#heldNilLands`). Where
 * it is `held` it lands nowhere, whatever its flow site says (an operand of a tested `||`): there (`x ? …`, `x === null`,
 * `typeof x`, T-P6-191) and anywhere else it must be the nil claimed (`expr/narrowing.ts#narrowedNil`). */
function claimsNil(run: Run, v: Value, e: TsirExpr, declared: TsirType, scope: Scope, held: boolean): boolean {
  if (holds(run, v, e.type)) return true
  if (held) return false
  const to = run.evaluators.landingOf(e, scope.home, run.program)
  return to !== undefined && leanTypeOf(run, declared) === leanTypeOf(run, to)
}

/** The types the emission checks the value of `e` to be of (`expr/landing.ts#checkedClaims`, T-P6-232): what a type predicate or a cast
 * claims of it, where it lands. An expression has one consumer, and a local is held at one type wherever it runs, so the
 * answer is that of the expression. */
function claimsOn(run: Run, e: TsirExpr, scope: Scope, use: ConversionOverride): readonly TsirType[] {
  let claims = run.claimed.get(e)
  if (claims === undefined) {
    claims = asked(run, scope, (ctx) => checkedClaims(e, use, ctx), [])
    run.claimed.set(e, claims)
  }
  return claims
}

/** `v`, the value of `e`, after the checks of the emission; `what` names it. */
export function judged(run: Run, v: Value, e: TsirExpr, scope: Scope, use: ConversionOverride, what: () => string): Value {
  return claimsOn(run, e, scope, use).every((type) => holds(run, v, type)) ? v : fail("unsupported", what())
}

/** Whether the record `v` has the tags the record type `type` says. */
const saysTags = (run: Run, v: Rec, type: TsirType): boolean => [...recordTags(type, run)].every(([name, tag]) => v.f.get(name) === tag)

/** The record `v` that the literal `e` makes of the record type `type`, after the check of the tags the type says (`expr/tags.ts#givenTags`,
 * `#mergedTag`, `#checkedTags`): the value given for one may be another, and a spread record may lack one. */
export function made(run: Run, v: Rec, type: TsirType, e: TsirExpr): Value {
  const what = e.k === "object" ? "object literal" : "spread"
  return saysTags(run, v, type) ? v : fail("unsupported", `the ${what} at ${at(e)} (a record without the tag its type says)`)
}

/** A value of the `unknown` carrier read at the type `at_`: every value at the carrier itself, at a kind only a value the kind's
 * extractor answers. A type with no extractor has no emission (`TSL-E500`), so the read is not judged here. */
export function extracted(run: Run, v: Value, at_: TsirType, what: string): Value {
  const extractor = unknownExtractor(at_)
  if (extractor !== undefined && !EXTRACTS[extractor]!(v)) return fail("unsupported", `${what} (an \`unknown\` value narrowed to a kind it does not hold)`)
  return v
}

/** Whether `v` is a value of the Lean type of `type`: its nil, its kind, and the tags `type` says of a record (`expr/type-relations.ts#recordTags`). A
 * type that says no more than another of the same Lean type (`"a"` of `"a" | "b"`) is not told apart from it: Lean holds the same
 * value at both. */
export function holds(run: Run, v: Value, type: TsirType): boolean {
  return walked(isOf(run, v, type, new Map()))
}

/** {@link holds}, for a part of a value: a list of records nests as deep as a loop builds it, and one value can be held at many places.
 * `known`: the answers for the records met so far, by the declaration they are read at. */
function* isOf(run: Run, v: Value, type: TsirType, known: Map<Value, Map<string, boolean>>): Walk<boolean> {
  const all = function* (parts: Iterable<readonly [Value, TsirType]>): Walk<boolean> {
    for (const [part, at_] of parts) if (!(yield* deeper(isOf(run, part, at_, known)))) return false
    return true
  }
  const t = run.types.resolve(type)
  switch (t.k) {
    case "option":
      if (v === undefined) return t.none !== "null"
      if (v === null) return t.none !== "undef"
      return yield* deeper(isOf(run, v, t.some, known))
    case "undef":
    case "void": return v === undefined
    case "null": return v === null
    // The `unknown` carrier holds every value; no value of this run is a `Date`; no other opaque type has an emission.
    case "opaque": return !isDateMember(t)
    case "str": return typeof v === "string"
    case "num": return isNum(v)
    case "bigint": return typeof v === "object" && v !== null && v.k === "big"
    case "bool": return typeof v === "boolean"
    // The kind only: a literal type has the Lean type of its kind.
    case "lit": return typeof t.value === "number" ? isNum(v) : typeof v === typeof t.value
    // A container by what it holds: a type predicate may claim another type of its contents only (T-P6-197).
    case "array": return isArr(v) && (yield* all(v.a.map((x) => [x, t.elem])))
    case "map": return (isMap(v) || isRec(v)) && (yield* all((isMap(v) ? v.e.map(([, x]) => x) : [...v.f.values()]).map((x) => [x, t.value])))
    case "tuple": return isArr(v) && v.a.length === t.elems.length && (yield* all(t.elems.map((elem, i) => [v.a[i], elem])))
    case "ref": {
      const decl = run.program.facts.types.get(t.decl)
      if (decl?.k === "typeofUnion") {
        for (const member of decl.members) if (yield* deeper(isOf(run, v, member, known))) return true
        return false
      }
      // Every constant its variant says, not only the one that tells this union apart: the emission finds the variant by the tag of the
      // union the value is held at (T-P6-398).
      // And what the properties of that variant are: a cast claims it of a wider one (T-P6-576).
      if (decl?.k === "union") {
        for (const { record } of decl.variants) if (isRec(v) && (yield* deeper(isOf(run, v, { k: "ref", decl: record }, known)))) return true
        return false
      }
      if (decl?.k === "enum") return typeof v === "string"
      if (decl?.k !== "record") return !isNil(v)
      if (!isRec(v)) return false
      const read = known.get(v) ?? new Map<string, boolean>()
      known.set(v, read)
      const before = read.get(decl.id)
      if (before !== undefined) return before
      const answer = saysTags(run, v, t) && (yield* all(decl.fields.map((f) => [v.f.get(f.name), fieldValueType(f)])))
      read.set(decl.id, answer)
      return answer
    }
    default: return !isNil(v)
  }
}
