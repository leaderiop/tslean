import { UNKNOWN_TYPE, isDateMember, isUnknownType, recordOf, typeTable, unaliased } from "@ts-lean/tsir"
import type { Diagnostic, TsirExpr, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { isDateValueType } from "@ts-lean/tsir/builtins"
import { isPrimitiveIdentityType } from "../../ownership/identity.ts"
import { declarations } from "../../types.ts"
import type { LowerContext } from "../context.ts"

/* Questions about a TSIR type in the declarations of the module: its kind, its members, its present part. */

export function isNumType(type: TsirType): boolean {
  // Number literal types (e.g. the type of `2`) are numeric operands.
  return type.k === "num" || (type.k === "lit" && typeof type.value === "number")
}
export function isStrType(type: TsirType): boolean {
  // String literal types are string operands for `+`.
  return type.k === "str" || (type.k === "lit" && typeof type.value === "string")
}

/** Is `obj.name` a field the type mapper typed as the `unknown` carrier (a required field typed exactly `unknown` of an
 * anonymous record, `types.ts#mapPropertyField`, T-P0-79)? The record may be absent, under an optional chain: the read is
 * then `undefined`, one of the carrier's own values (T-P6-210). */
export function carrierField(ctx: LowerContext, obj: TsirExpr, name: string): boolean {
  if ("code" in obj.type) return false
  const decls = declarations(ctx.types)
  const held = unaliased(obj.type, decls)
  const record = recordOf(held.k === "option" ? unaliased(held.some, decls) : held, decls)
  const field = record?.fields.find((f) => f.name === name)
  return field !== undefined && isUnknownType(field.type)
}

/** The `map` a receiver holds (aliases followed, through an option), or `undefined` when it holds none. */
export function heldMap(ctx: LowerContext, obj: TsirExpr): Extract<TsirType, { readonly k: "map" }> | undefined {
  if ("code" in obj.type) return undefined
  const decls = declarations(ctx.types)
  const receiver = unaliased(obj.type, decls)
  const held = receiver.k === "option" ? unaliased(receiver.some, decls) : receiver
  return held.k === "map" ? held : undefined
}

/** Is the receiver a string-keyed plain object (`Record<string, V>`, `{ [k: string]: V }`: a `map` marked `plain`,
 * T-P2-158), or an option of one through an optional chain? */
export function plainObjectReceiver(ctx: LowerContext, obj: TsirExpr): boolean {
  return heldMap(ctx, obj)?.plain === true
}

/** A list of `unknown` values: the carrier's own `arr` payload. */
export const UNKNOWN_LIST_TYPE: TsirType = { k: "array", elem: UNKNOWN_TYPE, readonly: false }

/** `T | undefined`: an option has one absent value of each nil. */
export function orUndefined(type: TsirType): TsirType {
  if (type.k !== "option") return type.k === "undef" ? type : { k: "option", some: type, none: "undef" }
  return type.none === "null" ? { ...type, none: "both" } : type
}

/** The record, union or enum declaration a value of `type` is (through
 * aliases of any length), or `undefined` for anything else (an array, a
 * string, a map, an unknown id, an alias cycle…). The alias walk is the
 * declaration lens's (`@ts-lean/tsir` `decls.ts`, D-10); exported for
 * `alias-chains.test.ts` only, not from the package index. */
export function declaredHolder(ctx: LowerContext, type: TsirType): Exclude<TsirTypeDecl, { readonly k: "alias" }> | undefined {
  const resolved = typeTable(declarations(ctx.types)).resolve(type)
  return resolved.k === "decl" ? resolved.decl : undefined
}

/** A declared type whose values are primitives for R-Identity: a string enum, a union of primitive members
 * (`string | number`, a `typeofUnion`: compared by kind, then by value, T-P6-08),
 * or an alias of a primitive (`type UserId = string`), through alias chains of
 * any length (the lens resolves them). Object-like declarations are compared
 * by reference in JavaScript, which the functional translation cannot
 * reproduce (spec 007 §5). A record, a union, an unknown id and an alias cycle
 * are not primitive. Exported for `alias-chains.test.ts` only. */
export function primitiveDeclaration(ctx: LowerContext, id: string): boolean {
  const types = typeTable(declarations(ctx.types))
  // Iterative, so a chain or a ring of any number of declarations is total (a recursion per declaration
  // overflows the stack at a few thousand). The lens does every alias resolution; this loop only follows
  // what a resolved structural type holds: an option peels to its payload, and a reference payload is one
  // more declaration to decide. It is not an alias walk (no declaration is read here). An option can hold a
  // ref back to its own alias (`X = option(ref X)`, or a ring `A = option(ref B)`, `B = option(ref A)`),
  // which the decoder accepts: an id met again is not primitive.
  const decided = new Set<string>()
  let next = id
  for (;;) {
    if (decided.has(next)) return false
    decided.add(next)
    const resolved = types.resolve({ k: "ref", decl: next as TypeId })
    // A union with an array member (`string | string[]`, T-P6-22) or a `Date` member (`string | Date`, T-P6-57) holds an
    // object, compared by reference: not primitive. Nor is one with a record member (`string | Options`, T-P6-108): its
    // only reference is to that record or to an enum.
    if (resolved.k === "decl") return resolved.decl.k === "enum" || (resolved.decl.k === "typeofUnion" && !resolved.decl.members.some((m) => m.k === "array" || isDateMember(m) || (m.k === "ref" && types.decl(m.decl)?.k !== "enum")))
    if (resolved.k === "unresolved") return false
    let held: TsirType = resolved.ty
    while (held.k === "option") held = held.some
    if (held.k !== "ref") return isPrimitiveIdentityType(held)
    next = held.decl
  }
}

/** Does the type hold a `Date` value: the ES-lib `Date` itself, or a union of primitive members with a `Date` member
 * (`string | Date`, `tsir/0.17`, T-P6-57; `string | Date | Options`, T-P6-108), its `undefined` / `null` side removed? */
export function mayHoldDate(ctx: LowerContext, type: TsirType): boolean {
  if (isTypeDiagnostic(type)) return false
  const payload = optionPayload(type)
  return isDateValueType(payload) || (typeofUnionDeclOf(ctx, payload)?.members.some(isDateMember) ?? false)
}

/** The type is an option whose payload names a union of primitive members (`(string | string[]) | undefined`, through
 * aliases): an optional-chain read of it has no member read to apply (T-P6-22). */
export function optionalTypeofUnion(ctx: LowerContext, type: TsirType): boolean {
  if ("code" in type) return false
  const resolved = typeTable(declarations(ctx.types)).resolve(type)
  return resolved.k === "type" && resolved.ty.k === "option" && holdsTypeofUnion(ctx, resolved.ty.some)
}

export type TypeofUnionDecl = Extract<TsirTypeDecl, { readonly k: "typeofUnion" }>

/** The union of primitive members a type names (a `typeofUnion` declaration, through aliases; T-P6-22), or `undefined`. */
export function typeofUnionDeclOf(ctx: LowerContext, type: TsirType): TypeofUnionDecl | undefined {
  if ("code" in type || type.k !== "ref") return undefined
  const resolved = typeTable(declarations(ctx.types)).resolve(type)
  return resolved.k === "decl" && resolved.decl.k === "typeofUnion" ? resolved.decl : undefined
}

/** The type names a union of primitive members (a `typeofUnion` declaration, through aliases; T-P6-08). */
export function holdsTypeofUnion(ctx: LowerContext, type: TsirType): boolean {
  if ("code" in type || type.k !== "ref") return false
  const resolved = typeTable(declarations(ctx.types)).resolve(type)
  return resolved.k === "decl" && resolved.decl.k === "typeofUnion"
}

/** `mapType` returns a diagnostic for an unmappable type; `typeAt` casts it
 * to a type, so a node whose type must be inspected checks for it here. */
export function isTypeDiagnostic(type: TsirType | Diagnostic): type is Diagnostic {
  return (type as Diagnostic).code !== undefined
}

/** The plain object of `unknown` values: the carrier's own `obj` payload. */
export const UNKNOWN_OBJECT_TYPE: Extract<TsirType, { readonly k: "map" }> = { k: "map", key: { k: "str" }, value: UNKNOWN_TYPE, plain: true }

/** `type` without its aliases and its nil sides. */
export function presentType(ctx: LowerContext, type: TsirType): TsirType {
  const decls = declarations(ctx.types)
  let present = unaliased(type, decls)
  while (present.k === "option") present = unaliased(present.some, decls)
  return present
}

/** A type with its `undefined` / `null` side removed (an option's payload), else the type itself. */
export const optionPayload = (type: TsirType): TsirType => (type.k === "option" ? type.some : type)

/** Is every value of the type a primitive (its `undefined` / `null` side removed): a primitive, a literal, an enum, or a
 * union of primitive members with no object member? A type the mapper refused carries its own refusal. */
export function holdsPrimitiveOnly(ctx: LowerContext, type: TsirType): boolean {
  if (isTypeDiagnostic(type)) return true
  const payload = optionPayload(type)
  return payload.k === "ref" ? primitiveDeclaration(ctx, payload.decl) : isPrimitiveIdentityType(payload)
}
