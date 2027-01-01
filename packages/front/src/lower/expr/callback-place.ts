import { pushAll } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { isEsLibraryPath } from "../../origin.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node, SignatureRef, SymbolRef } from "../../tsapi.ts"
import { mapType } from "../../types.ts"
import type { CheckerType } from "../../types.ts"
import { unionMembers } from "../../types/substitution.ts"
import { findEmbeddedDiagnostic } from "../../types/codes.ts"
import type { LowerContext } from "../context.ts"
import { staticPropertyKey } from "../../literal-text.ts"
import { arrayElementType, suppliedElementType } from "./checker-types.ts"
import { typeAt } from "./lowered.ts"
import { OBJECT_LITERAL_EXPRESSION, PROPERTY_ASSIGNMENT, childOf, isArgument, isOptionalChainCall, useOf } from "./syntax.ts"
import { same } from "../syntax-shape.ts"

/* What the position of a call demands of the result of its callback (T-P6-334). `qs.map((q) => ({ ...q, kids: [] }))` at a
 * `readonly F[]` builds a list of `F`: the checker infers the element from the callback, `{ n: number; kids: never[] }`, and gives that
 * back as the contextual type of the literal, which has no TSIR type. The program is typed as `qs.map<F>(…)` is, for the
 * element occurs in the result of the call alone. */

/** The place of a value: the type it demands, and, where a callback may give one element or a list of them (`U | readonly U[]` of
 * `flatMap`), the list. */
interface Place {
  readonly own: CheckerType
  readonly list?: CheckerType
}

/** What the place of a `Match` demands of the result of each arm (`adapters/effect-match.ts`): the checker infers each from the arm itself. */
const ARMS = new WeakMap<Node, CheckerType>()

/** The arm `fn` gives its result to a place of type `type`. */
export const placeArm = (fn: Node, type: CheckerType): void => void ARMS.set(fn, type)

const PLACES = new WeakMap<LowerContext, Map<Node, Place | undefined>>()

/** The type demanded of `node` by the place of the call whose callback gives it, or a part of it, back; `undefined` for any other
 * expression, and where the call has a type of its own. */
export function demandedOfCallback(ctx: LowerContext, node: Node, placeOf: (call: Node) => CheckerType | undefined): CheckerType | undefined {
  const place = placeBelowCall(ctx, node, placeOf)
  if (place?.list === undefined) return place?.own
  if (node.kind === OBJECT_LITERAL_EXPRESSION) return place.own
  return node.kind === SyntaxKind.ArrayLiteralExpression && elementOf(ctx, place.own) === undefined ? place.list : undefined
}

/** What the type parameter of the callee that the result of the callback `args[index]` fixes stands for, by the place of the call
 * ({@link demandedOfCallback}); `undefined` where the checker's own inference is what the call is typed by. */
export function fixedByItsPlace(ctx: LowerContext, call: Node, index: number, placeOf: (call: Node) => CheckerType | undefined): { readonly parameter: CheckerType; readonly type: CheckerType } | undefined {
  const demanded = demandedResult(ctx, call, (call as unknown as { readonly arguments: readonly Node[] }).arguments, index, placeOf)
  return demanded === undefined ? undefined : { parameter: demanded.fixed, type: demanded.place.own }
}

/** The type of a call whose callback's result has the type its place demands ({@link demandedOfCallback}); `undefined` for any other. */
export function callAtItsPlace(ctx: LowerContext, call: Node, placeOf: (call: Node) => CheckerType | undefined): TsirType | undefined {
  const args = (call as unknown as { readonly arguments?: readonly Node[] }).arguments ?? []
  for (let i = 0; i < args.length; i++) {
    const demanded = demandedResult(ctx, call, args, i, placeOf)
    if (demanded === undefined) continue
    const mapped = mapType(ctx.types, demanded.place.own, call, 0)
    if (findEmbeddedDiagnostic(mapped) !== undefined) return undefined
    const given: TsirType = demanded.lists ? { k: "array", elem: mapped as TsirType, readonly: false } : (mapped as TsirType)
    return isOptionalChainCall(call) && given.k !== "option" ? { k: "option", some: given, none: "undef" } : given
  }
  return undefined
}

function placeBelowCall(ctx: LowerContext, node: Node, placeOf: (call: Node) => CheckerType | undefined): Place | undefined {
  const known = PLACES.get(ctx) ?? new Map<Node, Place | undefined>()
  PLACES.set(ctx, known)
  if (known.has(node)) return known.get(node)
  const place = findPlace(ctx, node, placeOf)
  known.set(node, place)
  return place
}

function findPlace(ctx: LowerContext, node: Node, placeOf: (call: Node) => CheckerType | undefined): Place | undefined {
  const parent = certain(() => ctx.adapter.parentOf(node))
  const around = (holder: Node): Place | undefined => placeBelowCall(ctx, holder, placeOf)
  switch (parent?.kind) {
    case SyntaxKind.ParenthesizedExpression:
      return around(parent)
    case SyntaxKind.ConditionalExpression:
      return same((parent as unknown as { readonly condition: Node }).condition, node) ? undefined : around(parent)
    case SyntaxKind.BinaryExpression: {
      const { left, operatorToken } = parent as unknown as { readonly left: Node; readonly operatorToken: { readonly kind: SyntaxKind } }
      const { kind } = operatorToken
      const gives = kind === SyntaxKind.BarBarToken || kind === SyntaxKind.QuestionQuestionToken || (kind === SyntaxKind.AmpersandAmpersandToken && !same(left, node))
      return gives ? around(parent) : undefined
    }
    case PROPERTY_ASSIGNMENT: {
      const literal = parent.parent
      const holder = literal === undefined ? undefined : demandedOfCallback(ctx, literal, placeOf)
      const key = holder === undefined ? undefined : staticPropertyKey(ctx.sf, (parent as unknown as { readonly name: Node }).name)
      const own = key === undefined ? undefined : propertyOf(ctx, holder!, key)
      return own === undefined ? undefined : { own }
    }
    case SyntaxKind.ArrayLiteralExpression: {
      const holder = demandedOfCallback(ctx, parent, placeOf)
      const own = holder === undefined ? undefined : itemOf(ctx, holder, (parent as unknown as { readonly elements: readonly Node[] }).elements, node)
      return own === undefined ? undefined : { own }
    }
    // What an object literal spreads gives fields of that literal.
    case SyntaxKind.SpreadAssignment: {
      const own = parent.parent === undefined ? undefined : demandedOfCallback(ctx, parent.parent, placeOf)
      return own === undefined ? undefined : { own }
    }
    case SyntaxKind.SpreadElement: {
      const own = spreadPlace(ctx, parent, placeOf)
      return own === undefined ? undefined : { own }
    }
    case SyntaxKind.ArrowFunction:
    case SyntaxKind.ReturnStatement: {
      const fn = parent.kind === SyntaxKind.ArrowFunction ? parent : functionAround(ctx, parent)
      const arm = fn === undefined ? undefined : ARMS.get(fn)
      if (arm !== undefined) return { own: arm }
      return fn === undefined ? undefined : resultOfCallback(ctx, fn, placeOf)
    }
    default:
      return undefined
  }
}

/** What a spread adds its elements to, which is what the place demands of its operand (T-P6-426): the list literal around it, or the
 * list that the last parameter packs of the arguments of a call. A call that gives a spread to another parameter is refused
 * (`arguments.ts`). */
function spreadPlace(ctx: LowerContext, spread: Node, placeOf: (node: Node) => CheckerType | undefined): CheckerType | undefined {
  const holder = certain(() => ctx.adapter.parentOf(spread))
  if (holder?.kind === SyntaxKind.ArrayLiteralExpression) {
    // A place may be optional, and the literal there is a list all the same.
    const place = placeOf(holder)
    return place === undefined ? undefined : certain(() => ctx.adapter.nonNullable(place))
  }
  const signature = holder === undefined ? undefined : certain(() => ctx.adapter.resolvedSignature(holder))
  const shape = signature === undefined ? undefined : ctx.adapter.signatureShape(signature)
  const rest = shape === undefined ? undefined : certain(() => shape.parameters).at(-1)
  return rest === undefined ? undefined : certain(() => ctx.adapter.typeOfSymbol(rest))
}

/** What the function `fn` has to give back, when it is the callback of such a call. */
function resultOfCallback(ctx: LowerContext, fn: Node, placeOf: (call: Node) => CheckerType | undefined): Place | undefined {
  const { site, parent: call } = useOf(ctx, fn)
  if (call === undefined || !isArgument(call, site) || call.kind !== SyntaxKind.CallExpression) return undefined
  const args = (call as unknown as { readonly arguments: readonly Node[] }).arguments
  return demandedResult(ctx, call, args, args.findIndex((arg) => same(arg, site)), placeOf)?.place
}

/** The one type that the place of the call demands of all the callback `fn` gives back ({@link demandedOfCallback}); `undefined` where it
 * may be an element or a list of them. */
export function resultAtItsPlace(ctx: LowerContext, fn: Node, placeOf: (call: Node) => CheckerType | undefined): TsirType | undefined {
  const place = resultOfCallback(ctx, fn, placeOf)
  const mapped = place === undefined || place.list !== undefined ? undefined : mapType(ctx.types, place.own, fn, 0)
  return mapped === undefined || findEmbeddedDiagnostic(mapped) !== undefined ? undefined : (mapped as TsirType)
}

/** The function a `return` leaves, when it is an expression. */
function functionAround(ctx: LowerContext, node: Node): Node | undefined {
  for (let at = certain(() => ctx.adapter.parentOf(node)); at !== undefined; at = certain(() => ctx.adapter.parentOf(at!))) {
    if (at.kind === SyntaxKind.ArrowFunction || at.kind === SyntaxKind.FunctionExpression) return at
    if (at.kind === SyntaxKind.FunctionDeclaration || at.kind === SyntaxKind.MethodDeclaration || at.kind === SyntaxKind.GetAccessor || at.kind === SyntaxKind.SetAccessor) return undefined
  }
  return undefined
}

/** What the argument `index` of `call`, a function written there with no result type, has to give back, when the type parameter of the
 * callee that its result fixes is fixed by nothing else: what the place of the call has where the result of the callee has it.
 * `lists`: the call gives a list of it. `undefined` where the checker's own type of the call has a TSIR type. */
function demandedResult(ctx: LowerContext, call: Node, args: readonly Node[], index: number, placeOf: (call: Node) => CheckerType | undefined): { readonly place: Place; readonly lists: boolean; readonly fixed: CheckerType } | undefined {
  const { adapter } = ctx
  if (!isWrittenFunction(args[index]) || "type" in typeAt(ctx, call)) return undefined
  const resolved = certain(() => adapter.resolvedSignature(call))
  const declared = resolved === undefined ? undefined : certain(() => adapter.declaredSignature(resolved))
  const parameter = declared === undefined ? undefined : certain(() => adapter.parameterType(declared, index))
  const callback = parameter === undefined ? undefined : certain(() => adapter.nonNullable(parameter))
  const signatures = callback === undefined ? [] : certain(() => adapter.callSignatures(callback))
  if (declared === undefined || signatures.length !== 1) return undefined
  const shape = adapter.signatureShape(declared)
  const given = certain(() => adapter.signatureShape(signatures[0]!).returnType)
  // The signature the checker resolves in an optional chain, `fs?.map(…)`, has the `undefined` of the chain in its result.
  const result = certain(() => (shape.returnType === undefined || !isOptionalChainCall(call) ? shape.returnType : adapter.nonNullable(shape.returnType)))
  if (given === undefined || result === undefined) return undefined
  const element = arrayElementType(ctx, result)
  const fixed = certain(() => shape.typeParameters).find((own) => adapter.typeId(own) === adapter.typeId(element ?? result))
  if (fixed === undefined) return undefined
  const elsewhere = args.some((_, i) => i !== index && mentions(ctx, certain(() => adapter.parameterType(declared, i)), fixed))
  // A callback that gives an `any` back has no result that is only too narrow: the call is refused for the `any`.
  const inferred = inferredFor(ctx, call, resolved!, fixed)
  if (inferred !== undefined && adapter.typeFacts(inferred).has("any")) return undefined
  const isFixed = (type: CheckerType): boolean => adapter.typeId(type) === adapter.typeId(fixed)
  const members = unionMembers(adapter, given)
  const mayList = members.some((member) => !isFixed(member))
  if (elsewhere || !members.every((member) => isFixed(member) || isFixed(suppliedElementType(ctx, member) ?? member))) return undefined
  const place = placeOf(call)
  const present = place === undefined ? undefined : certain(() => adapter.nonNullable(place))
  const own = present === undefined || element === undefined ? present : elementOf(ctx, present)
  return own === undefined ? undefined : { place: { own, ...(mayList ? { list: present! } : {}) }, lists: element !== undefined, fixed }
}

const mentions = (ctx: LowerContext, type: CheckerType | undefined, parameter: CheckerType): boolean => type !== undefined && certain(() => ctx.adapter.mentionsTypeParameter(type, [parameter])) !== false

/** What the checker infers for the type parameter `fixed` of the callee. */
const inferredFor = (ctx: LowerContext, call: Node, resolved: SignatureRef, fixed: CheckerType): CheckerType | undefined =>
  certain(() => ctx.adapter.typeArgumentsOf(resolved, call)).find(({ parameter }) => ctx.adapter.typeId(parameter) === ctx.adapter.typeId(fixed))?.argument

/** The checker's own type of what the callback `args[index]` gives back, when the place of the call decides another ({@link demandedOfCallback})
 * and an `any` is anywhere in it: where the call is refused, that is why. */
export function anyGivenBack(ctx: LowerContext, call: Node, index: number, placeOf: (call: Node) => CheckerType | undefined): CheckerType | undefined {
  const placed = fixedByItsPlace(ctx, call, index, placeOf)
  const inferred = placed === undefined ? undefined : inferredFor(ctx, call, certain(() => ctx.adapter.resolvedSignature(call))!, placed.parameter)
  return inferred !== undefined && holdsAny(ctx, inferred) ? inferred : undefined
}

/** The most types that {@link holdsAny} looks through: a generic type can hold a larger one of its own without end. */
const MOST_TYPES = 500

/** Is an `any` anywhere in a value of `type` (T-P6-487)? Of a type of the library that is in its type arguments: its own members have some. */
function holdsAny(ctx: LowerContext, type: CheckerType): boolean {
  const { adapter } = ctx
  const seen = new Set<number>()
  const open = [type]
  for (let at = open.pop(); at !== undefined && seen.size < MOST_TYPES; at = open.pop()) {
    const own = at
    if (seen.has(adapter.typeId(own))) continue
    seen.add(adapter.typeId(own))
    const facts = adapter.typeFacts(own)
    if (facts.has("any")) return true
    if (facts.has("union")) pushAll(open, certain(() => adapter.unionParts(own)))
    else if (facts.has("intersection")) pushAll(open, certain(() => adapter.intersectionParts(own)))
    else if (facts.has("object")) pushAll(open, partsOf(ctx, own))
  }
  return false
}

/** A method of a class belongs to the class, and is no field of the value. */
const isOfClass = (ctx: LowerContext, member: SymbolRef): boolean =>
  ctx.adapter.symbolFacts(member).has("method") && certain(() => ctx.adapter.primaryDeclaration(member))?.parent?.kind === SyntaxKind.ClassDeclaration

/** The types of what an object of `type` holds and of what its functions take and give. */
function partsOf(ctx: LowerContext, type: CheckerType): readonly CheckerType[] {
  const { adapter } = ctx
  const given = certain(() => adapter.typeArguments(type)) ?? []
  const symbol = certain(() => adapter.typeSymbol(type))
  if (symbol !== undefined && !adapter.typeFacts(type).has("mapped") && adapter.declarationPaths(symbol).some(isEsLibraryPath)) return given
  const shapes = certain(() => adapter.callSignatures(type)).map((signature) => adapter.signatureShape(signature))
  return [
    ...given,
    ...certain(() => adapter.properties(type)).filter((property) => !isOfClass(ctx, property)).map((property) => certain(() => adapter.typeOfSymbol(property))),
    ...certain(() => adapter.indexInfos(type)).map(({ value }) => value),
    ...shapes.flatMap((shape) => [certain(() => shape.returnType), ...certain(() => shape.parameters).map((parameter) => certain(() => adapter.typeOfSymbol(parameter)))]),
  ].filter((part) => part !== undefined)
}

/** A function written in place. */
function isWrittenFunction(node: Node | undefined): boolean {
  if (node?.kind === SyntaxKind.ParenthesizedExpression) return isWrittenFunction(childOf(node, 0))
  return node?.kind === SyntaxKind.ArrowFunction || node?.kind === SyntaxKind.FunctionExpression
}

/** The one element that a value of `type` gives, whichever member of a union it is. */
function elementOf(ctx: LowerContext, type: CheckerType): CheckerType | undefined {
  const elements = unionMembers(ctx.adapter, type).flatMap((member) => arrayElementType(ctx, member) ?? suppliedElementType(ctx, member) ?? [])
  return elements.length === 1 ? elements[0] : undefined
}

/** The type of `node`, an item of the literal of `items`, where a list or a tuple of `type` is demanded. */
function itemOf(ctx: LowerContext, type: CheckerType, items: readonly Node[], node: Node): CheckerType | undefined {
  const present = certain(() => ctx.adapter.nonNullable(type))
  const tuple = present === undefined || !certain(() => ctx.adapter.typeFacts(present).has("tuple")) ? undefined : certain(() => ctx.adapter.tupleElements(present))
  if (tuple === undefined) return elementOf(ctx, type)
  const at = items.findIndex((item) => same(item, node))
  return items.slice(0, at).some((item) => item.kind === SyntaxKind.SpreadElement) ? undefined : tuple[at]?.type
}

/** The type of the property `key` where a value of `type` is demanded: that of the one present member. */
function propertyOf(ctx: LowerContext, type: CheckerType, key: string): CheckerType | undefined {
  const present = certain(() => ctx.adapter.nonNullable(type))
  if (present === undefined) return undefined
  const types = unionMembers(ctx.adapter, present).flatMap((member) => {
    const property = certain(() => ctx.adapter.properties(member)).find((each) => ctx.adapter.symbolName(each) === key)
    return property === undefined ? [] : [certain(() => ctx.adapter.typeOfSymbol(property))]
  })
  const [first, ...others] = types
  return first !== undefined && others.every((other) => other !== undefined && ctx.adapter.typeId(other) === ctx.adapter.typeId(first)) ? first : undefined
}
