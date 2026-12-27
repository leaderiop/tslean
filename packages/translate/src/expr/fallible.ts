import { UNKNOWN_TYPE, isUnknownType } from "@ts-lean/tsir"
import type { TsirExpr, TsirStmt } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { declsOf } from "../emission.ts"
import { facadeMonadic } from "../facade.ts"
import type { DeclarationScope } from "../scope.ts"
import { memberTagOf } from "../typeof-unions.ts"
import { isOptionType, readsCarrierElement, tupleOfType, tupleReadNarrows, isUnitType } from "../types.ts"
import type { TypeDecls } from "../types.ts"
import { unknownExtractor } from "../unknown-match.ts"
import { localType } from "./declared-types.ts"

/* Which expressions bind (`←`), and which read the `unknown` carrier at a type that is no kind of it. */

/** `TsirExpr["num"]["op"]` → `TsLean.JsNum` function (1:1 by design; the
 * coverage test asserts every NumOp has a row). `ne` is `strictEq` negated. */
export const NUM_OP_TABLE: Readonly<Record<string, string>> = {
  add: "TsLean.JsNum.add",
  sub: "TsLean.JsNum.sub",
  mul: "TsLean.JsNum.mul",
  div: "TsLean.JsNum.div",
  mod: "TsLean.JsNum.mod",
  neg: "TsLean.JsNum.neg",
  floorDiv: "TsLean.JsNum.floorDiv",
  truncDiv: "TsLean.JsNum.truncDiv",
  lt: "TsLean.JsNum.lt",
  le: "TsLean.JsNum.le",
  gt: "TsLean.JsNum.gt",
  ge: "TsLean.JsNum.ge",
  eq: "TsLean.JsNum.strictEq",
  ne: "TsLean.JsNum.strictEq",
}

export const NUM_OPS: readonly string[] = Object.keys(NUM_OP_TABLE)

/** Every NumOp in the TSIR schema must have a table row. */
export function allNumOpsCovered(schemaOps: readonly string[]): boolean {
  return schemaOps.every((op) => NUM_OP_TABLE[op] !== undefined)
}

const NO_DECLS: TypeDecls = new Map()

/** The operations whose lowering is fallible (bind with `←`). */
export function isMonadic(expr: TsirExpr, decls: TypeDecls = NO_DECLS): boolean {
  switch (expr.k) {
    case "num":
    case "call":
    case "extCall":
      return true
    case "index":
      // A tuple read (through aliases, like `emitIndex`) is the pure projection of a product: it binds only through its
      // operands, or through the narrowing of the member (`getDM`): an optional one read at its value type, or one of type
      // `unknown` read at a kind.
      if (tupleOfType(expr.arr.type, decls) !== undefined) {
        return isMonadic(expr.arr, decls) || isMonadic(expr.index, decls) || tupleReadNarrows(expr, decls) || (readsCarrierElement(expr, decls) && unknownExtractor(expr.type) !== undefined)
      }
      // A property read of an `unknown` value is the fallible `getProp` (T-P0-45).
      if (isUnknownType(expr.arr.type)) return true
      // The read itself is pure (`getIndex` / `get`: an `Option`). It binds only through
      // its operands, or through the narrowing of the option to the element type
      // (`getDM`, which can fail) when the node's type is not itself optional. An element of `unknown` values is the
      // carrier: only its narrowing to a kind can fail (at a type that is no kind it is the carrier too, `testedCarrier`).
      if (readsCarrierElement(expr, decls)) return isMonadic(expr.arr, decls) || isMonadic(expr.index, decls) || unknownExtractor(expr.type) !== undefined
      return isMonadic(expr.arr, decls) || isMonadic(expr.index, decls) || !(isOptionType(expr.type) || isUnitType(expr.type))
    case "libCall":
      return facadeMonadic(expr, declResolver(decls))
    case "rel":
      // Two strings are the pure code-unit order; any other pair goes through ToNumeric (`emitRel`).
      return isMonadic(expr.l, decls) || isMonadic(expr.r, decls) || !(isStringOperand(expr.l, decls) && isStringOperand(expr.r, decls))
    default:
      return false
  }
}

/** Does `expr` read an `unknown` value in place (an element, a tuple member, a property) at a type that is no kind of the carrier
 * (`{}`, `{} | null` or `{} | undefined`: what an earlier test of the same read leaves)? */
function readsCarrierOffKind(expr: TsirExpr, decls: TypeDecls): boolean {
  return expr.k === "index" && readsCarrierElement(expr, decls) && unknownExtractor(expr.type) === undefined
}

/** Does `const x = xs[0]` name the carrier (T-P6-198)? Its initialiser reads the carrier at a type that is no kind of it. The name
 * then holds the carrier, as one declared `unknown` does: its tests ask the carrier ({@link testedCarrier}), a read at a kind is
 * extracted from it, and a read at any other type has no emission (`narrow`). A `let` may be assigned a value of the recorded type,
 * which is no carrier: it is not one of these. */
export function namesCarrier(stmt: Extract<TsirStmt, { readonly k: "let" }>, decls: TypeDecls): boolean {
  return !stmt.mutable && stmt.init !== null && readsCarrierOffKind(stmt.init, decls)
}

/** The operand of a nil test, of a `typeof` or of `Array.isArray`, and a value that lands at an `unknown` place, when it is a read of
 * the carrier at a type that is no kind of it (T-P6-175, T-P6-198): an element, a tuple member or a property in place, or a name
 * bound to one ({@link namesCarrier}). The consumer takes any value, so the read is typed at the carrier itself, as a local and
 * a field are. Any other operand, and any other use of such a read, is as recorded. */
export function testedCarrier(expr: TsirExpr, ctx: DeclarationScope): TsirExpr {
  const named = expr.k === "var" && unknownExtractor(expr.type) === undefined && holdsCarrier(String(expr.ref), ctx)
  return named || readsCarrierOffKind(expr, declsOf(ctx)) ? { ...expr, type: UNKNOWN_TYPE } : expr
}

/** Is the variable `id` declared at the carrier? */
export function holdsCarrier(id: string, ctx: DeclarationScope): boolean {
  const declared = localType(id, ctx)
  return declared !== undefined && isUnknownType(declared)
}

/** Whether a `rel` operand is a string (a `string`, a string literal, a string enum, through aliases; a union of primitive
 * members has no `typeof` tag of its own): `emitRel`'s pure case. */
function isStringOperand(side: TsirExpr, decls: TypeDecls): boolean {
  const type = side.k === "lit" && typeof side.value === "string" ? ({ k: "lit", value: side.value } as const) : declResolver(decls).resolve(side.type)
  return memberTagOf(type, decls) === "string"
}
