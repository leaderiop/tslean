import { allFields, pushAll, recordOf } from "@ts-lean/tsir"
import type { ArrayItem, Diagnostic, ExprField, ObjectSource, TsirExpr, TsirType } from "@ts-lean/tsir"
import { builtinRef, builtinRow, canonicalModelId, selectForm } from "@ts-lean/tsir/builtins"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { declarations } from "../../types.ts"
import { unionMembers } from "../../types/substitution.ts"
import { lowerOpaqueCall } from "../call-flows.ts"
import { refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { indexSignaturesOf } from "./checker-types.ts"
import { objectKey } from "./constant-value.ts"
import { checkerContextualType, contextualType, demandingSite } from "./demanded-type.ts"
import { landsIf, landsThere, unknownPlaceOf } from "./landing.ts"
import { lowerExpr } from "./lower.ts"
import { ctxSpan, deferredType, isDiagnostic, refuseType, typeResolverOf } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { literalAtUnion, literalPlace, literalRecordType, recordClassMemberProperty, updatedRecord } from "./object-type.ts"
import { checkMergeSource, spreadMayOverride } from "./spread-merge.ts"
import { OBJECT_LITERAL_EXPRESSION, PROPERTY_ASSIGNMENT, SHORTHAND_PROPERTY_ASSIGNMENT, childOf } from "./syntax.ts"
import { isTotalPure } from "./total-pure.ts"
import { UNKNOWN_OBJECT_TYPE, presentType } from "./type-facts.ts"
import { widerRecordClassValue } from "./wider-record.ts"

/* Object literals. */

function isRefusal(value: readonly ObjectSource[] | Diagnostic): value is Diagnostic {
  return !Array.isArray(value)
}

/** The object-literal members of `node`, in JavaScript order, as TSIR sources
 * (CCR-EL-142): consecutive explicit properties form one `props` group, a
 * spread of a value is a `spread`, the spread of a conditional is a `when`, and
 * the spread of an object literal is flattened (`{ ...{ a: 1 } }` is `{ a: 1 }`).
 * `spreads` collects every `spread` value's node for the merge checks. */
function collectSources(
  ctx: LowerContext,
  node: Node,
  spreads: { readonly node: Node; readonly value: TsirExpr }[],
): ObjectSource[] | Diagnostic {
  const view = node as unknown as { properties: readonly Node[] }
  const sources: ObjectSource[] = []
  let pending: ExprField[] = []
  const flush = (): void => {
    if (pending.length > 0) sources.push({ k: "props", fields: pending })
    pending = []
  }
  for (const property of view.properties) {
    // 305 is the runtime SpreadAssignment kind (object spread).
    if (property.kind === SyntaxKind.SpreadElement || property.kind === 305) {
      flush()
      const expression = (property as unknown as { expression: Node }).expression
      const inner = spreadSources(ctx, expression, spreads)
      if (isRefusal(inner)) return inner
      pushAll(sources, inner)
      continue
    }
    // tsgo property views do not expose `.name`/`.initializer` reliably; the
    // meaningful children are the property name and the value expression.
    const kids: Node[] = []
    property.forEachChild(function visitChild(child: Node) {
      kids.push(child)
    })
    if (property.kind === SHORTHAND_PROPERTY_ASSIGNMENT && kids.length >= 1) {
      // `{ a }` is `{ a: a }`: the single child is the name, and it is also
      // the value reference (it resolves through the same local scope).
      const nameNode = kids[0]!
      const value = lowerExpr(ctx, nameNode)
      if (isDiagnostic(value)) return value
      const name = objectKey(ctx, nameNode)
      if (typeof name !== "string") return name
      pending.push({ name, value })
      continue
    }
    if (property.kind !== PROPERTY_ASSIGNMENT || kids.length < 2) {
      // Methods, accessors and any other member form must never vanish from
      // the record silently (KPI TSL-S1: refuse, never guess).
      return refuseExpr(ctx, "TSL-E214", property, `unsupported object literal member (SyntaxKind ${property.kind})`)
    }
    const nameNode = kids[0]!
    const init = kids[kids.length - 1]!
    // JavaScript evaluates a computed key before the value (ECMA-262
    // §13.2.5.5); a key `literalKeyOf` accepts is a pure read, so only the
    // refusal order matters, and the key's comes first.
    const name = objectKey(ctx, nameNode)
    if (typeof name !== "string") return name
    // `__proto__: v` (an identifier or string-literal name, not computed, not
    // shorthand) sets the object's prototype and defines no own property
    // (ECMA-262 §13.2.5.5 PropertyDefinitionEvaluation, B.3.1); read as the
    // field `__proto__` it would be a value JavaScript never stores.
    if (name === "__proto__" && nameNode.kind !== SyntaxKind.ComputedPropertyName) {
      return refuseExpr(ctx, "TSL-E214", nameNode, "`__proto__: v` in an object literal sets the prototype, it defines no property — write `[\"__proto__\"]: v` for the field")
    }
    const value = lowerExpr(ctx, init)
    if (isDiagnostic(value)) return value
    pending.push({ name, value })
  }
  flush()
  return sources
}

/** The sources one spread expression contributes. */
function spreadSources(
  ctx: LowerContext,
  expression: Node,
  spreads: { readonly node: Node; readonly value: TsirExpr }[],
): ObjectSource[] | Diagnostic {
  if (expression.kind === SyntaxKind.ParenthesizedExpression) {
    return spreadSources(ctx, childOf(expression, 0), spreads)
  }
  if (expression.kind === OBJECT_LITERAL_EXPRESSION) return collectSources(ctx, expression, spreads)
  if (expression.kind === SyntaxKind.ConditionalExpression) {
    // `...(c ? a : b)` spreads one branch. The test stays where JavaScript
    // evaluates it (after every earlier source, before every later one).
    const view = expression as unknown as { condition: Node; whenTrue: Node; whenFalse: Node }
    const test = lowerExpr(ctx, view.condition)
    if (isDiagnostic(test)) return test
    const thenSources = spreadSources(ctx, view.whenTrue, spreads)
    if (isRefusal(thenSources)) return thenSources
    const elseSources = spreadSources(ctx, view.whenFalse, spreads)
    if (isRefusal(elseSources)) return elseSources
    return [{ k: "when", test, then: thenSources, else: elseSources }]
  }
  const value = lowerExpr(ctx, expression)
  if (isDiagnostic(value)) return value
  spreads.push({ node: expression, value })
  return [{ k: "spread", value }]
}

export function lowerObjectLiteral(ctx: LowerContext, node: Node): Lowered {
  const spreads: { readonly node: Node; readonly value: TsirExpr }[] = []
  const sources = collectSources(ctx, node, spreads)
  if (isRefusal(sources)) return sources
  const memberOwnProperty = recordClassMemberProperty(ctx, node, sources)
  if (memberOwnProperty !== undefined) return memberOwnProperty
  // T-P6-67: a spread gives the literal the keys of its value's type (`{ ...o }` with `o: { x; y; z }` at a `Pt`).
  const widerSpread = spreads.length === 0 ? undefined : widerRecordClassValue(ctx, node)
  if (widerSpread !== undefined) return widerSpread
  const fieldsOf = (source: ObjectSource): readonly ExprField[] => (source.k === "props" ? source.fields : [])
  const valueSources = sources.filter((source) => source.k !== "props")
  if (valueSources.length === 0) {
    // The properties of a literal spread into this one are defined in their turn, as its own are.
    const fields = sources.flatMap(fieldsOf)
    const keyed = stringKeyedLiteral(ctx, node, fields)
    if (keyed !== undefined) return keyed
    if (sources.length <= 1) return plainObject(ctx, node, fields)
  }
  // `spreadUpdate` (one base, then the explicit fields over it) is exact for
  // one spread source whose value is not overridden by an earlier property
  // and whose earlier properties cannot observe the reordering.
  const only = valueSources.length === 1 ? valueSources[0]! : undefined
  if (only !== undefined && only.k === "spread") {
    const spreadIndex = sources.indexOf(only)
    const base = only.value
    const before = sources.slice(0, spreadIndex).flatMap(fieldsOf)
    const after = sources.slice(spreadIndex + 1).flatMap(fieldsOf)
    if (before.every((f) => isTotalPure(f.value)) && (before.length === 0 || !spreadMayOverride(ctx, base.type, before.map((f) => f.name)))) {
      const fields = [...before, ...after]
      const { typed, demanded } = literalRecordType(ctx, node, sources)
      const span = ctxSpan(ctx, node)
      if (demanded === undefined || recordOf(base.type, declarations(ctx.types)) === undefined) return { k: "spreadUpdate", base, fields, type: deferredType(typed), span }
      const type = updatedRecord(ctx, base.type, demanded, fields)
      // Where a copied field has another type in the demanded record, the merge converts each one. No earlier property has a key
      // of the spread value, so a key that holds `undefined` overrides nothing ({@link checkMergeSource}).
      return landsIf(true, type !== undefined ? { k: "spreadUpdate", base, fields, type, span } : { k: "spreadMerge", sources, type: demanded, span })
    }
  }
  for (const source of spreads) {
    const refusal = checkMergeSource(ctx, source.node, source.value)
    if (refusal !== undefined) return refusal
  }
  const { typed, demanded } = literalRecordType(ctx, node, sources)
  if (demanded === undefined) {
    const at = "type" in typed ? typed.type : literalPlace(ctx, node)
    const present = at === undefined ? undefined : presentType(ctx, at)
    const union = present?.k === "ref" ? declarations(ctx.types).get(present.decl) : undefined
    if (present !== undefined && union?.k === "union") {
      const literal = literalAtUnion(ctx, node, sources, present, union)
      if (literal !== undefined) return landsIf("refusal" in typed, literal)
      if ("type" in typed) return refuseExpr(ctx, "TSL-E214", node, "an object literal whose conditional spreads make it one or another member of a union, where a source beside them calls a function, the program does not fix the member of each side, or the sides are too many — write the conditional outside: `c ? { … } : { … }`")
    }
    if ("refusal" in typed) return refuseType(ctx, typed)
  }
  return landsIf(demanded !== undefined, { k: "spreadMerge", sources, type: demanded ?? deferredType(typed), span: ctxSpan(ctx, node) })
}

/** The model of an object literal at a string-keyed plain object: the catalogue's `Object.fromEntries` row (T-P6-185). */
const OBJECT_FROM_ENTRIES = canonicalModelId({ owner: "Object", member: "fromEntries", placement: "static" })

/** T-P6-185: an object literal whose position demands a string-keyed plain object (`Record<string, V>`, an index signature:
 * the `map` marked `plain`) is the map of its entries, `Object.fromEntries` of its `[key, value]` pairs in source order. The
 * two build one object: each property is defined in order by CreateDataPropertyOrThrow (ECMA-262 §13.2.5.5, §20.1.2.7), so
 * the values are evaluated in source order, the last value of a repeated key stays at the key's first place, and the own keys
 * are in [[OwnPropertyKeys]] order. A `__proto__: v`, which defines no property, is refused before (`collectSources`).
 * At a place typed `unknown` it is the plain object of `unknown` values, the carrier's own `obj` (T-P6-218): the keys of a literal
 * are those the program writes, which the type of a record held by a name does not promise.
 * `undefined` when the position demands no such object, or keeps the literal's own type: the literal is a record there. */
function stringKeyedLiteral(ctx: LowerContext, node: Node, fields: readonly ExprField[]): Lowered | undefined {
  const held = landsThere(ctx, unknownPlaceOf(ctx, node)) ? UNKNOWN_OBJECT_TYPE : demandedPlainObject(ctx, node)
  if (held === undefined) return undefined
  const span = ctxSpan(ctx, node)
  const pair: TsirType = { k: "tuple", elems: [{ k: "str" }, held.value], readonly: false }
  const pairs: TsirType = { k: "array", elem: pair, readonly: false }
  const items = fields.map(({ name, value }): ArrayItem => {
    const key: TsirExpr = { k: "lit", value: name, type: { k: "str" }, span }
    return { k: "item", value: { k: "array", items: [{ k: "item", value: key }, { k: "item", value }], type: pair, span } }
  })
  const selected = selectForm(builtinRow(builtinRef(OBJECT_FROM_ENTRIES)!), { receiver: null, args: [pairs], result: held }, typeResolverOf(ctx))
  if (selected.k !== "form") return undefined
  const flow = { synthesized: "an object literal at a string-keyed plain object: each value lands at the object's value type, in the list of pairs" }
  const map = lowerOpaqueCall(ctx, flow, { libCall: { model: OBJECT_FROM_ENTRIES, form: selected.form.id, receiver: null, args: [{ k: "array", items, type: pairs, span }], type: held } }, node, "an object literal")
  return isDiagnostic(map) ? map : landsIf(true, map)
}

/** The string-keyed plain object the position of the literal `node` demands, if it demands one. */
function demandedPlainObject(ctx: LowerContext, node: Node): Extract<TsirType, { readonly k: "map" }> | undefined {
  const site = demandingSite(ctx, node)
  // Asked of the checker first: mapping any other demanded type here would name its declarations at this literal.
  const checker = site === undefined ? undefined : checkerContextualType(ctx, site)
  const keyed = checker !== undefined && unionMembers(ctx.adapter, checker).some((part) => indexSignaturesOf(ctx, part).some((info) => info.key === "string"))
  const demanded = keyed ? contextualType(ctx, site!) : undefined
  if (demanded === undefined) return undefined
  const held = presentType(ctx, demanded)
  return held.k === "map" && held.plain === true ? held : undefined
}

function plainObject(ctx: LowerContext, node: Node, fields: readonly ExprField[]): Lowered {
  const sources: readonly ObjectSource[] = [{ k: "props", fields }]
  const { typed, demanded } = literalRecordType(ctx, node, sources)
  const type = demanded ?? ("type" in typed ? typed.type : undefined)
  const decl = type?.k === "ref" ? type.decl : undefined
  if (decl === undefined) {
    // A literal whose record type stores an `unknown` value (T-P0-45) is refused with that type's own reason.
    if ("refusal" in typed && typed.refusal.code === "TSL-E101") return refuseType(ctx, typed)
    return refuseExpr(ctx, "TSL-E214", node, "object literal without a mapped record type")
  }
  // Every key is a field of the record: the record constructor is written
  // per declared field, so a key it does not declare would vanish (and an
  // optional field it names would read absent) — T-P2-50. A constant
  // of the record is one it declares and does not hold: its declaration says the value.
  // The names are collected once per literal, not looked for among the slots per key (T-CHK-45).
  const record = declarations(ctx.types).get(decl)
  const stray = record?.k === "record" ? strayKey(fields, allFields(record)) : undefined
  if (stray !== undefined) {
    return refuseExpr(ctx, "TSL-E214", node, `object literal key ${JSON.stringify(stray.name)} is not a field of the record ${record!.name}`)
  }
  const object: TsirExpr = { k: "object", decl, fields, type: { k: "ref", decl }, span: ctxSpan(ctx, node) }
  return landsIf(demanded !== undefined, object)
}

/** The first key of the literal that no value of its record has. */
function strayKey(fields: readonly ExprField[], slots: readonly { readonly name: string }[]): ExprField | undefined {
  const names = new Set(slots.map((slot) => slot.name))
  return fields.find((f) => !names.has(f.name))
}
