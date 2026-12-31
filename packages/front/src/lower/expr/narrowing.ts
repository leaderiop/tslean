import { allFields, UNKNOWN_TYPE, fieldValueType, isUnknownType, recordsOf } from "@ts-lean/tsir"
import type { Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import { typeKey } from "../../ownership/exact.ts"
import { SyntaxKind, bindingKind, certain } from "../../tsapi.ts"
import type { Node, SymbolRef, TypeFact } from "../../tsapi.ts"
import { declarations, mapType } from "../../types.ts"
import type { CheckerType } from "../../types.ts"
import { absentKinds } from "../../types/naming.ts"
import { throughSubstitution } from "../../types/substitution.ts"
import { flagEvidence } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { refuseUnknownUse } from "../unknown-uses.ts"
import { contextualType } from "./demanded-type.ts"
import { landsAtUnknown } from "./landing.ts"
import { ctxSpan, deferredType, typeAtHandle, typeResolverOf } from "./lowered.ts"
import type { TypeAt } from "./lowered.ts"
import { isChainLink, takesTheValue } from "./syntax.ts"
import { isTypeDiagnostic, optionPayload, orUndefined, presentType } from "./type-facts.ts"
import { same } from "../syntax-shape.ts"

/* The type of a read whose place the checker narrowed: what the place is declared at, and which narrowings of an `unknown` value are taken. */

/** The type a read of a local declared `unknown` is lowered at (T-P0-45): the kind the checker narrowed it to when that
 * kind is one constructor of the carrier `TsLean.Unknown` (a string, a number, a boolean, `null`, `undefined`, a literal of
 * one of them), a list of `unknown` when it is an array whose elements the checker types `any` or `unknown`
 * (`Array.isArray` narrows to `any[]`, whose elements are values of any kind: the carrier's own `arr` payload), else the
 * carrier itself (`object`, `object | null`, a `Record<string, unknown>` after a type predicate: still an `unknown` value,
 * inspected again or read as an object).
 *
 * An array whose elements the checker types otherwise (`v is number[]`, a user predicate) is refused TSL-E101 at a value
 * read: the carrier's list holds `unknown` elements, so an element read typed `number` would be an ill-typed `Unknown` in
 * Lean, and no check of the elements' kind is modelled. A value read narrowed to a union of primitive kinds (`string |
 * number`, after a predicate or after `typeof v === "string" || typeof v === "number"`) is refused TSL-E101 too: no one
 * constructor holds it. Neither refusal applies to an INSPECTION operand (`inspectionOperand`): an inspection reads the
 * value at the carrier, whatever the narrowing, so it keeps `UNKNOWN_TYPE`. */
export function unknownReadType(ctx: LowerContext, node: Node, typed: TypeAt): TsirType | Diagnostic {
  if ("type" in typed) {
    const t = typed.type
    if (t.k === "str" || t.k === "num" || t.k === "bool" || t.k === "null" || t.k === "undef" || t.k === "lit" || isUnknownType(t)) return t
    if (t.k === "array") return isUnknownType(t.elem) ? t : inspectionOperand(ctx, node) ? UNKNOWN_TYPE : refuseTypedArrayNarrowing(ctx, node)
    if (plainObjectSlotRead(ctx, node, t)) return t
  }
  const checker = certain(() => ctx.adapter.typeAt(node))
  // A union of kinds (`v is string | number`, `v is "a" | "b"`, `v is boolean | undefined`): no one constructor of the
  // carrier holds it, so a value read can be neither extracted at a kind nor kept as the carrier (the value would reach
  // a slot of that union, which has no conversion from the carrier). An inspection of it reads the carrier.
  if (checker !== undefined && primitiveUnion(ctx, checker)) return inspectionOperand(ctx, node) ? UNKNOWN_TYPE : refuseUnionNarrowing(ctx, node)
  // The `array` fact is lazy (a native round trip): asked inside `certain`, a lost read keeps the carrier.
  const plainArray = checker === undefined ? undefined : certain(() => ctx.adapter.typeFacts(checker).has("array") && !ctx.adapter.typeFacts(checker).has("union"))
  if (checker === undefined || plainArray !== true) return UNKNOWN_TYPE
  // Only `any[]` (or `unknown[]`) is the carrier's list: the element type is read as one type argument, `any` or
  // `unknown`; anything else (or an unanswered query) is a typed array the carrier does not hold.
  const args = certain(() => ctx.adapter.typeArguments(checker))
  const element = args !== undefined && args.length === 1 ? args[0] : undefined
  const elementFacts = element === undefined ? undefined : certain(() => [...ctx.adapter.typeFacts(element)])
  const anyElements = elementFacts !== undefined && (elementFacts.includes("any") || elementFacts.includes("unknown")) && !elementFacts.includes("error")
  return anyElements ? { k: "array", elem: UNKNOWN_TYPE, readonly: false } : inspectionOperand(ctx, node) ? UNKNOWN_TYPE : refuseTypedArrayNarrowing(ctx, node)
}

/** Is the read `node`, narrowed by the checker to `Record<string, unknown>` (`t`: the plain `map` of the carrier, after a
 * user predicate `(v: unknown): v is Record<string, unknown>`), taken where the context demands that same plain object
 * (an argument of a parameter, a binding, a return typed `Record<string, unknown>`), T-P6-74? Then it is read at the plain object, which the translator
 * extracts from the carrier's `obj` constructor (`TsLean.Unknown.asObj`, a wrong narrowing a model failure). Every other
 * read keeps the carrier: an inspection, an own-key read (`Object.keys(v)`, `v[k]`) and a pass at `unknown` read the
 * value as it is. */
function plainObjectSlotRead(ctx: LowerContext, node: Node, t: TsirType): boolean {
  if (t.k !== "map" || t.plain !== true || t.key.k !== "str" || !isUnknownType(t.value)) return false
  // The checker's contextual type of a parenthesised read is its parentheses' own (`sizeOf((c))`, row `sizeIfPlainParen`).
  const slot = contextualType(ctx, node)
  return slot !== undefined && typeKey(typeResolverOf(ctx).resolve(slot)) === typeKey(t)
}

/** Is the read `node` the operand of an INSPECTION, a use that reads the value at the carrier whatever kind the checker
 * narrowed it to (T-P0-45, review F8): the operand of `typeof`, an operand of `===` / `!==` whose other operand is `null`
 * or `undefined`, or a value taken where the context accepts any value (an argument of `Array.isArray`, of a parameter
 * typed `unknown` or `any` such as a user predicate's or `includes` on a list of `unknown`, a value returned from a
 * function whose result is `unknown`, a member of a literal or an arm of a conditional that lands at `unknown`, T-P6-204,
 * T-P6-218: {@link landsAtUnknown}, as the checker gives a member of a literal at `unknown` no contextual type), or
 * the value of a `const`, which holds the carrier (`patterns.ts` `carriedType`, T-P6-215): the uses of the name are judged.
 * Parentheses are looked through. Any other read (a return at the narrowed type, the value of a
 * `let`, an argument of a typed parameter, a numeric or string operand) is a value read. */
function inspectionOperand(ctx: LowerContext, node: Node): boolean {
  let site = node
  let parent = certain(() => ctx.adapter.parentOf(site))
  while (parent !== undefined && parent.kind === SyntaxKind.ParenthesizedExpression) {
    site = parent
    parent = certain(() => ctx.adapter.parentOf(site))
  }
  if (parent === undefined) return false
  if (parent.kind === SyntaxKind.TypeOfExpression) return true
  if (parent.kind === SyntaxKind.VariableDeclaration) return parent.parent !== undefined && bindingKind(parent.parent) === "const"
  if (parent.kind === SyntaxKind.BinaryExpression) {
    const view = parent as unknown as { operatorToken: { kind: SyntaxKind }; left: Node; right: Node }
    const operator = view.operatorToken.kind
    if (operator !== SyntaxKind.EqualsEqualsEqualsToken && operator !== SyntaxKind.ExclamationEqualsEqualsToken) return false
    const other = same(view.left, site) ? view.right : view.left
    const otherType = certain(() => ctx.adapter.typeAt(other))
    if (otherType === undefined) return false
    const facts = ctx.adapter.typeFacts(otherType)
    return facts.has("null") || facts.has("undefined")
  }
  if (landsAtUnknown(ctx, node)) return true
  if (!takesTheValue(parent, site)) return false
  const contextual = certain(() => ctx.adapter.contextualType(site))
  return contextual !== undefined && ctx.adapter.typeFacts(contextual).has("any")
}

/** The checker's facts of a primitive kind: a string, a number, a boolean, a bigint, a symbol, `null`, `undefined`, or a
 * literal or enum member of one of them. */
const PRIMITIVE_FACTS: readonly TypeFact[] = [
  "string", "number", "boolean", "bigint", "literal", "null", "undefined", "void", "enum", "esSymbol",
  "stringLike", "numberLike", "booleanLike", "bigintLike", "enumLike", "esSymbolLike", "templateLiteral", "stringMapping",
]

/** Is `type` a union whose every member is of a primitive kind (`string | number`, `"a" | "b"`, `boolean | undefined`)?
 * A union with an object member (`object | null`, `{} | null`, `Record<string, unknown> | null`) is not: it is still
 * the carrier, inspected again. An unanswered query is no union of kinds (the read keeps the carrier). */
function primitiveUnion(ctx: LowerContext, type: CheckerType): boolean {
  // The flag facts are decoded eagerly (no native round trip: only `tuple` / `array` are lazy), so they need no `certain`.
  if (!ctx.adapter.typeFacts(type).has("union")) return false
  const parts = certain(() => ctx.adapter.unionParts(type))
  if (parts === undefined || parts.length === 0) return false
  return parts.every((part) => {
    const facts = ctx.adapter.typeFacts(part)
    return PRIMITIVE_FACTS.some((fact) => facts.has(fact))
  })
}

/** TSL-E101 for a value read of an `unknown` local narrowed to a union of primitive kinds (`string | number`). */
function refuseUnionNarrowing(ctx: LowerContext, node: Node): Diagnostic {
  return refuseUnknownUse(ctx, {
    reason: "an `unknown` value read as a value where it is narrowed to a union of kinds (`string | number`, `\"a\" | \"b\"`): the carrier extracts one kind at a time, so a value read (a return, a binding, a typed argument or operand) is admitted only where the value is narrowed to one kind (a string, a number, a boolean, `null`, `undefined` or one literal); an inspection (`typeof`, `=== null` / `=== undefined`, `Array.isArray`, a pass to an `unknown` parameter) reads it at any narrowing",
    span: ctxSpan(ctx, node),
  })
}

/** TSL-E101 for a value read of an `unknown` local narrowed to an array of typed elements (`v is number[]`). */
function refuseTypedArrayNarrowing(ctx: LowerContext, node: Node): Diagnostic {
  return refuseUnknownUse(ctx, {
    reason: "an `unknown` value read where a type predicate narrowed it to an array of typed elements (`v is number[]`): the carrier's list holds `unknown` elements, so only the `any[]` of `Array.isArray` is admitted",
    span: ctxSpan(ctx, node),
  })
}

/** The declared (un-narrowed) type of the symbol an identifier names, when it
 * maps without a diagnostic. */
export function declaredTypeOf(ctx: LowerContext, node: Node, shorthand?: Node): TsirType | undefined {
  // At a shorthand property `{ x }` the symbol at the name is the PROPERTY, typed as the narrowed value: the local's
  // own symbol is the shorthand's value symbol.
  const symbol = certain(() => (shorthand === undefined ? ctx.adapter.symbolAt(node) : ctx.adapter.shorthandValueSymbol(shorthand)))
  return symbol === undefined ? undefined : declaredSymbolType(ctx, symbol, node)
}

/** The type a read `node` of a field (by its name or by a key of a union) or of an element is recorded at: the checker's (`typed`),
 * or, where the checker narrowed the place to a type with no TSIR shape, the type `declared` the place is declared at, without the
 * nils that are gone (T-P6-253), as for a name. The operand of a `!` is one too: its value is the operand's (`x!` on a
 * `T | undefined` is a `T & {}`). A type that holds `any`, what `Array.isArray` leaves of an `object`, is refused as an `any`
 * (ADR-EL-006 clause (d)). */
export function placeReadType(ctx: LowerContext, node: Node, typed: TypeAt, declared: TsirType | undefined): TsirType {
  if ("type" in typed || declared === undefined || typed.refusal.code === "TSL-E100") return deferredType(typed)
  return withoutLostNils(ctx, declared, typeAtHandle(ctx, node))
}

/** The type the read `obj.name` is declared at, by the record `obj` is of: the field's, with the `undefined` of an optional chain.
 * `undefined` where the variants of a union declare it at different types, and for an `unknown`, whose reads have a rule of their
 * own ({@link unknownReadType}). */
export function declaredFieldType(ctx: LowerContext, obj: TsirExpr, name: string, optionalChain: boolean): TsirType | undefined {
  if (isTypeDiagnostic(obj.type)) return undefined
  const fields = recordsOf(presentType(ctx, obj.type), declarations(ctx.types)).map((record) => allFields(record).find((field) => field.name === name))
  return agreedRead(fields.map((field) => (field === undefined ? undefined : fieldValueType(field))), optionalChain)
}

/** The type a read of one of several places is declared at ({@link declaredRead}), where all of them are declared at one type. */
export function agreedRead(places: readonly (TsirType | undefined)[], mayBeAbsent: boolean): TsirType | undefined {
  const [first] = places
  if (first === undefined || places.some((place) => place === undefined || typeKey(place) !== typeKey(first))) return undefined
  return declaredRead(first, mayBeAbsent)
}

/** The type the read `arr[index]` is declared at: a member of a tuple, an element of an array or a code unit of a text, which is
 * `undefined` out of range. `undefined` for any other receiver, and for an `unknown`. */
export function declaredElementType(ctx: LowerContext, arr: TsirExpr, index: TsirExpr, optionalChain: boolean): TsirType | undefined {
  if (isTypeDiagnostic(arr.type)) return undefined
  const receiver = presentType(ctx, arr.type)
  if (receiver.k === "tuple") {
    const member = index.k === "lit" && typeof index.value === "number" ? receiver.elems[index.value] : undefined
    return member === undefined ? undefined : declaredRead(member, optionalChain)
  }
  if (receiver.k === "array") return declaredRead(receiver.elem, true)
  return receiver.k === "str" ? declaredRead(receiver, true) : undefined
}

/** The type of a read of a place that holds `held`, or `undefined` where it may be absent; `undefined` for an `unknown`. */
export function declaredRead(held: TsirType, mayBeAbsent: boolean): TsirType | undefined {
  if (isUnknownType(optionPayload(held))) return undefined
  return mayBeAbsent ? orUndefined(held) : held
}

/** The type `declared` of a place, without each nil that no value of `narrowed`, the checker's type of a read of the place, is
 * (T-P6-253): the read of `string | undefined` where a predicate claims `string & { … }` is one of the present value, as where
 * it claims `string`, and a false claim is a model failure. */
export function withoutLostNils(ctx: LowerContext, declared: TsirType, narrowed: CheckerType): TsirType {
  // An option of an option (`T | undefined`, `T` bound to `string | undefined`) has no emission: the translator refuses the read.
  if (declared.k !== "option" || absentKinds(declared.some).size > 0) return declared
  const undef = declared.none !== "null" && admitsNil(ctx, narrowed, "undefined")
  const nul = declared.none !== "undef" && admitsNil(ctx, narrowed, "null")
  return undef || nul ? { ...declared, none: undef && nul ? "both" : undef ? "undef" : "null" } : declared.some
}

/** Can a value of the checker type `type` be `nil`? Asked of the whole type, whatever its kind: a value of a union is one of some
 * member, and a value of an intersection is one of every member, so `T & {}` and `string & { … }` hold no nil. A type parameter
 * holds what it is bound to in the instance being lowered. `never` (nothing is known of the value) and a form the checker left
 * unresolved may hold it. */
function admitsNil(ctx: LowerContext, type: CheckerType, nil: "undefined" | "null"): boolean {
  const { adapter } = ctx
  const whole = throughSubstitution(adapter, type)
  const facts = adapter.typeFacts(whole)
  if (facts.has("union")) return certain(() => adapter.unionParts(whole)).some((part) => admitsNil(ctx, part, nil))
  if (facts.has("intersection")) return certain(() => adapter.intersectionParts(whole)).every((part) => admitsNil(ctx, part, nil))
  if (facts.has("typeParameter")) {
    const symbol = certain(() => adapter.typeSymbol(whole))
    const bound = symbol === undefined ? undefined : ctx.types.typeBindings?.get(adapter.symbolId(symbol))
    return bound === undefined || absentKinds(bound).has(nil === "null" ? "null" : "undef")
  }
  return facts.has(nil) || NIL_UNDECIDED.some((fact) => facts.has(fact))
}

/** May the value of `receiver`, lowered to `obj`, whose member is read, be a nil that stops nothing? JavaScript throws at the member then. A link of an
 * optional chain (`a?.b` in `a?.b.c`) has the `undefined` of a cut chain in its type too, and there the member is not read at all: a link
 * counts by the `null` of its type, which no cut gives, and by the `undefined` of what the link itself reads or returns. */
export function absentAtRead(ctx: LowerContext, receiver: Node, obj: TsirExpr): boolean {
  const { adapter } = ctx
  const type = typeAtHandle(ctx, receiver)
  if (admitsNil(ctx, type, "null")) return true
  if (!admitsNil(ctx, type, "undefined") || !isChainLink(receiver)) return admitsNil(ctx, type, "undefined")
  const view = receiver as unknown as { readonly expression: Node }
  // `a?.b!` claims its value, and what is left is the cut.
  if (receiver.kind === SyntaxKind.NonNullExpression) return false
  if (receiver.kind === SyntaxKind.CallExpression) return resultMayBeUndefined(ctx, receiver, view.expression)
  // The checker gives an element access no symbol, and the model has the field or the member of the tuple that it reads.
  const read = obj.k === "field" ? declaredFieldType(ctx, obj.obj, obj.name, false) : obj.k === "index" && presentType(ctx, obj.arr.type).k === "tuple" ? declaredElementType(ctx, obj.arr, obj.index, false) : undefined
  // An element or a key of any number is absent where TypeScript is asked to say so.
  return read === undefined ? flagEvidence(ctx).indexReads : absentKinds(read).has("undef")
}

/** May what `call` returns be `undefined`, apart from the cut of the chain that it is a link of? The checker puts the cut into the result of
 * the call's own signature, and not into its parameters nor into the signatures of the callee. So the result is the one that the callee has,
 * and where that is a type parameter (`reduce<U>(f, init: U): U`) the type of the parameter that has it too. */
function resultMayBeUndefined(ctx: LowerContext, call: Node, callee: Node): boolean {
  const { adapter } = ctx
  const own = certain(() => adapter.resolvedSignature(call))
  const called = certain(() => adapter.nonNullable(typeAtHandle(ctx, callee)))
  if (own === undefined || called === undefined) return true
  const written = certain(() => adapter.declaredSignature(own))
  if (written === undefined) return true
  const given = certain(() => adapter.signatureShape(own).parameters)
  const count = certain(() => ((shape) => [shape.parameters.length, shape.typeParameters.length] as const)(adapter.signatureShape(written)))
  // The signature of a call in a chain is one of its own, so the overload is known by its numbers. Where two have the same, both count.
  // Each part of a signature is a question to the checker, so all are read inside of `certain`.
  const overloads = certain(() => adapter.callSignatures(called)).map((signature) => certain(() => (({ parameters, typeParameters, returnType }) => ({ parameters, returnType, typeParameters }))(adapter.signatureShape(signature))))
  const taken = overloads.filter(({ parameters, typeParameters }) => parameters.length === count[0] && typeParameters.length === count[1])
  return taken.length === 0 || taken.some(({ parameters, returnType }) => {
    if (returnType === undefined) return true
    const at = adapter.typeFacts(returnType).has("typeParameter") ? parameters.findIndex((parameter) => certain(() => adapter.typeOfSymbol(parameter)) === returnType) : -1
    const type = at < 0 || given[at] === undefined ? returnType : certain(() => adapter.typeOfSymbol(given[at]!))
    return type === undefined || admitsNil(ctx, type, "undefined")
  })
}

/** The facts of a type that does not say whether a value of it is a nil. An error type has the `any` fact too. */
const NIL_UNDECIDED: readonly TypeFact[] = ["void", "any", "unknown", "never", "indexedAccess", "conditional"]

/** The type `symbol` is declared at, mapped at `node`; `undefined` where it has no TSIR shape. */
export function declaredSymbolType(ctx: LowerContext, symbol: SymbolRef, node: Node): TsirType | undefined {
  const declared = certain(() => ctx.adapter.typeOfSymbol(symbol))
  if (declared === undefined) return undefined
  const mapped = mapType(ctx.types, declared, node, 0)
  return isTypeDiagnostic(mapped) ? undefined : mapped
}
