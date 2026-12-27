import { isUnknownType, typeTable } from "@ts-lean/tsir"
import type { Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import type { Node } from "../../tsapi.ts"
import { declarations } from "../../types.ts"
import { refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { refuseUnknownUse, unknownUseReason } from "../unknown-uses.ts"
import { ctxSpan } from "./lowered.ts"

/* The conversions to a string and to a number the model does not run (ECMA-262 ToPrimitive). */

/** {@link implicitToStringKind}'s answer for a union of primitive members (`string | number`, T-P6-08). */
export const TYPEOF_UNION_OPERAND = "a union of primitive members"

/** The kind of a non-primitive operand of an implicit ToString, or `undefined` when its ToString is primitive
 * (T-P0-51). A template literal `${v}`, a string `+` and a string `+=` convert their operand with ToString (ECMA-262
 * §7.1.17); on an object that is ToPrimitive (§7.1.1), which calls the object's own `toString` / `valueOf`: user or
 * library code the model does not run (a record's `[object Object]`, an array's `join`, a function's source text).
 * Primitives (numbers, strings, booleans, bigints, `undefined`, `null`, literals), options of them, string enums and
 * aliases of any of these are kept; the translator converts them (`stringPart`). An operand whose type the mapper
 * refused carries that refusal (`deferredType`): the declaration guard reports it with its own code. */
export function implicitToStringKind(ctx: LowerContext, type: TsirType): string | undefined {
  if ("code" in type) return undefined
  const types = typeTable(declarations(ctx.types))
  // An option peels to its payload and an alias resolves to its target; an id met again is a ring through an option
  // (`X = option(ref X)`, which the decoder accepts and a checked program does not spell): never primitive.
  const seen = new Set<string>()
  let held: TsirType = type
  for (;;) {
    while (held.k === "option") held = held.some
    if (held.k !== "ref") return structuralToStringKind(held)
    if (seen.has(held.decl)) return "a value of a recursive optional type"
    seen.add(held.decl)
    const resolved = types.resolve(held)
    if (resolved.k === "unresolved") return "a value whose type does not resolve"
    if (resolved.k === "decl") {
      return resolved.decl.k === "enum" ? undefined
        : resolved.decl.k === "union" ? "a union"
        : resolved.decl.k === "typeofUnion" ? TYPEOF_UNION_OPERAND
        : "a record"
    }
    held = resolved.ty
  }
}

function structuralToStringKind(type: Exclude<TsirType, { readonly k: "ref" | "option" }>): string | undefined {
  switch (type.k) {
    case "num":
    case "bigint":
    case "str":
    case "bool":
    case "undef":
    case "null":
    case "void":
    case "lit":
      return undefined
    case "array":
      return "an array"
    case "tuple":
      return "a tuple"
    case "map":
      return "a Map"
    case "set":
      return "a Set"
    case "fn":
      return "a function"
    case "lib":
    case "opaque":
      return "an object the model cannot see into"
  }
}

/** Refuse an operand of an implicit ToString (a template literal part, a string `+` or `+=` operand) whose type is not
 * primitive: TSL-E219, located at the operand (T-P0-51). `undefined` when the operand converts in the model. */
export function refuseImplicitToString(ctx: LowerContext, operand: TsirExpr, node: Node): Diagnostic | undefined {
  if (isUnknownType(operand.type)) return refuseUnknownUse(ctx, { reason: unknownUseReason("the operand of an implicit ToString"), span: ctxSpan(ctx, node) })
  const kind = implicitToStringKind(ctx, operand.type)
  if (kind === undefined) return undefined
  // T-P6-08: a union of primitive members converts by the kind it holds, which the operand's type does not fix.
  if (kind === TYPEOF_UNION_OPERAND) return refuseExpr(ctx, "TSL-E219", node, "the implicit ToString of a union of primitive members depends on the kind of value it holds: narrow it to one kind with `typeof` first")
  return refuseExpr(ctx, "TSL-E219", node, `the implicit ToString of ${kind} calls its \`toString\` / \`valueOf\` (ECMA-262 ToPrimitive), which the model does not run`)
}

/** Refuse the argument of an explicit `String(v)` / `Number(v)` whose type is not primitive, or is a union of primitive
 * members (T-P6-18): TSL-E219, as for the implicit ToString, located at the argument. `undefined` when the implicit
 * ToString would accept the argument (a primitive, an option of one: no form reads an option, `TSL-E214` follows). */
export function refuseExplicitConversion(ctx: LowerContext, name: "String" | "Number", operand: TsirExpr, node: Node): Diagnostic | undefined {
  if (isUnknownType(operand.type)) return refuseUnknownUse(ctx, { reason: unknownUseReason(`the argument of \`${name}(…)\``), span: ctxSpan(ctx, node) })
  const kind = implicitToStringKind(ctx, operand.type)
  if (kind === undefined) return undefined
  // T-P6-08: a union of primitive members converts by the kind it holds, which the operand's type does not fix.
  if (kind === TYPEOF_UNION_OPERAND) return refuseExpr(ctx, "TSL-E219", node, `\`${name}(…)\` of a union of primitive members depends on the kind of value it holds: narrow it to one kind with \`typeof\` first`)
  return refuseExpr(ctx, "TSL-E219", node, `\`${name}(…)\` of ${kind} calls its \`toString\` / \`valueOf\` (ECMA-262 ToPrimitive), which the model does not run`)
}
