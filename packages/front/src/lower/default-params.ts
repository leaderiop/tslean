import type { Diagnostic, LocalId, Place, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { certain } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { mapType } from "../types.ts"
import { spanOf } from "../span.ts"
import { bindLocal, freshSynthesizedLocal, refuseExpr, type LowerContext } from "./context.ts"
import { lowerExpr } from "./expr.ts"

/** A parameter with a default value (`function f(x: T = e)`, a lambda's `(x: T = e) => …`, a method's), T-P6-31.
 *
 * ECMA-262 §10.2.11 (FunctionDeclarationInstantiation) binds the parameters left to right; a parameter with an
 * initializer takes the initializer's value when its argument is `undefined` (an omitted argument is `undefined`), and
 * only then: `null` does not select it. The initializer is evaluated at each call, after the parameters before it are
 * bound, so it may read them, and `= []` is a fresh array each call.
 *
 * The lowering is that definition. At the call boundary the parameter is an ordinary parameter of the checker's type
 * of the parameter symbol, `T | undefined` (an `option` whose absent value is `undefined`), under a synthesized id
 * (`l:x'`). The body binds the source name to `x' ?? e`, a `let` at the head of the body, in parameter order: `??`
 * over an `option` whose only absent value is `undefined` tests exactly `x' === undefined`, and `e` is lowered once,
 * where only the earlier parameters are in scope, and evaluated only when that test holds. A call that omits the
 * argument needs no new convention: like an omitted optional parameter (`x?: T`), the translator pads the absent
 * `none` from the callee's signature (T-FLOW-27).
 *
 * Refused, `TSL-E230` at the parameter: a parameter type that does not admit `undefined` as its only absent value at
 * the call boundary (`unknown`, `any`, a type checked without `strictNullChecks`). A type that admits `null` as well
 * (`x: T | null = d`) is `T | null | undefined` at the boundary, `TSL-E123` from the type mapper (the option has one
 * absent value). A refused initializer refuses the declaration with its own code and span. */
export interface LoweredDefaultParameter {
  /** The parameter at the call boundary: synthesized id, the source name, `T | undefined`. */
  readonly param: { readonly id: LocalId; readonly name: string; readonly type: TsirType }
  /** `let x := x' ?? e`, the binding the body reads. Its `mutable` flag is set by the caller once the body is known. */
  readonly binding: Extract<TsirStmt, { k: "let" }>
}

export function lowerDefaultParameter(
  ctx: LowerContext,
  fn: Node,
  position: number,
  parameter: { readonly name: Node; readonly initializer: Node },
  name: string,
): LoweredDefaultParameter | Diagnostic {
  // The type at the call boundary is the signature's parameter type (`getTypeOfParameter`: the declared type plus
  // `undefined` for a parameter with an initializer), the type the function's own `fn` type maps (`types.ts`
  // `mapSignature`), so the definition and every reference to it as a value agree.
  const own = certain(() => ctx.adapter.typeAt(fn))
  const signatures = own === undefined ? [] : (certain(() => ctx.adapter.callSignatures(own)) ?? [])
  const declared = signatures.length === 1 ? certain(() => ctx.adapter.parameterType(signatures[0]!, position)) : undefined
  if (declared === undefined) return refuseExpr(ctx, "TSL-E230", parameter.name, `parameter \`${name}\` has a default value, but its function has no single signature to read its type from`)
  const boundary = mapType(ctx.types, declared, parameter.name, 0)
  if ("code" in boundary) return boundary
  if (boundary.k !== "option" || boundary.none !== "undef") {
    return refuseExpr(ctx, "TSL-E230", parameter.name, `parameter \`${name}\` has a default value, but its type \`${ctx.adapter.typeText(declared)}\` does not map to \`T | undefined\`: the model cannot test the argument for \`undefined\``)
  }
  const argId = freshSynthesizedLocal(ctx, name)
  // Lowered before the source name is bound: the initializer sees the earlier parameters only (a later one, or the
  // parameter itself, is a checker error, TS2372/TS2373).
  const init = lowerExpr(ctx, parameter.initializer)
  if ("code" in init) return init
  // The body reads the parameter without `undefined` (the checker removes it), unless the initializer itself may be
  // `undefined` (`x: T | undefined = g()`): then `x' ?? e` is still `T | undefined`.
  const initType = certain(() => ctx.adapter.typeAt(parameter.initializer))
  const initAdmitsUndefined = initType === undefined || (certain(() => ctx.adapter.unionParts(initType)) ?? [initType]).some((part) => ctx.adapter.typeFacts(part).has("undefined"))
  const bodyType: TsirType = initAdmitsUndefined ? boundary : boundary.some
  const at = spanOf(parameter.name, ctx.sf, ctx.repoRoot)
  const arg: TsirExpr = { k: "var", ref: argId, type: boundary, span: at }
  const value: TsirExpr = { k: "logic", op: "nullish", l: arg, r: init, type: bodyType, span: spanOf(parameter.initializer, ctx.sf, ctx.repoRoot) }
  const id = bindLocal(ctx, parameter.name, name)
  return {
    param: { id: argId, name, type: boundary },
    binding: { k: "let", id, name, type: bodyType, mutable: false, init: value },
  }
}

/** The bindings of `defaults` ahead of `body`, each `mutable` when the body (lambdas included) assigns it: a
 * parameter is a mutable binding in JavaScript (`n = n - 1`), and the translator emits a `let` the body assigns as
 * `let mut`. */
export function prependDefaultBindings(defaults: readonly LoweredDefaultParameter[], body: readonly TsirStmt[]): readonly TsirStmt[] {
  if (defaults.length === 0) return body
  const assigned = new Set<LocalId>()
  walkStmts(body, {
    stmt: (statement) => {
      if (statement.k !== "assign") return
      let place: Place = statement.target
      while (place.k !== "local") place = place.base
      assigned.add(place.local)
    },
  })
  return [...defaults.map(({ binding }) => (assigned.has(binding.id) ? { ...binding, mutable: true } : binding)), ...body]
}
