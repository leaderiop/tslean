import { baseTypeOf, fieldValueType, recordOf, recordsOf, resolveDecl, unaliased, walkExpr, walkStmts } from "@ts-lean/tsir"
import type { TsirConst, TsirExpr, TsirFunction, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { declResolver, isDateValueType, isErrorValueType, isRegExpValueType } from "@ts-lean/tsir/builtins"
import type { TypeResolver } from "@ts-lean/tsir/builtins"
import { declsOf } from "../emission.ts"
import { namesOf, present } from "../held-types.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { memberOfTag, typeofUnionOf } from "../typeof-unions.ts"
import { isOptionType, tupleOfType } from "../types.ts"

/* What a type is, asked of the program's declarations: the type a local is declared at, a record's fields, a tuple, a map, an option and its nils. */

/** The declared type of what `id` refers to: a local in scope (by its
 * binding id), or a constant of the module. */
export function localType(id: string, ctx: DeclarationScope): TsirType | undefined {
  return id.startsWith("l:") ? ctx.locals.get(id) : ctx.program.facts.constants.get(id)
}

export type RecordDecl = Extract<TsirTypeDecl, { readonly k: "record" }>

export function recordDecl(type: TsirType, ctx: DeclarationScope): Extract<TsirTypeDecl, { readonly k: "record" }> | undefined {
  if (type.k !== "ref") return undefined
  const decl = declsOf(ctx).get(type.decl)
  return decl?.k === "record" ? decl : undefined
}

/** The present value's type of `type`, aliases followed. */
export function presentType(type: TsirType, ctx: DeclarationScope): TsirType {
  return present(type, declsOf(ctx))
}

/** `type` with the present value's type `some`, its nils kept. */
export function ofPresent(type: TsirType, some: TsirType, ctx: DeclarationScope): TsirType {
  const at = declResolver(declsOf(ctx)).resolve(type)
  return at.k === "option" ? { ...at, some } : some
}

/** The names a value of `type` answers a field read for ({@link namesOf}). */
export function fieldNames(type: TsirType, ctx: DeclarationScope): ReadonlySet<string> {
  return namesOf(type, declsOf(ctx))
}

/** The record member of the union of kinds `held` where `claimed` is a record or a tagged union of records: that member itself, or
 * what a type predicate claims of it. `undefined` for any other pair. */
export function recordMember(held: TsirType, claimed: TsirType, ctx: DeclarationScope): TsirType | undefined {
  const decls = declsOf(ctx)
  const union = typeofUnionOf(held, decls)
  if (union === undefined || recordsOf(presentType(claimed, ctx), decls).length === 0) return undefined
  return memberOfTag(union, "record", decls)
}

/** The value type of field `name` of the record `type` names (through aliases; an optional field is its option), or
 * `undefined` when `type` is no record or has no such field. */
export function fieldTypeOf(type: TsirType, name: string, ctx: DeclarationScope): TsirType | undefined {
  const field = recordOf(type, declsOf(ctx))?.fields.find((f) => f.name === name)
  return field === undefined ? undefined : fieldValueType(field)
}

/** Is the record field `name` of `type` itself optional (`Option _`)? */
export function isOptionFieldOf(type: TsirType, name: string, ctx: DeclarationScope): boolean {
  const field = recordDecl(type, ctx)?.fields.find((f) => f.name === name)
  return field !== undefined && (field.optional || isOptionType(field.type))
}

/** What a refusal calls the type `type`: the name it is declared by (the id of its model for a library type), or its kind. */
export function typeName(type: TsirType, ctx: DeclarationScope): string {
  if (type.k === "ref") return resolveDecl(type, declsOf(ctx))?.name ?? type.k
  if (type.k === "lib") return type.model
  if (type.k !== "opaque") return type.k
  return type.origin.k === "package" ? type.origin.export : type.origin.name
}

/** The built-in `length` row for a receiver type: the array row, or the string
 * row for a receiver that is a string of any type ({@link baseTypeOf}); `undefined` for any other type. */
export function lengthRowOf(receiver: TsirType, ctx: DeclarationScope): string | undefined {
  const type = baseTypeOf(receiver, declsOf(ctx))
  if (type.k === "array") return "TsLean.Array.length"
  if (type.k === "str") return "TsLean.JsString.length"
  return undefined
}

/** Does a Lean value of the present type `type` answer a read of the property `name` (T-P6-223, T-P6-244)? A record does for the
 * fields it declares, and a string, an array, a set and a map for the one property the model gives each. The Lean value of any
 * other type has no property, whatever a type predicate or an intersection claims of it, and Lean's own projection must not be
 * asked: `x.toBool` finds every function of the namespace of the type, `TsLean.JsString.toBool` for one. A tagged union, the
 * constant of a record, a plain object and a tuple are read before. */
export function hasProperty(type: TsirType, name: string, ctx: DeclarationScope): boolean {
  if (fieldTypeOf(type, name, ctx) !== undefined) return true
  if (name === "size") return type.k === "set" || type.k === "map"
  return name === "length" && lengthRowOf(type, ctx) !== undefined
}

/** Is `type` a boolean (or a boolean literal)? */
export function isBoolType(type: TsirType): boolean {
  return type.k === "bool" || (type.k === "lit" && typeof type.value === "boolean")
}

/** `number` or a number-literal type. */
export function isNumberPayload(type: TsirType): boolean {
  return type.k === "num" || (type.k === "lit" && typeof type.value === "number")
}

/** The type a strict-equality operand is compared at: a literal's own kind (a `switch` label is synthesised as a `lit`
 * whose recorded type is not its kind, `stmt.ts`), otherwise its type through aliases. */
export function comparedType(side: TsirExpr, ctx: DeclarationScope): TsirType {
  if (side.k === "lit" && (typeof side.value === "string" || typeof side.value === "number" || typeof side.value === "boolean")) return { k: "lit", value: side.value }
  return declResolver(declsOf(ctx)).resolve(side.type)
}

export type TupleType = Extract<TsirType, { readonly k: "tuple" }>

/** The tuple a type is, looking through aliases (`undefined` when it is not one; an option of a tuple is not). */
export function tupleOf(type: TsirType, ctx: DeclarationScope): TupleType | undefined {
  return tupleOfType(type, declsOf(ctx))
}

/** The tuple an optional-chain-aware receiver holds: the tuple itself, or the payload of an option of one. */
export function receiverTuple(type: TsirType, ctx: DeclarationScope): TupleType | undefined {
  return tupleOf(chainPayload(type, declResolver(declsOf(ctx))) ?? type, ctx)
}

export type MapType = Extract<TsirType, { readonly k: "map" }>

/** The string-keyed plain object (`Record<string, V>`, `{ [k: string]: V }`: the `map` marked `plain`, T-P2-158) a
 * receiver holds, aliases followed, or the payload of an option of one through an optional chain; `undefined` otherwise. */
export function plainObjectOf(type: TsirType, ctx: DeclarationScope): MapType | undefined {
  const decls = declsOf(ctx)
  const resolved = unaliased(type, decls)
  const held = resolved.k === "option" ? unaliased(resolved.some, decls) : resolved
  return held.k === "map" && held.plain === true ? held : undefined
}

/** Is the receiver a `map` (aliases followed), or an option of one through an optional chain (T-P2-143)? */
export function mapReceiver(type: TsirType, ctx: DeclarationScope): boolean {
  const decls = declsOf(ctx)
  const resolved = unaliased(type, decls)
  return (resolved.k === "option" ? unaliased(resolved.some, decls) : resolved).k === "map"
}

export type NilKind = "undef" | "null"

/** The payload of an optional-chain receiver: the type `T` of a receiver whose type is `T | undefined`, aliases
 * followed, or `undefined` when the receiver is not an option (a plain member call). The chain starts at the `?.`
 * link, but the value this reads is whatever the chain left: an option of the right depth, `o?.a?.b` included. */
export function chainPayload(type: TsirType, types: TypeResolver): TsirType | undefined {
  const resolved = types.resolve(type)
  return resolved.k === "option" ? types.resolve(resolved.some) : undefined
}

/** Whether `type` is `T | null | undefined`, aliases followed: its carrier is `TsLean.Nilable`, not an `Option` (T-P6-56). */
export function isBothNils(type: TsirType, types: TypeResolver): boolean {
  const resolved = types.resolve(type)
  return resolved.k === "option" && resolved.none === "both"
}

/** The resolved type when `type` is `T | null | undefined` (the option whose `none` is `both`, T-P6-56). */
export function bothOption(type: TsirType, ctx: DeclarationScope): Extract<TsirType, { readonly k: "option" }> | undefined {
  const resolved = declResolver(declsOf(ctx)).resolve(type)
  return resolved.k === "option" && resolved.none === "both" ? resolved : undefined
}

/** Values of these types are never `undefined` or `null`, so a strict
 * comparison with either is statically false. A `lib` type is an object's; of the `opaque` types only a `Date`, a
 * `RegExp` and an error value are known to be (T-P6-183), and `unknown` is one that may hold a nil. */
export function neverNullish(type: TsirType, ctx: DeclarationScope): boolean {
  switch (type.k) {
    case "num": case "bigint": case "str": case "bool": case "lit":
    case "array": case "tuple": case "map": case "set":
    case "fn": case "lib":
      return true
    case "opaque":
      return isDateValueType(type) || isRegExpValueType(type) || isErrorValueType(type)
    case "ref": {
      const decl = declsOf(ctx).get(type.decl)
      return decl !== undefined && (decl.k === "record" || decl.k === "enum" || decl.k === "union" || decl.k === "typeofUnion")
    }
    default:
      return false
  }
}

/** Does the Lean value of `expr` have an `Option` type? A local declared
 * optional stays optional at its narrowed uses until it is unwrapped. */
export function leanIsOption(expr: TsirExpr, ctx: DeclarationScope): boolean {
  if (isOptionType(expr.type)) return true
  if (expr.k !== "var") return false
  const declared = localType(String(expr.ref), ctx)
  return declared !== undefined && isOptionType(declared)
}

/** The structural guard of the class (T-BLT-15): a TSIR type whose Lean type would be `Option (Option _)` has no
 * emission. `leanType` maps an `option` to `Option`, so an option of an option is the nested option; the front never
 * records one (a union has one `undefined`), the flatten removes the ones a read creates, and this refuses any other path
 * loudly, naming the construct. */
export function assertNoNestedOption(type: TsirType, types: TypeResolver, construct: string): void {
  const resolved = types.resolve(type)
  if (resolved.k === "option" && types.resolve(resolved.some).k === "option") {
    refuse("TSL-E500", `${construct} has a nested option type (\`Option (Option _)\`): \`undefined\` is one value in JavaScript, so the model has one absent value per type`)
  }
}

/** A type that holds other values: an array, a set, a map, a tuple, a function or a record. */
export function isContainer(type: TsirType, ctx: DeclarationScope): boolean {
  return ["array", "set", "map", "tuple", "fn"].includes(type.k) || recordOf(type, declsOf(ctx)) !== undefined
}

/** The signature of the module function a `v:` id names — of this module
 * (`fnSigs`, by name) or of another (`program`, by id) — or `undefined` for a
 * local (`l:f`) or a constant. Every reference to it is emitted qualified
 * (`LeanNames.ref`); the module imports its owner (`Linked.imports`). */
export function moduleFunctionSig(id: string, ctx: DeclarationScope): { readonly params: readonly TsirType[]; readonly result: TsirType } | undefined {
  if (!id.startsWith("v:")) return undefined
  return ctx.program.facts.functions.get(id)
}

const constLocalIndex = new WeakMap<TsirFunction | TsirConst, ReadonlyMap<string, TsirExpr>>()

/** What each `const` local of the declaration `source` is initialised with, by its id. */
function constLocals(source: TsirFunction | TsirConst): ReadonlyMap<string, TsirExpr> {
  const known = constLocalIndex.get(source)
  if (known !== undefined) return known
  const inits = new Map<string, TsirExpr>()
  const visitor = { stmt: (s: TsirStmt): void => { if (s.k === "let" && !s.mutable && s.init !== null) inits.set(String(s.id), s.init) } }
  if ("body" in source) walkStmts(source.body, visitor)
  else walkExpr(source.value, visitor)
  constLocalIndex.set(source, inits)
  return inits
}

/** What the module constant or the `const` local `id` is initialised with. */
export function initialiserOf(id: string, ctx: DeclarationScope): TsirExpr | undefined {
  if (id.startsWith("l:")) return constLocals(ctx.names.source).get(id)
  const declaration = ctx.program.declaration(id)
  return declaration?.kind === "constant" ? declaration.node.value : undefined
}
