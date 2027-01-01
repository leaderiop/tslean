import type { Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node, SymbolRef } from "../../tsapi.ts"
import { allFields } from "@ts-lean/tsir"
import { orderedProperties } from "../../types/member-order.ts"
import { memberText } from "../../types/names.ts"
import { hiddenNils } from "../../types/naming.ts"
import { declarations } from "../../types.ts"
import type { CheckerType } from "../../types.ts"
import { flagEvidence, refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"

/* What an object spread may override, and the sources the record merge takes. */

/** A spread source of a `spreadMerge` must be a record whose optional keys are
 * exactly "absent or a value": an optional key declared `k?: T | undefined`
 * can hold an explicit `undefined`, which overrides an earlier source in
 * JavaScript, and the `Option` carrier cannot tell it from an absent key. */
export function checkMergeSource(ctx: LowerContext, node: Node, value: TsirExpr): Diagnostic | undefined {
  const decl = value.type.k === "ref" ? declarations(ctx.types).get(value.type.decl) : undefined
  if (decl === undefined || decl.k !== "record") {
    return refuseExpr(ctx, "TSL-E216", node, "object spread of a value that is not a record")
  }
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) return refuseExpr(ctx, "TSL-E216", node, "object spread of a value without a checker type")
  for (const property of orderedProperties(ctx.adapter, type)) {
    if (!ctx.adapter.symbolFacts(property).has("optional")) continue
    if (!optionalKeyIsAbsentOrValue(ctx, property)) {
      return refuseExpr(
        ctx,
        "TSL-E216",
        node,
        `object spread of a source whose optional key \`${memberText(ctx.adapter, property)}\` may hold an explicit undefined (indistinguishable from an absent key)`,
      )
    }
    // ADR-EL-006 clause (e) (T-P6-27): with `exactOptionalPropertyTypes` off, `k?: T` itself admits an explicit
    // `undefined`, which overrides an earlier source in JavaScript; the declared type is not evidence that it cannot.
    if (!flagEvidence(ctx).optionalPresence) {
      return refuseExpr(
        ctx,
        "TSL-E246",
        node,
        `object spread of a source whose optional key \`${memberText(ctx.adapter, property)}\` may hold an explicit undefined with \`exactOptionalPropertyTypes\` off (indistinguishable from an absent key in the model)`,
      )
    }
  }
  return undefined
}

/** True when every declaration of the optional property provably declares a
 * type without `undefined`, and the property has none in the object it is read of: `f?: T` declares a `T`, and `Box<string | undefined>` makes
 * it hold `undefined` (T-P6-787). Anything unprovable (no declaration, a
 * declaration that is not a typed property signature) counts as "may". */
export function optionalKeyIsAbsentOrValue(ctx: LowerContext, property: SymbolRef): boolean {
  const paths = ctx.adapter.declarationPaths(property)
  const declarations = certain(() => ctx.adapter.declarationsOf(property))
  // A declaration that does not resolve is unprovable.
  if (paths.length === 0 || declarations.length !== paths.length) return false
  for (const declaration of declarations) {
    if (declaration.kind !== SyntaxKind.PropertySignature) return false
    const typeNode = (declaration as unknown as { readonly type?: Node }).type
    if (typeNode === undefined || typeNodeMayBeUndefined(ctx, typeNode)) return false
  }
  // Without `exactOptionalPropertyTypes` the checker's type of every optional property has `undefined`: the callers refuse there by the flag.
  return !flagEvidence(ctx).optionalPresence || !propertyMayBeUndefined(ctx, property)
}

/** Whether the type of the property, with the arguments of the object it is read of, can hold `undefined`. */
function propertyMayBeUndefined(ctx: LowerContext, property: SymbolRef): boolean {
  const type = certain(() => ctx.adapter.typeOfSymbol(property))
  if (type === undefined || certain(() => ctx.adapter.admitsUndefined(type)) || hiddenNils(ctx.types, type).has("undef")) return true
  // The `undefined` of an absent key is another type, which `admitsUndefined` leaves out.
  return certain(() => ctx.adapter.unionParts(type)).some((part) => !ctx.adapter.typeFacts(part).has("undefined") && typeMayBeUndefined(ctx, part))
}

function typeNodeMayBeUndefined(ctx: LowerContext, node: Node): boolean {
  switch (node.kind) {
    case SyntaxKind.UndefinedKeyword:
    case SyntaxKind.VoidKeyword:
    case SyntaxKind.AnyKeyword:
    case SyntaxKind.UnknownKeyword:
      return true
    case SyntaxKind.ParenthesizedType:
      return typeNodeMayBeUndefined(ctx, (node as unknown as { readonly type: Node }).type)
    case SyntaxKind.UnionType:
      return (node as unknown as { readonly types: readonly Node[] }).types.some((member) => typeNodeMayBeUndefined(ctx, member))
    case SyntaxKind.StringKeyword:
    case SyntaxKind.NumberKeyword:
    case SyntaxKind.BooleanKeyword:
    case SyntaxKind.BigIntKeyword:
    case SyntaxKind.NullKeyword:
    case SyntaxKind.LiteralType:
    case SyntaxKind.ArrayType:
    case SyntaxKind.TupleType:
    case SyntaxKind.TypeLiteral:
    case SyntaxKind.FunctionType:
      return false
    default: {
      // A reference (an alias may hide `undefined`): ask the type.
      const type = certain(() => ctx.adapter.typeAt(node))
      if (type === undefined) return true
      if (typeMayBeUndefined(ctx, type)) return true
      if (!ctx.adapter.typeFacts(type).has("union")) return false
      return certain(() => ctx.adapter.unionParts(type)).some((member) => typeMayBeUndefined(ctx, member))
    }
  }
}

/** `undefined`, `void`, `any` (an error type included) or `unknown`: a type that can hold `undefined`. */
function typeMayBeUndefined(ctx: LowerContext, type: CheckerType): boolean {
  const facts = ctx.adapter.typeFacts(type)
  return facts.has("undefined") || facts.has("void") || facts.has("any") || facts.has("error") || facts.has("unknown")
}

/** Whether the spread of a value of `type` can carry a key named in `names`.
 * Only a spread of a known record type with none of them is provably safe. */
export function spreadMayOverride(ctx: LowerContext, type: TsirType, names: readonly string[]): boolean {
  if (type.k !== "ref") return true
  const record = declarations(ctx.types).get(type.decl)
  if (record === undefined || record.k !== "record") return true
  const keys = new Set(allFields(record).map((f) => f.name))
  return names.some((n) => keys.has(n))
}
