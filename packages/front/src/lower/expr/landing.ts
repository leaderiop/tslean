import { UNKNOWN_TYPE, stmtParts, typeKey } from "@ts-lean/tsir"
import type { ArrayItem, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { mapType } from "../../types.ts"
import type { CheckerType } from "../../types.ts"
import { staticPropertyKey } from "../../literal-text.ts"
import { unionMembers } from "../../types/substitution.ts"
import { findEmbeddedDiagnostic } from "../../types/codes.ts"
import type { LowerContext } from "../context.ts"
import { arrayElementType, indexSignaturesOf, propertyType, suppliedElementType } from "./checker-types.ts"
import { resultAtItsPlace } from "./callback-place.ts"
import { checkerContextualType, contextualType, demandingSite, isConstAssertion, isDiscarded } from "./demanded-type.ts"
import { OBJECT_LITERAL_EXPRESSION, PROPERTY_ASSIGNMENT, contextualTypeIsTheRead, holderOf, isArgument, isAssertion, isAssignment, isPartOfValue, takesTheValue, useOf } from "./syntax.ts"
import { UNKNOWN_LIST_TYPE, presentType } from "./type-facts.ts"
import { same } from "../syntax-shape.ts"

/* Values that land at an `unknown` place, or at the type their position demands (T-P6-204). */

/** Does the value of `node` land at a place of type `unknown` (T-P6-204)? */
export const landsAtUnknown = (ctx: LowerContext, node: Node): boolean => unknownPlaceOf(ctx, node) !== undefined

/** The value whose place makes the place of `node` one of type `unknown`: `node`, when the checker's context gives its position that
 * type and the position takes the value as it is ({@link takesTheValue}), or the literal or conditional around it that lands at such
 * a place. A member of a literal at an `unknown` place is itself at one (T-P6-218), where the checker, which gives a member of
 * `unknown` no contextual type, says nothing. `undefined` when `node` lands at no `unknown` place. */
export function unknownPlaceOf(ctx: LowerContext, node: Node): Node | undefined {
  const { site, parent } = valueUseOf(ctx, node)
  const holder = holderOf(parent, site)
  const around = holder === undefined ? undefined : (unknownPlaceOf(ctx, holder) ?? (holder.kind === SyntaxKind.ArrayLiteralExpression ? unknownListPlaceOf(ctx, holder) : undefined))
  if (around !== undefined) return around
  if (!takesTheValue(parent, site)) return undefined
  const contextual = checkerContextualType(ctx, site)
  return contextual !== undefined && ctx.adapter.typeFacts(contextual).has("unknown") ? site : undefined
}

/** {@link unknownPlaceOf} for a list of `unknown` values: the place of a list whose elements each land at an `unknown` place. A list
 * spread into a literal, or into the arguments of a rest parameter, lands where its elements do. */
function unknownListPlaceOf(ctx: LowerContext, node: Node): Node | undefined {
  const { site, parent } = valueUseOf(ctx, node)
  if (parent?.kind === SyntaxKind.SpreadElement) return unknownPlaceOf(ctx, parent)
  const around = parent?.kind === SyntaxKind.ConditionalExpression && holderOf(parent, site) !== undefined ? unknownListPlaceOf(ctx, parent) : undefined
  if (around !== undefined) return around
  if (!takesTheValue(parent, site)) return undefined
  const contextual = checkerContextualType(ctx, site)
  const present = contextual === undefined ? [] : unionMembers(ctx.adapter, contextual).filter((part) => !ctx.adapter.typeFacts(part).has("undefined") && !ctx.adapter.typeFacts(part).has("null"))
  const element = present.length === 1 ? arrayElementType(ctx, present[0]!) : undefined
  return element !== undefined && ctx.adapter.typeFacts(element).has("unknown") ? site : undefined
}

/** The use of the value of `node`, the parentheses, the `satisfies` and the `as const` around it looked through: each gives the
 * value as it is, and only checks or types it. */
function valueUseOf(ctx: LowerContext, node: Node): { readonly site: Node; readonly parent: Node | undefined } {
  let use = useOf(ctx, node)
  while (use.parent !== undefined && (use.parent.kind === SyntaxKind.SatisfiesExpression || isConstAssertion(ctx, use.parent))) use = useOf(ctx, use.parent)
  return use
}

/** Is `place`, the place of a literal ({@link unknownPlaceOf}), the one it lands at? Not where the value that holds it keeps the type the
 * checker gives it: `const o = { a: { k: 1 } } satisfies { a: unknown }` is typed `{ a: { k: number } }`. */
export const landsThere = (ctx: LowerContext, place: Node | undefined): boolean => place !== undefined && demandingSite(ctx, place) !== undefined

/** Does the value of `node` land at a place of type `unknown` ({@link landsAtUnknown}, or an assignment to one), with no
 * expression around it read at the type the checker makes from it (T-P6-217)? Such a place is never narrowed by what is
 * stored in it, and each literal, conditional and function that holds the value on its way there is lowered at the type of the
 * place ({@link LANDED}). The checker's own type of the holder is read below a `satisfies` or an `as const`
 * ({@link demandingSite}), and by what reads the value of an assignment, `(o = { v: xs[0] }).v`. */
export function landsUnread(ctx: LowerContext, node: Node): boolean {
  const { site, parent } = useOf(ctx, node)
  const contextual = isAssignment(parent) ? checkerContextualType(ctx, site) : undefined
  if (!landsAtUnknown(ctx, node) && !(contextual !== undefined && ctx.adapter.typeFacts(contextual).has("unknown"))) return false
  if (demandingSite(ctx, node) === undefined) return false
  for (let at = node, holder: Node | undefined = node.parent; holder !== undefined; at = holder, holder = holder.parent) {
    if (isAssignment(holder)) return isDiscarded(ctx, holder)
    // The function that returns it, as in `demandingSite`.
    while (holder !== undefined && at.kind === SyntaxKind.ReturnStatement && holder.kind !== SyntaxKind.ArrowFunction && holder.kind !== SyntaxKind.FunctionExpression) holder = holder.parent
    if (holder === undefined || (holder.kind !== SyntaxKind.ReturnStatement && !isPartOfValue(holder))) return true
  }
  return true
}

/** Does the value of `node`, an item of a literal or an arm of a conditional, land at a place typed `T | undefined` that stays one
 * (T-P6-269)? What holds the value on its way there is lowered at the type of the place ({@link LANDED}), and two things could still
 * read the checker's own type of it, which has no `undefined`. A name declared at a union is narrowed by what is stored in it: so a
 * literal is not taken at a union of which a member says that the value is there ({@link staysAbsentIn}), nor a conditional alone at
 * an assignment or a module constant. At a declaration inside a function each use of the name is judged (`absentElementType`). And a
 * pattern reads the literal beside it, `const { v }: B = { v: xs[0] }`. */
export function landsAbsent(ctx: LowerContext, node: Node): boolean {
  if (demandingSite(ctx, node) === undefined) return false
  let held = false
  for (let at = node; ; ) {
    const { site, parent } = valueUseOf(ctx, at)
    const holder = holderOf(parent, site)
    if (holder !== undefined) {
      if (isUndecided(ctx, holder)) return false
      if (!held && holder.kind !== SyntaxKind.ConditionalExpression) {
        if (!staysAbsentIn(ctx, holder, parent!, site)) return false
        held = true
      }
      at = holder
      continue
    }
    if (at === node || parent === undefined) return false
    if (isAssertion(parent)) return true
    if (parent.kind === SyntaxKind.VariableDeclaration) {
      const { name } = parent as unknown as { readonly name: Node }
      return name.kind === SyntaxKind.Identifier && (held || parent.parent?.parent?.parent?.kind !== SyntaxKind.SourceFile)
    }
    if (isAssignment(parent)) return held && !isLiteral((parent as unknown as { readonly left: Node }).left) && isDiscarded(ctx, parent)
    if (!contextualTypeIsTheRead(parent, site)) return false
    // A function without a result type is itself a value typed by what it returns.
    const written = isArgument(parent, site) ? undefined : functionOf(parent)
    if (written === undefined || !isPartOfValue(written)) return true
    held = true
    at = written
  }
}

const isLiteral = (node: Node): boolean => node.kind === SyntaxKind.ArrayLiteralExpression || node.kind === OBJECT_LITERAL_EXPRESSION

/** The function that the `return` or the body at `node` gives a result. */
function functionOf(node: Node): Node | undefined {
  let at: Node | undefined = node
  while (at !== undefined && !FUNCTIONS.has(at.kind)) at = at.parent
  return at
}

const FUNCTIONS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ArrowFunction, SyntaxKind.FunctionExpression, SyntaxKind.FunctionDeclaration, SyntaxKind.MethodDeclaration, SyntaxKind.GetAccessor, SyntaxKind.SetAccessor, SyntaxKind.Constructor])

/** The type of the property `key` of a value of type `place`. */
function typeInPlace(ctx: LowerContext, place: CheckerType, key: string): CheckerType | undefined {
  const property = certain(() => ctx.adapter.properties(place)).find((each) => ctx.adapter.symbolName(each) === key)
  return property === undefined ? indexSignaturesOf(ctx, place)[0]?.value : propertyType(ctx, property)
}

const staticKeyOf = (ctx: LowerContext, property: Node): string | undefined => {
  const { name } = property as unknown as { readonly name?: Node }
  return name === undefined ? undefined : staticPropertyKey(ctx.sf, name)
}

/** Does each property of `literal` fit the member `place` of a union? */
function fitsPlace(ctx: LowerContext, literal: Node, place: CheckerType): boolean {
  return (literal as unknown as { readonly properties: readonly Node[] }).properties.every((property) => {
    const key = staticKeyOf(ctx, property)
    const wanted = key === undefined ? undefined : typeInPlace(ctx, place, key)
    const value = property.kind === PROPERTY_ASSIGNMENT ? (property as unknown as { readonly initializer: Node }).initializer : undefined
    const given = value === undefined ? undefined : certain(() => ctx.adapter.typeAt(value))
    return wanted === undefined || given === undefined || certain(() => ctx.adapter.isAssignable(given, wanted)) !== false
  })
}

/** Is `holder` a literal at a union that fits none of its members as it stands? Its tag is then typed by a union itself
 * (`{ ok: b, v: xs[0] }`): the checker accepts it by taking the tag apart, and the literal is lowered at its own type. */
function isUndecided(ctx: LowerContext, holder: Node): boolean {
  if (holder.kind !== OBJECT_LITERAL_EXPRESSION) return false
  const context = checkerContextualType(ctx, holder)
  const places = context === undefined ? [] : unionMembers(ctx.adapter, context)
  return places.length > 1 && !places.some((place) => fitsPlace(ctx, holder, place))
}

/** Does each type that the literal `holder` can be of, by its position, take `undefined` where `site` is, its item or the value of its
 * property `member`? A union is narrowed to those of its members that the literal is assignable to, as the checker types it: one that
 * another property of the literal does not fit (`kind: "a"`) is none. */
function staysAbsentIn(ctx: LowerContext, holder: Node, member: Node, site: Node): boolean {
  const context = checkerContextualType(ctx, holder)
  const places = context === undefined ? [] : unionMembers(ctx.adapter, context)
  const takes = (type: CheckerType | undefined): boolean => type !== undefined && (ctx.adapter.typeFacts(type).has("unknown") || certain(() => ctx.adapter.admitsUndefined(type)) === true)
  if (holder.kind === SyntaxKind.ArrayLiteralExpression) {
    const { elements } = holder as unknown as { readonly elements: readonly Node[] }
    const index = elements.findIndex((element) => same(element, site))
    const moved = elements.slice(0, index).some((element) => element.kind === SyntaxKind.SpreadElement)
    return places.every((place) => {
      const tuple = certain(() => ctx.adapter.typeFacts(place).has("tuple")) === true ? certain(() => ctx.adapter.tupleElements(place)) : undefined
      if (tuple !== undefined) return moved ? tuple.every((element) => takes(element.type)) : takes(tuple[index]?.type)
      const element = arrayElementType(ctx, place) ?? suppliedElementType(ctx, place)
      return element === undefined || takes(element)
    })
  }
  const key = staticKeyOf(ctx, member)
  if (key === undefined) return false
  return places.every((place) => {
    const type = typeInPlace(ctx, place, key)
    return type === undefined || takes(type) || !fitsPlace(ctx, holder, place)
  })
}

/** The expressions lowered at the type their position demands, not at the checker's own type of them (T-P6-185): an object
 * literal that is a map, an empty list and a record the checker gives no type ({@link literalRecordType}, T-P6-263), a read of
 * an `unknown` value at an `unknown` place ({@link atUnknownPlace}), and each literal, conditional or function that holds one. The checker types the holder by the literal's own type (`{ m: { k: n } }` at a
 * `Holder` is `{ m: { k: number } }`), in which the map has no place. */
export const LANDED = new WeakSet<TsirExpr>()

export const holdsLanded = (parts: readonly TsirExpr[]): boolean => parts.some((part) => LANDED.has(part))

/** `expr`, noted as landed when `lands`. */
export function landsIf(lands: boolean, expr: TsirExpr): TsirExpr {
  if (lands) LANDED.add(expr)
  return expr
}

/** The type the position of `node` demands, when a part of it is landed ({@link LANDED}); else `undefined`. */
export function landedType(ctx: LowerContext, node: Node, parts: readonly TsirExpr[]): TsirType | undefined {
  const demanded = !holdsLanded(parts) ? undefined : landsAtUnknown(ctx, node) ? UNKNOWN_TYPE : unknownListPlaceOf(ctx, node) !== undefined ? UNKNOWN_LIST_TYPE : demandedWithNils(ctx, node)
  return demanded === undefined || findEmbeddedDiagnostic(demanded) !== undefined ? undefined : demanded
}

/** The type the position of `node` demands, with the nils that the checker gives the value itself: of those that a `||` or a `??` around it
 * replaces, the contextual type, that of the whole, says nothing: `(o && { ...o, kids: [] }) ?? f` at an `F` (T-P6-334). */
function demandedWithNils(ctx: LowerContext, node: Node): TsirType | undefined {
  const demanded = contextualType(ctx, node)
  const own = certain(() => ctx.adapter.typeAt(node))
  if (demanded === undefined || own === undefined) return demanded
  const facts = unionMembers(ctx.adapter, own).map((member) => ctx.adapter.typeFacts(member))
  const given = demanded.k === "option" ? demanded.none : undefined
  const undef = given === "undef" || given === "both" || facts.some((fact) => fact.has("undefined"))
  const nil = given === "null" || given === "both" || facts.some((fact) => fact.has("null"))
  if (!undef && !nil) return demanded
  return { k: "option", some: demanded.k === "option" ? demanded.some : demanded, none: undef && nil ? "both" : undef ? "undef" : "null" }
}

/** The list an array literal is where its position takes anything that gives elements (`Iterable<readonly [K, V]>` of `new Map`, `T |
 * ConcatArray<T>` of `concat`), which has no TSIR type: one of the elements the position names (T-P6-386). */
export function iterableListType(ctx: LowerContext, node: Node): TsirType | undefined {
  const context = checkerContextualType(ctx, node)
  const elems = context === undefined ? [] : unionMembers(ctx.adapter, context).flatMap((member) => suppliedElementType(ctx, member) ?? [])
  const mapped = elems.length === 1 ? mapType(ctx.types, elems[0]!, node, 0) : undefined
  return mapped === undefined || findEmbeddedDiagnostic(mapped) !== undefined ? undefined : { k: "array", elem: mapped as TsirType, readonly: true }
}

/** The type of an array literal that holds a landed value: the list, or the tuple of its length, its position demands. */
export function landedListType(ctx: LowerContext, node: Node, items: readonly ArrayItem[]): TsirType | undefined {
  const values = items.map((item) => item.value)
  const demanded = landedType(ctx, node, values) ?? (holdsLanded(values) ? iterableListType(ctx, node) : undefined)
  const present = demanded === undefined ? undefined : presentType(ctx, demanded)
  return present?.k === "array" || (present?.k === "tuple" && present.elems.length === items.length) ? present : undefined
}

/** The list of `unknown` values the array literal `node` is, where it lands at an `unknown` place or at a list of them: each item is
 * converted to the carrier where it stands. The checker's own type of the literal is the union of its items' kinds. */
export function unknownListType(ctx: LowerContext, node: Node): TsirType | undefined {
  return landsThere(ctx, unknownPlaceOf(ctx, node) ?? unknownListPlaceOf(ctx, node)) ? UNKNOWN_LIST_TYPE : undefined
}

/** The type of a function that returns a landed value: its parameters as they are lowered, which are those of its signature,
 * and the result its position demands. The checker's own type of it is not asked: when the literals have different keys
 * (`(x) => (x > 0 ? { k: x } : { l: x })`) its result is a union of records with no tag, which has no TSIR type. A
 * function with a result annotation keeps its own type: what it returns lands at the annotation. Where the position demands no
 * type that is mapped (`U | readonly U[]` of the callback of `flatMap`), the result is the one the place of
 * the call demands (T-P6-334), or the one type of all it returns, unless one of its ways
 * gives no value: `ends`, its body can be left at the end, or a `return` alone (T-P6-386). */
export function landedFunctionType(ctx: LowerContext, node: Node, params: readonly { readonly type: TsirType; readonly rest?: true }[], body: TsirExpr | readonly TsirStmt[], ends: boolean): TsirType | undefined {
  if ((node as unknown as { readonly type?: Node }).type !== undefined) return undefined
  const ways = Array.isArray(body) ? returnedValues(body as readonly TsirStmt[]) : [body as TsirExpr]
  const returned = ways.filter((value) => value !== null)
  const demanded = landedType(ctx, node, returned)
  const present = demanded === undefined ? undefined : presentType(ctx, demanded)
  const result = present?.k === "fn" ? present.result : !ends && returned.length === ways.length && holdsLanded(returned) ? (resultAtItsPlace(ctx, node, (call) => checkerContextualType(ctx, call)) ?? commonType(returned)) : undefined
  if (result === undefined) return undefined
  return { k: "fn", params: params.map((p) => p.type), result, throws: null, ...(params.some((p) => p.rest === true) ? { rest: true } : {}) }
}

/** The one type of all of `values`, when it is mapped. */
export function commonType([first, ...others]: readonly TsirExpr[]): TsirType | undefined {
  if (first === undefined || findEmbeddedDiagnostic(first.type) !== undefined) return undefined
  return others.every((value) => typeKey(value.type) === typeKey(first.type)) ? first.type : undefined
}

/** The values the statements return, those of a nested function left out; `null` for a `return` alone. */
function returnedValues(statements: readonly TsirStmt[]): (TsirExpr | null)[] {
  return statements.flatMap((s) => {
    if (s.k === "return") return [s.value]
    return stmtParts(s).flatMap((part) => (Array.isArray(part) ? returnedValues(part as readonly TsirStmt[]) : []))
  })
}
