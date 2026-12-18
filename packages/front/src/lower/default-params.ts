import type { Diagnostic, LocalId, Place, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { constantBySpelling } from "@ts-lean/tsir/builtins"
import { certain } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { mapType } from "../types.ts"
import { spanOf } from "../span.ts"
import { bindLocal, freshSynthesizedLocal, refuseExpr, type LowerContext } from "./context.ts"
import { lowerExpr } from "./expr.ts"
import { bindPatternParameter, isBindingPattern, refusePatternForms } from "./stmt.ts"

/** The base of a destructuring parameter's synthesized id (`l:pat'`, T-P6-45): the parameter plays the part of the temp
 * T-P6-19 binds for `const <pattern> = e` (its nested temps are `l:pat'#2`, …). */
const PATTERN_PARAMETER_BASE = "pat"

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
 * (`x: T | null = d`) is `T | null | undefined` at the boundary, the option whose `none` is `both` (T-P6-56): the body
 * binding is then `x' === undefined ? e : x'`, typed `T | null` (`??` would select `e` for `null` too, and only
 * `undefined` selects a default, ECMA-262 §10.2.11). A refused initializer refuses the declaration with its own code and
 * span. */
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
  if (boundary.k !== "option" || boundary.none === "null") {
    return refuseExpr(ctx, "TSL-E230", parameter.name, `parameter \`${name}\` has a default value, but its type does not map to \`T | undefined\` (an \`option\` whose absent value is \`undefined\`): the model cannot test the argument for \`undefined\``)
  }
  // A destructuring parameter with a default (T-P6-45) has no source name: its ids are synthesized from one base, and
  // `name` is the pattern's text, for the messages only.
  const pattern = isBindingPattern(parameter.name)
  const argId = freshSynthesizedLocal(ctx, pattern ? PATTERN_PARAMETER_BASE : name)
  // Lowered before the source name is bound: the initializer sees the earlier parameters only (a later one, or the
  // parameter itself, is a checker error, TS2372/TS2373).
  const init = lowerExpr(ctx, parameter.initializer)
  if ("code" in init) return init
  // The body reads the parameter without `undefined` (the checker removes it), unless the initializer itself may be
  // `undefined` (`x: T | undefined = g()`): then `x' ?? e` is still `T | undefined`.
  const initAdmitsUndefined = init.type.k === "option" || init.type.k === "undef"
  const both = boundary.none === "both"
  const present: TsirType = both ? { k: "option", some: boundary.some, none: "null" } : boundary.some
  const bodyType: TsirType = initAdmitsUndefined ? boundary : present
  const at = spanOf(parameter.name, ctx.sf, ctx.repoRoot)
  const arg: TsirExpr = { k: "var", ref: argId, type: boundary, span: at }
  const initSpan = spanOf(parameter.initializer, ctx.sf, ctx.repoRoot)
  // `T | null | undefined` (T-P6-56): only `undefined` selects the default, so the binding tests it alone; the argument
  // read in the other arm is narrowed to `T | null` (the checker's type of `x` in the body).
  const value: TsirExpr = both
    ? {
        k: "cond",
        test: { k: "eq", strict: true, negate: false, l: arg, r: { k: "libConst", model: constantBySpelling("undefined")!.id as never, type: { k: "undef" }, span: at }, type: { k: "bool" }, span: at },
        then: init,
        else: { ...arg, type: initAdmitsUndefined ? boundary : present },
        type: bodyType,
        span: initSpan,
      }
    : { k: "logic", op: "nullish", l: arg, r: init, type: bodyType, span: initSpan }
  if (pattern) {
    // `([a, b] = d) => …`: `let pat'#2 := pat' ?? d`, which the pattern's names then read (`lowerPatternParameter`).
    const id = freshSynthesizedLocal(ctx, PATTERN_PARAMETER_BASE)
    const synthesized = `${PATTERN_PARAMETER_BASE}'`
    return {
      param: { id: argId, name: synthesized, type: boundary },
      binding: { k: "let", id, name: synthesized, type: bodyType, mutable: false, init: value },
    }
  }
  const id = bindLocal(ctx, parameter.name, name)
  return {
    param: { id: argId, name, type: boundary },
    binding: { k: "let", id, name, type: bodyType, mutable: false, init: value },
  }
}

/** The type at the call boundary of the parameter at `position` of `fn`'s single call signature (`getTypeOfParameter`),
 * the type the function's own `fn` type maps; `undefined` when `fn` has no single signature. The reads are those of
 * `lowerDefaultParameter`, at their own lines: the panic sweep (`lower-panic.test.ts`) faults each line over the first
 * fixture that reaches it, so the defaults keep theirs. */
function signatureParameterType(ctx: LowerContext, fn: Node, position: number) {
  const own = certain(() => ctx.adapter.typeAt(fn))
  const signatures = own === undefined ? [] : (certain(() => ctx.adapter.callSignatures(own)) ?? [])
  return signatures.length === 1 ? certain(() => ctx.adapter.parameterType(signatures[0]!, position)) : undefined
}

/** A parameter whose name is an array or object binding pattern, of a declaration, a method or a lambda (T-P6-45):
 * the parameter at the call boundary and the head bindings its body reads. */
export interface LoweredPatternParameter {
  /** The parameter at the call boundary: synthesized id `l:pat'`, the signature's type of the parameter. */
  readonly param: { readonly id: LocalId; readonly name: string; readonly type: TsirType }
  /** The bindings at the head of the body, in order: with a default, `let pat'#2 := pat' ?? d` first (T-P6-31); then
   * one binding per name of the pattern, read from the parameter (or that binding) exactly as T-P6-19 reads
   * `const <pattern> = pat'`. Every `let` is immutable; the caller makes a name mutable when the body assigns it. */
  readonly head: readonly Extract<TsirStmt, { k: "let" }>[]
}

/** ECMA-262 §10.2.11 binds a destructuring parameter as it binds `const <pattern> = <argument>` (BindingInitialization
 * of the pattern, after the argument's default when it is `undefined`), so the lowering is T-P6-19's: the call passes
 * one argument, held by a synthesized parameter of the signature's parameter type, and the body's head binds the names
 * by index or by key, recursively, in source order, before the body runs. The call sites are unchanged.
 *
 * Refused, located: the pattern forms a destructuring declaration refuses (a default inside the pattern, a rest
 * element, a computed or numeric key), at the element, before anything else; a rest parameter whose name is a pattern
 * (`...[a, b]`), `TSL-E230` at the pattern; a parameter type the mapper refuses, with its refusal; an array pattern over
 * a value that is not an array or a tuple and an object pattern over one that is not a record, `TSL-E230` at the
 * pattern. A pattern with a default composes with T-P6-31 (`([a, b] = d) => …`): the boundary type is `T | undefined`,
 * `pat' ?? d` is bound first, and the pattern reads that binding; its refusals are T-P6-31's. */
export function lowerPatternParameter(
  ctx: LowerContext,
  fn: Node,
  position: number,
  parameter: { readonly name: Node; readonly initializer?: Node; readonly dotDotDotToken?: unknown },
): LoweredPatternParameter | Diagnostic {
  const pattern = parameter.name
  const text = pattern.getText()
  const form = refusePatternForms(ctx, pattern, "parameter")
  if (form !== undefined) return form
  if (parameter.dotDotDotToken !== undefined) {
    return refuseExpr(ctx, "TSL-E230", pattern, `the rest parameter \`...${text}\` destructures the list of the remaining arguments — take the rest as a list, then read its elements`)
  }
  const at = spanOf(pattern, ctx.sf, ctx.repoRoot)
  if (parameter.initializer !== undefined) {
    const defaulted = lowerDefaultParameter(ctx, fn, position, { name: pattern, initializer: parameter.initializer }, text)
    if ("code" in defaulted) return defaulted
    const names = bindPatternParameter(ctx, pattern, { id: defaulted.binding.id, type: defaulted.binding.type, span: at })
    if ("code" in names) return names
    return { param: defaulted.param, head: [defaulted.binding, ...(names as readonly Extract<TsirStmt, { k: "let" }>[])] }
  }
  const declared = signatureParameterType(ctx, fn, position)
  if (declared === undefined) return refuseExpr(ctx, "TSL-E230", pattern, `the destructuring parameter \`${text}\` belongs to a function with no single signature to read its type from`)
  const type = mapType(ctx.types, declared, pattern, 0)
  if ("code" in type) return type
  const id = freshSynthesizedLocal(ctx, PATTERN_PARAMETER_BASE)
  const names = bindPatternParameter(ctx, pattern, { id, type, span: at })
  if ("code" in names) return names
  return { param: { id, name: `${PATTERN_PARAMETER_BASE}'`, type }, head: names as readonly Extract<TsirStmt, { k: "let" }>[] }
}

/** The bindings of `defaults` ahead of `body`, each `mutable` when the body (lambdas included) assigns it: a
 * parameter is a mutable binding in JavaScript (`n = n - 1`), and the translator emits a `let` the body assigns as
 * `let mut`. */
export function prependDefaultBindings(defaults: readonly LoweredDefaultParameter[], body: readonly TsirStmt[]): readonly TsirStmt[] {
  return prependHeadBindings(defaults.map(({ binding }) => binding), body)
}

/** The head bindings of the parameters (T-P6-31's defaults, T-P6-45's pattern names) ahead of `body`, in parameter
 * order, each `mutable` when the body (lambdas included) assigns it. */
export function prependHeadBindings(head: readonly Extract<TsirStmt, { k: "let" }>[], body: readonly TsirStmt[]): readonly TsirStmt[] {
  if (head.length === 0) return body
  const assigned = new Set<LocalId>()
  walkStmts(body, {
    stmt: (statement) => {
      if (statement.k !== "assign") return
      let place: Place = statement.target
      while (place.k !== "local") place = place.base
      assigned.add(place.local)
    },
  })
  return [...head.map((binding) => (assigned.has(binding.id) ? { ...binding, mutable: true } : binding)), ...body]
}
