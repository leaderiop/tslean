import type { Diagnostic, TsirType } from "@ts-lean/tsir"
import type { IntersectionTypeNode, Node, PropertySignatureDeclaration, TupleTypeNode, TypeLiteralNode, TypeNode, UnionTypeNode } from "../tsapi.ts"
import { certain, SyntaxKind } from "../tsapi.ts"
import { isOwnTopLevel } from "./classes.ts"
import { isDiagnostic, typeDiagnostic } from "./codes.ts"
import type { CheckerType, TypeMapContext } from "./context.ts"
import { caches } from "./context.ts"
import { mapIntersection, mapNamedUnion, mapType, mapUnion } from "./map-type.ts"
import { isEsMapKey, isMapKey, mapSetOf } from "./naming.ts"
import { declaredUnionOf } from "./union-aliases.ts"

/* The type an alias declaration names, mapped from its syntax where the checker's handle has lost the members. */

/** Maps a branded (or, at collect time, any) alias reference by decomposing
 * the alias declaration's type node syntactically: union and intersection
 * nodes yield member types, tuple nodes refuse rest/optional members
 * (TSL-E115), type-literal nodes map as anonymous records, type queries
 * resolve through their property symbol, and type references dispatch on the
 * referenced name with syntactic type arguments — the branded handle itself
 * hides predicates, properties and relations. Returns
 * undefined when the target cannot be decomposed, letting the caller fall
 * through. */

/** Collects the checker types of a syntactic type-argument list. */
function typeArgumentsOfNodes(
  ctx: TypeMapContext,
  nodes: readonly Node[],
): readonly CheckerType[] | undefined {
  const members: CheckerType[] = []
  for (const memberNode of nodes) {
    const memberType = certain(() => ctx.adapter.typeAt(memberNode))
    if (memberType === undefined) return undefined
    members.push(memberType)
  }
  return members
}

export function mapAliasTargetNode(
  ctx: TypeMapContext,
  targetNode: TypeNode,
  at: Node,
  depth: number,
  alias: string,
): TsirType | Diagnostic | undefined {
  // A union of object types is at the declaration of its members, whatever node names it (T-P6-154): `U | undefined`, `Maybe<U>`,
  // `M & {}` and the type of an Effect `Schema.Union` constant. The alias that declares the union maps it: from the member nodes
  // below when it is a union type node, else (`Exclude<U, A>`) from the members.
  const whole = certain(() => ctx.adapter.typeAt(targetNode))
  const parts = whole === undefined ? [] : certain(() => ctx.adapter.unionParts(whole))
  const union = declaredUnionOf(ctx, parts)
  if (union !== undefined && union !== alias) return mapNamedUnion(ctx, parts, at, depth, union)
  if (union !== undefined && targetNode.kind !== SyntaxKind.UnionType) return mapUnion(ctx, parts, at, depth, union)
  if (targetNode.kind === SyntaxKind.UnionType || targetNode.kind === SyntaxKind.IntersectionType) {
    const unionNode = targetNode as UnionTypeNode
    const members = typeArgumentsOfNodes(ctx, (targetNode as UnionTypeNode | IntersectionTypeNode).types)
    if (members === undefined) return union === undefined ? undefined : mapUnion(ctx, parts, at, depth, union)
    if (targetNode.kind === SyntaxKind.UnionType && members.some((member) => ctx.adapter.typeFacts(member).has("union"))) {
      // A member naming another union alias (`QadiError = EvaluationError |
      // InvalidBoundedPermits`): `A | (B | C)` is `A | B | C`. The member
      // nodes no longer align with the parts, so they are not the variants' sites (T-P5-02).
      const flat = members.flatMap((member) => certain(() => ctx.adapter.unionParts(member)))
      return mapUnion(ctx, flat, at, depth, union)
    }
    return targetNode.kind === SyntaxKind.UnionType
      ? mapUnion(ctx, members, at, depth, union, unionNode.types)
      : mapIntersection(ctx, members, at, depth, whole)
  }
  if (targetNode.kind === SyntaxKind.TupleType) {
    const elements = (targetNode as TupleTypeNode).elements
    for (const element of elements) {
      if (element.kind === SyntaxKind.RestType || element.kind === SyntaxKind.OptionalType) {
        return typeDiagnostic(ctx, "TSL-E115", at, "tuple with rest or optional member")
      }
    }
    const members = typeArgumentsOfNodes(ctx, elements)
    if (members === undefined) return undefined
    const elems: TsirType[] = []
    for (const member of members) {
      const mapped = mapType(ctx, member, at, depth + 1)
      if (isDiagnostic(mapped)) return mapped
      elems.push(mapped)
    }
    return { k: "tuple", elems, readonly: false }
  }
  // A type literal is read as its values are (the last step below), so the alias and they are at one record (T-P6-208). One with a
  // member that is no property, or with a computed name, has no reading of its own: each use maps it, and is refused if it is.
  if (targetNode.kind === SyntaxKind.TypeLiteral) {
    const named = (member: Node): boolean => member.kind === SyntaxKind.PropertySignature && (member as PropertySignatureDeclaration).name.kind !== SyntaxKind.ComputedPropertyName
    if (!(targetNode as TypeLiteralNode).members.every(named)) return undefined
  }
  if (targetNode.kind === SyntaxKind.TypeReference) {
    const reference = targetNode as unknown as {
      typeName?: Node
      typeArguments?: readonly Node[]
    }
    const typeName = reference.typeName
    const refSymbol = typeName === undefined ? undefined : certain(() => ctx.adapter.symbolAt(typeName))
    const refName = refSymbol === undefined ? undefined : ctx.adapter.symbolName(refSymbol)
    // Only a top-level declaration of the module is keyed by its name (T-P6-66): `NS.Point` is not the module's `Point`.
    if (refName !== undefined && caches(ctx).ids.has(refName) && isOwnTopLevel(ctx, refSymbol!)) {
      return { k: "ref", decl: caches(ctx).ids.get(refName)! }
    }
    // The library's containers, never a declaration of the program that shares a name with one: a member of an enum
    // (`Kind.Record`), an alias of a namespace (T-P6-205).
    if (
      (refName === "Map" || refName === "ReadonlyMap" || refName === "Set" ||
      refName === "ReadonlySet" || refName === "Record" || refName === "Array" ||
      refName === "ReadonlyArray") && ctx.adapter.isLibraryType(refSymbol!)
    ) {
      const members = reference.typeArguments === undefined
        ? undefined
        : typeArgumentsOfNodes(ctx, reference.typeArguments)
      if (members === undefined) {
        return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without resolvable type arguments`)
      }
      if (refName === "Array" || refName === "ReadonlyArray") {
        if (members.length !== 1) {
          return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without exactly one element type`)
        }
        const elem = mapType(ctx, members[0]!, at, depth + 1)
        if (isDiagnostic(elem)) return elem
        return { k: "array", elem, readonly: refName === "ReadonlyArray" }
      }
      if (refName === "Set" || refName === "ReadonlySet") {
        if (members.length !== 1) {
          return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without exactly one element type`)
        }
        return mapSetOf(ctx, members[0]!, at, depth)
      }
      if (members.length !== 2) {
        return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without exactly two type arguments`)
      }
      const key = mapType(ctx, members[0]!, at, depth + 1)
      if (isDiagnostic(key)) return key
      if (!(refName === "Record" ? isMapKey(key) : isEsMapKey(ctx, key))) {
        return typeDiagnostic(ctx, "TSL-E113", at, `${refName} key type ${ctx.adapter.typeText(members[0]!)}`)
      }
      const value = mapType(ctx, members[1]!, at, depth + 1)
      if (isDiagnostic(value)) return value
      // `Record<K, V>` spelled in a type alias is a plain object, `Map<K, V>` an ES `Map` (T-P2-158).
      return refName === "Record" ? { k: "map", key, value, plain: true } : { k: "map", key, value }
    }
  }
  const resolved = certain(() => ctx.adapter.typeAt(targetNode))
  return resolved === undefined ? undefined : mapType(ctx, resolved, at, depth)
}
