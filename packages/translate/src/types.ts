import { isUnknownType, unaliased } from "@ts-lean/tsir"
import { isRegExpValueType } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import type { LeanNames } from "./lean-names.ts"

/** TSIR type → Lean type text (T-P2-03 mapping, T-P2-09-F3).
 *
 * One mapper serves function signatures, structure fields, `let` types and
 * the corpus externals, so a value's Lean type is the same wherever it
 * appears:
 *
 *   num → `TsLean.JsNum`      str → `TsLean.JsString`   bool → `Bool`
 *   bigint → `Int`            undef/null/void → `Unit`
 *   lit "s" / 1 / true → the carrier of the literal (JsString/JsNum/Bool)
 *   array → `List T`          tuple → `T × U`           option → `Option T`
 *   map → `TsLean.JsMap V`    set → `TsLean.JsSet`
 *   fn → `A → B → TsLean.JsResult ε R` (lambdas are emitted in `JsResult`);
 *        no parameter → `Unit → TsLean.JsResult ε R` (a thunk: its body runs
 *        at each call, never where it is created)
 *   ref → the declared record/enum/alias/union name, qualified by its
 *         module (`<Root>.<M>.Record_X`, `<Root>.<M>.Enum_X`…; `LeanNames.ref`)
 *   opaque `unknown` → `TsLean.Unknown` (an inspected `unknown` value, T-P0-45, `lean/TsLean/Value.lean`)
 *   opaque `es/RegExp` → `TsLean.RegExp` (a regular-expression value, T-P6-07, `lean/TsLean/Regex.lean`)
 *   lib / opaque → `TsLean.TslValue` (uninterpreted in v0; a residual class)
 */

/** Declarations visible to the type mapper, by TSIR type id. */
export type TypeDecls = ReadonlyMap<string, TsirTypeDecl>

export interface TypeContext {
  /** Declarations, to name a `ref` by its kind. Absent: refs are records. */
  readonly decls?: TypeDecls | undefined
  /** Every type declaration of the program, by id: names the kind of a `ref`
   * to another module's declaration (T-P2-55). */
  readonly program?: TypeDecls | undefined
  /** Error-type variable in scope for `fn` types (`ε`); absent: `TsLean.TslValue`. */
  readonly err?: string
  /** The names of the translation (`lean-names.ts`): spells a `ref`. */
  readonly names: LeanNames
  /** Override the Lean text of a `ref` (used to name a record by its
   * canonical shape, `shapes.ts`). Absent: `LeanNames.ref` by declaration kind. */
  readonly refLean?: (declId: string) => string
}

const SCALARS: Readonly<Record<string, string>> = {
  num: "TsLean.JsNum",
  bigint: "Int",
  str: "TsLean.JsString",
  bool: "Bool",
  undef: "Unit",
  null: "Unit",
  void: "Unit",
}

/** Lean type text for `type`; compound types are parenthesized so the text
 * can be an application argument. */
export function leanType(type: TsirType, ctx: TypeContext): string {
  const scalar = SCALARS[type.k]
  if (scalar !== undefined) return scalar
  switch (type.k) {
    case "lit":
      return typeof type.value === "string" ? "TsLean.JsString" : typeof type.value === "number" ? "TsLean.JsNum" : "Bool"
    case "ref": {
      if (ctx.refLean !== undefined) return ctx.refLean(type.decl)
      const decl = ctx.decls?.get(type.decl) ?? ctx.program?.get(type.decl)
      return ctx.names.ref(type.decl, decl?.k)
    }
    case "array":
      return `(List ${leanType(type.elem, ctx)})`
    case "tuple":
      return type.elems.length === 0 ? "Unit" : `(${type.elems.map((e) => leanType(e, ctx)).join(" × ")})`
    case "option":
      // One `none` stands for one absent value; `null === undefined` is false,
      // so a type holding both has no `Option` carrier (front-end: TSL-E123).
      if (type.none === "both") throw new Error("ts-lean internal error: an option whose none is both null and undefined has no Lean carrier (the front-end refuses it, TSL-E123)")
      return `(Option ${leanType(type.some, ctx)})`
    case "map":
      return `(TsLean.JsMap ${leanType(type.value, ctx)})`
    case "set":
      return "TsLean.JsSet"
    case "fn": {
      const err = ctx.err ?? "TsLean.TslValue"
      // A function of no parameter is a function of `Unit`, like the lambda
      // `fun () => do …` that builds one (T-P2-38): a bare `JsResult` value
      // would be computed where the function is created.
      const params = type.params.length === 0 ? ["Unit"] : type.params.map((p) => leanType(p, ctx))
      return `(${[...params, `TsLean.JsResult ${err} ${leanType(type.result, ctx)}`].join(" → ")})`
    }
    default:
      // A regular-expression value (T-P6-07): the modelled `TsLean.RegExp` (`lean/TsLean/Regex.lean`).
      if (isRegExpValueType(type)) return "TsLean.RegExp"
      return isUnknownType(type) ? "TsLean.Unknown" : "TsLean.TslValue"
  }
}

/** Is this TSIR type modelled as `Option _` (a union with undefined/null)? */
export function isOptionType(type: TsirType): boolean {
  return type.k === "option"
}

/** Types whose value is the unit (`undefined`/`null`/`void`). */
export function isNilType(type: TsirType): boolean {
  return type.k === "undef" || type.k === "null" || type.k === "void"
}

/** The tuple a type is, looking through aliases (`undefined` when it is not one; an option of a tuple is not). */
export function tupleOfType(type: TsirType, decls: TypeDecls): Extract<TsirType, { readonly k: "tuple" }> | undefined {
  const resolved = unaliased(type, decls)
  return resolved.k === "tuple" ? resolved : undefined
}

/** A literal-index read of a tuple (`t[k]`) whose member is an `Option` read at its value type: the checker narrowed it
 * (`t[0] === undefined ? … : t[0]`), and Lean's `Option` does not follow narrowing, so the read unwraps the projection
 * (`.getDM`) like a narrowed local, record field or array element. `false` when the node is not such a read. */
export function tupleReadNarrows(expr: TsirExpr, decls: TypeDecls): boolean {
  if (expr.k !== "index" || tupleOfType(expr.arr.type, decls) === undefined) return false
  const tuple = tupleOfType(expr.arr.type, decls)!
  const k = expr.index.k === "lit" && typeof expr.index.value === "number" ? expr.index.value : undefined
  if (k === undefined || !Number.isInteger(k) || k < 0 || k >= tuple.elems.length) return false
  const member = unaliased(tuple.elems[Object.is(k, -0) ? 0 : k]!, decls)
  return isOptionType(member) && !isOptionType(unaliased(expr.type, decls)) && !isNilType(unaliased(expr.type, decls))
}
