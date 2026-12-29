import { allFields, isUnknownType, memberKindOf } from "@ts-lean/tsir"
import type { Diagnostic, TsirExpr, TsirField, TsirType, TsirTypeDecl, TsirVariant } from "@ts-lean/tsir"
import { NEVER } from "../../adapters/effect-types.ts"
import { typeKey } from "../../ownership/exact.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { declarations, mapType } from "../../types.ts"
import { declaredUnionOf } from "../../types/union-aliases.ts"
import { mapNamedUnion, mapUnion } from "../../types/map-type.ts"
import { unionMembers } from "../../types/substitution.ts"
import { freshAssumption, refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { staticPropertyKey } from "../../literal-text.ts"
import { propertyType, receiverProperty } from "./checker-types.ts"
import { constInitializerOf, constantKeyValue, literalUnionMembers } from "./constant-value.ts"
import { libConstUndefined } from "./lib-const.ts"
import { lowerExpr } from "./lower.ts"
import { ctxSpan, isDiagnostic, refuseType, typeAt } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { agreedRead, placeReadType, unknownReadType } from "./narrowing.ts"
import { OBJECT_LITERAL_EXPRESSION, PROPERTY_ASSIGNMENT, SHORTHAND_PROPERTY_ASSIGNMENT, sourceFileOf, stripValueWrappers } from "./syntax.ts"
import { isTotalPure } from "./total-pure.ts"
import { carrierField, declaredHolder, isNumType, isTypeDiagnostic, orUndefined } from "./type-facts.ts"

/* A read by a key whose type is a union of literals: a conditional over the keys. */

/** Own keys of an object literal that change what the object is, or that a reader could mistake for an inherited
 * member: refused as keys of a literal-union-keyed read rather than modelled (T-P6-23). */
const PROTOTYPE_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor"])

/** A READ `rec[k]` (T-P6-23) where `rec` names a `const` whose initializer is an object literal with only static keys
 * and `k`'s checker type is a union of string or number literal types, each of which is one of the literal's own keys
 * (`k: keyof typeof rec`, or an alias that spells the same keys): the lookup is total at that type, so it lowers to a match on `k`,
 * one guarded arm per member that reads its field (`k === m₁ ? rec.m₁ : … k === mₙ ? rec.mₙ : (undefined as never)`, the
 * fallback a recorded TSL-S4 assumption that fails the model, since the key's type is trusted, not checked), typed as
 * the checker types the access (the arms' field types joined). Where one of the fields is the `unknown` carrier the whole read
 * is one of it (T-P6-224), and where a test narrowed the read each arm reads what its field holds of the kinds the test left
 * ({@link memberReadTypes}). Spec 007 R-Exact: the
 * literal's runtime key set is its own keys, and each arm reads a declared field, as `rec["m"]` does.
 *
 * `undefined` when the access is not of that shape at its receiver (not a record, a key the program's constants fix,
 * a receiver that is not such a `const`): the caller lowers it as before (`recordElementKey`, which refuses a
 * non-constant key `TSL-E214`). A located `TSL-E214` when the receiver is such a `const` but the key is not total: its
 * type admits a value that is not one of the literal's keys (a `string`, a wider union: the read would be `undefined`
 * or a prototype member such as `rec["toString"]`), or the literal holds a computed name, a spread, a method, an
 * accessor or a key `__proto__`/`constructor`, or the key expression is not a plain read (each arm tests it again).
 * Writes through such a key never come here (`recordElementKey` refuses them). */
export function literalUnionKeyedRead(ctx: LowerContext, node: Node, obj: TsirExpr, receiver: Node, keyNode: Node, optionalChain: boolean): Lowered | undefined {
  const holder = declaredHolder(ctx, obj.type.k === "option" ? obj.type.some : obj.type)
  if (holder === undefined || holder.k !== "record") return undefined
  if (typeof constantKeyValue(ctx, keyNode, 0) !== "object") return undefined
  const target = stripValueWrappers(receiver)
  if (target.kind !== SyntaxKind.Identifier) return undefined
  const init = constInitializerOf(ctx, certain(() => ctx.adapter.symbolAt(target)))
  if ("why" in init) return undefined
  const literal = stripValueWrappers(init.node)
  if (literal.kind !== OBJECT_LITERAL_EXPRESSION) return undefined
  const what = `element access key on the \`const\` object literal ${(target as unknown as { readonly text: string }).text}`
  const refuse = (why: string): Diagnostic => refuseExpr(ctx, "TSL-E214", keyNode, `${what}: ${why}`)
  const ownKeys = objectLiteralStaticKeys(ctx, literal)
  if (typeof ownKeys === "string") return refuse(ownKeys)
  const members = literalUnionMembers(ctx, keyNode)
  if (typeof members === "string") return refuse(`its type is not a union of the literal's own keys: ${members} — the read could be \`undefined\` or a prototype member`)
  const arms: { readonly field: TsirField; readonly value: string | number }[] = []
  for (const member of members) {
    const name = String(member)
    const field = allFields(holder).find((f) => f.name === name)
    if (!ownKeys.includes(name) || field === undefined) {
      return refuse(`its type admits ${JSON.stringify(member)}, which is not one of the literal's own keys — the read would be \`undefined\` or a prototype member`)
    }
    if (field.optional) return refuse(`the field ${JSON.stringify(name)} is optional in the record ${holder.name}`)
    arms.push({ field, value: member })
  }
  const key = lowerExpr(ctx, keyNode)
  if (isDiagnostic(key)) return key
  if (!isTotalPure(key)) return refuse("a key expression that is not a plain read (the match tests it once per arm)")
  const span = ctxSpan(ctx, node)
  // A key that may name the carrier makes the whole read the carrier's (`unknown | T` is `unknown`): it is read by the rule of
  // such a field, at the kind the checker narrowed it to (T-P6-224).
  const typed = typeAt(ctx, node)
  const carried = arms.some(({ field }) => carrierField(ctx, obj, field.name)) ? unknownReadType(ctx, node, typed) : undefined
  if (carried !== undefined && "code" in carried) return carried
  const type = carried ?? placeReadType(ctx, node, typed, agreedRead(arms.map(({ field }) => field.type), optionalChain))
  // The arms in the literal's own key order (the source fixes it; the checker's union order is its type ids').
  arms.sort((a, b) => ownKeys.indexOf(a.field.name) - ownKeys.indexOf(b.field.name))
  // `rec?.[k]`: on an optional receiver each arm is the optional read `rec?.m` (the field's type, or `undefined`); on a
  // receiver that is never absent `?.` reads as `.`, so the arm is the plain read.
  const chained = optionalChain && obj.type.k === "option"
  // A field that holds no value of the kinds the read was narrowed to has no arm: its key reaches the failing fallback.
  const reads: { readonly value: string | number; readonly read: TsirExpr }[] = []
  for (const { field, value } of arms) {
    const declared = chained ? orUndefined(field.type) : field.type
    const at = carrierField(ctx, obj, field.name) ? [type] : memberReadTypes(ctx, node, receiver, field.name, declared, type)
    if ("code" in at) return at
    const read = (t: TsirType): TsirExpr => ({ k: "field", obj, name: field.name, optionalChain: chained, type: t, span })
    const [first, second] = at
    if (first === undefined) continue
    if (second === undefined) reads.push({ value, read: read(first) })
    else {
      const test: TsirExpr = { k: "eq", strict: true, negate: false, l: read(declared), r: libConstUndefined(span), type: { k: "bool" }, span }
      reads.push({ value, read: { k: "cond", test, then: read(first), else: read(second), type, span } })
    }
  }
  // Each test is the comparison `k === m` lowers to (`lowerBinary`): `num` equality on numbers, strict `eq` otherwise (a
  // string-literal key is an enum of its literals, a literal or a `str`, all primitive identity types).
  const numeric = arms.every((arm) => typeof arm.value === "number")
  if (numeric ? !isNumType(key.type) : arms.some((arm) => typeof arm.value !== "string")) {
    return refuse("a key type that mixes string and number literals")
  }
  const test = (value: string | number): TsirExpr => {
    const lit: TsirExpr = { k: "lit", value, type: { k: "lit", value }, span }
    return numeric
      ? { k: "num", op: "eq", args: [key, lit], type: { k: "bool" }, span }
      : { k: "eq", strict: true, negate: false, l: key, r: lit, type: { k: "bool" }, span }
  }
  // Every arm is guarded, the last included: nothing in the model checks that the key is a member (a string-literal
  // union is carried as its string, and a narrowing to it, such as a type predicate that lies, inserts no projection).
  // A key outside the members reads `undefined` in JS (or a prototype member); the model reads that `undefined` as a
  // `never` under a recorded TSL-S4 assumption, unwrapped like `x!` (`getDM`): a model failure, never another
  // arm's field (fail-closed, as an exhaustive `switch` ends in a model failure). A `never` lands at every type, those
  // that hold `undefined` themselves included (`unknown`, T-P6-224): no value of the read's type stands for the failure.
  const assumption = freshAssumption(ctx, node, "cast", `${what}: the key is assumed one of the literal's own keys (its literal-union type is not checked at runtime), recorded for TSL-S4`)
  const absent: TsirExpr = { ...libConstUndefined(span), type: { k: "option", some: NEVER, none: "undef" } }
  let out: TsirExpr = { k: "assumeCast", arg: absent, to: NEVER, assumption, type: NEVER, span }
  for (const { value, read } of [...reads].reverse()) out = { k: "cond", test: test(value), then: read, else: out, type, span }
  return out
}

/** The types the field `name`, declared `declared`, is read at as one member of the keyed read `node` of `receiver`, which the
 * checker types `read` (T-P6-224): the kinds of value the field holds that a test left in the read. The translator takes them out
 * of the field, and a wrong narrowing is a model failure.
 * - Every kind the field holds, or a type that does not say its kinds: the field as it is declared.
 * - None: no type, for the field is no value of the read.
 * - One kind: the field's member of it, the `string` of a `string | undefined` after `typeof t[k] === "string"`,
 *   the variant of a tagged union after a test of its tag.
 * - Several kinds: the union of the field's members of them, declared as the type mapper declares the type of `t.a` after the
 *   same test, also where the read holds a kind more than the field does (`string | number` of `{ a: string | number | boolean;
 *   b: bigint }` after `typeof t[k] !== "boolean"`).
 * - A nil beside them: an option of these. Both nils alone have no one type: `undefined`, then `null`, two reads that a test
 *   of the field tells apart. */
function memberReadTypes(ctx: LowerContext, node: Node, receiver: Node, name: string, declared: TsirType, read: TsirType): readonly TsirType[] | Diagnostic {
  const held = kindsOf(ctx, declared)
  const left = kindsOf(ctx, read, familiesOf(held))
  if (left === undefined || held === undefined) return [declared]
  const kept = [...held].filter(([kind, member]) => left.has(kind) || undecidedAgainst(member, left))
  if (kept.length === held.size) return [declared]
  const nils = (["undef", "null"] as const).filter((nil) => kept.some(([kind]) => kind === nil))
  const present = kept.filter(([kind]) => kind !== "undef" && kind !== "null")
  const [one, other] = present
  if (one === undefined) return nils.map((k) => ({ k }))
  const some = other === undefined ? one[1].type : keptUnion(ctx, node, receiver, name, new Map(present))
  if ("code" in some) return some
  const [nil, both] = nils
  return [nil === undefined ? some : { k: "option", some, none: both === undefined ? nil : "both" }]
}

/** The union of the members of the property `name` of `receiver` that are of a kind of `kept`, no nil among them, mapped as the
 * checker's type of a narrowed read is: one declaration per set of members. */
function keptUnion(ctx: LowerContext, node: Node, receiver: Node, name: string, kept: ReadonlyMap<string, KindMember>): TsirType | Diagnostic {
  const families = familiesOf(kept)
  const property = receiverProperty(ctx, receiver, name)
  const whole = property === undefined ? undefined : propertyType(ctx, property)
  const parts = whole === undefined ? [] : unionMembers(ctx.adapter, whole)
  const ofKind = parts.filter((part) => {
    const mapped = mapType(ctx.types, part, node, 0)
    return [...(kindsOf(ctx, mapped, families)?.keys() ?? [])].some((kind) => kept.has(kind))
  })
  const declared = declaredUnionOf(ctx.types, ofKind)
  const union = declared === undefined ? mapUnion(ctx.types, ofKind, node, 0) : mapNamedUnion(ctx.types, ofKind, node, 0, declared)
  return "code" in union ? refuseType(ctx, { refusal: union }) : union
}

/** A member of a type: its type and, where its values are objects, the family of them within which the kinds hold no common value,
 * the variants of one tag field ({@link kindsOf}). */
interface KindMember { readonly type: TsirType; readonly family?: string }

const NO_FAMILIES: ReadonlySet<string> = new Set()
const familiesOf = (kinds: ReadonlyMap<string, KindMember> | undefined): ReadonlySet<string> => new Set([...(kinds?.values() ?? [])].flatMap(({ family }) => family ?? []))

/** May a value of `member`, whose kind is none of `left`, still be a value of a type of the kinds `left`? An object may be one of
 * another family: a union that a test leaves may be told by another tag field than the union of the field is. */
function undecidedAgainst(member: KindMember, left: ReadonlyMap<string, KindMember>): boolean {
  return member.family !== undefined && [...left.values()].some((other) => other.family !== undefined && other.family !== member.family)
}

/** The members of a type, by the kind of value each holds, as the tests of the language tell them apart: a nil, a primitive, an
 * array, a `Date` or a record, or the variant of a tagged union, by its tag. An object of another type (a function, a map, a
 * tuple, a library's) is a kind of its own, named by its type. `undefined` where the type does not say what it holds (the
 * carrier, a refused type). The type mapper gives an alias as what it stands for, so no alias is looked through here; a type
 * that named one would say no kinds. A record has a constant for each tag field a union could tell it by: `told` are the families of
 * the type it is compared with. */
function kindsOf(ctx: LowerContext, type: TsirType | Diagnostic, told: ReadonlySet<string> = NO_FAMILIES): ReadonlyMap<string, KindMember> | undefined {
  if (isTypeDiagnostic(type)) return undefined
  const decls = declarations(ctx.types)
  const decl = type.k === "ref" ? decls.get(type.decl) : undefined
  if (decl?.k === "union") return new Map(decl.variants.map((variant) => variantKind(decl, variant)))
  const nils = type.k !== "option" ? [] : type.none === "both" ? (["undef", "null"] as const) : [type.none]
  const members = type.k === "option" ? [type.some] : decl?.k === "typeofUnion" ? decl.members : undefined
  if (members === undefined) {
    const kind = kindOf(type, decls, told)
    return kind === undefined ? undefined : new Map([kind])
  }
  const kinds = new Map<string, KindMember>(nils.map((k) => [k, { type: { k } }]))
  for (const member of members) {
    const inner = kindsOf(ctx, member, told)
    if (inner === undefined) return undefined
    for (const [kind, of] of inner) kinds.set(kind, of)
  }
  return kinds
}

/** The types whose values are all objects, beside a list and a record; the carrier is of the form of one. */
const OBJECT_TYPES: ReadonlySet<TsirType["k"]> = new Set(["fn", "map", "set", "tuple", "lib", "opaque"])

/** The kind of a type that is no union ({@link kindsOf}). */
function kindOf(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, told: ReadonlySet<string>): readonly [string, KindMember] | undefined {
  if (type.k === "undef" || type.k === "null") return [type.k, { type }]
  if (type.k === "array") return [type.k, { type, family: type.k }]
  if (OBJECT_TYPES.has(type.k)) return isUnknownType(type) ? undefined : [typeKey(type), { type, family: typeKey(type) }]
  if (type.k === "ref") {
    const kinds = [...decls.values()].flatMap((decl) => {
      const variant = decl.k === "union" ? decl.variants.find(({ record }) => record === type.decl) : undefined
      return decl.k === "union" && variant !== undefined ? [variantKind(decl, variant)] : []
    })
    const kind = kinds.find(([, { family }]) => family !== undefined && told.has(family)) ?? kinds[0]
    if (kind !== undefined) return kind
  }
  const member = memberKindOf(type, (id) => decls.get(id)?.k)
  return member === undefined ? undefined : [member, member === "record" ? { type, family: member } : { type }]
}

/** The kind of a variant: its tag, which tells it from the other variants of any union with the same tag field. */
function variantKind(union: Extract<TsirTypeDecl, { readonly k: "union" }>, variant: TsirVariant): readonly [string, KindMember] {
  return [JSON.stringify([union.tagField, variant.tag]), { type: { k: "ref", decl: variant.record }, family: `tag ${union.tagField}` }]
}

/** The own keys of an object literal, in source order, when every member is a plain `name: value` or shorthand `name`
 * with a static name (never a computed name, a spread, a method or an accessor) and no key is `__proto__` or
 * `constructor`; otherwise why not. */
function objectLiteralStaticKeys(ctx: LowerContext, literal: Node): string[] | string {
  const sf = sourceFileOf(ctx, literal)
  if (sf === undefined) return "an object literal whose source file is unknown"
  const keys: string[] = []
  for (const property of (literal as unknown as { readonly properties: readonly Node[] }).properties) {
    if (property.kind !== PROPERTY_ASSIGNMENT && property.kind !== SHORTHAND_PROPERTY_ASSIGNMENT) {
      return "the literal holds a spread, a method or an accessor, so its keys are not its static names"
    }
    const key = staticPropertyKey(sf, (property as unknown as { readonly name: Node }).name)
    if (key === undefined) return "the literal holds a computed or numeric name whose key is not static"
    if (PROTOTYPE_KEYS.has(key)) return `the literal holds the key ${JSON.stringify(key)}, which is not modelled as a plain field`
    if (!keys.includes(key)) keys.push(key)
  }
  return keys
}
