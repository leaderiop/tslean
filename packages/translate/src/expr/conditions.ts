import { logicLeftFlows } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { answering, arg, bindMonadic, conditionalBinding, declsOf, render, sameText } from "../emission.ts"
import type { ConversionOverride, Emission, TestEmission } from "../emission.ts"
import { binop, decided, ident, paren, raw } from "../leandoc.ts"
import { TranslatorRefusal } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { isBoolType } from "./declared-types.ts"
import { heldType, testsHeldUnion } from "./claims.ts"
import { heldAs } from "./held.ts"
import { emitOperand } from "./operand.ts"
import { testDoc, truthiness } from "./truthiness.ts"

/* A value read only for its truthiness: every tested position. */

/** A condition (`if`, a loop test, `? :`, the operand of `!`, an operand of such a condition), read only for its
 * truthiness, as a Lean `Bool` emission (T-P6-50). It is {@link testDoc} of the emitted value, except for a `&&` / `||`
 * over operands that are not both booleans whose VALUE has no emission (the operands have no single Lean carrier,
 * `n && b`, refused TSL-E500): ToBoolean of `a && b` is `ToBoolean(a) && ToBoolean(b)`, and of `a || b`
 * `ToBoolean(a) || ToBoolean(b)` (ECMA-262 §13.13.1), with `b` evaluated only when `a` does not decide (`boolLogic`), so
 * no carrier of the value is needed: each operand is a condition itself, taken at its own type (not converted to the
 * expression's). A value form that emits is kept as it is (the output of every function that emitted before is
 * unchanged); a read of the value itself (a binding, a return, an argument) never comes here and stays refused. */
export function emitTest(expr: TsirExpr, ctx: DeclarationScope, override: ConversionOverride = {}): TestEmission {
  return conditionOf(expr, ctx, override, true)
}

/** {@link emitTest} of `expr`; `outer` when the test is the condition of the consumer itself (an `if`, `? :`, a loop
 * test, `!`), not an operand of the condition form. */
function conditionOf(expr: TsirExpr, ctx: DeclarationScope, override: ConversionOverride, outer: boolean): TestEmission {
  const asValue = (): TestEmission => {
    const e = emitOperand(expr, ctx, { ...override, held: true })
    const test = testDoc(e.doc, heldType(expr, ctx), ctx)
    // An identifier is a name the value's own bindings bind by `←` (a source variable is emitted `raw`): a fallible
    // `&&` / `||` VALUE over a union (`let and_N ← if …`) may get its type from Lean only after the condition is
    // elaborated, and a statement or term `if` then elaborates the bare `match` of its truthiness against `Prop` and
    // fails `Decidable (match and_N …)` (T-P6-61). The ascription keeps it the `Bool` it is, as the condition form's left
    // operand (T-P6-50 F1). An operand of the condition form is a `Bool` argument of `&&` / `||` or of `pure`, or is
    // ascribed there (`boolLogic`), so its text is unchanged; a pure value is a term, and its text is unchanged too.
    const bound = outer && e.doc.k === "ident" && !isBoolType(expr.type)
    return answering(expr, e, { bindings: e.bindings, doc: bound ? decided(raw(`(${render(test)} : Bool)`)) : test }, ctx)
  }
  if (expr.k !== "logic" || expr.op === "nullish") return asValue()
  // Only the truthiness of a `&&` / `||` over a narrowed option of a union (`x || y`, T-P6-92) is read: the condition form,
  // each operand tested where it is held, needs no narrowing of the payload (`narrowedPayload`, a fallible binding).
  // So it is with an `&&` that yields its left operand for a nil only (`u && n`): its value would ask what a type predicate claims of a
  // present `u`, and the test does not (`model-run/expr/logic.ts#testsHeld`).
  if (!testsHeldUnion(expr, ctx) && !holdsNilOnly(expr, ctx)) {
    try {
      return asValue()
    } catch (error) {
      if (!(error instanceof TranslatorRefusal && error.code === "TSL-E500")) throw error
    }
  }
  const l = conditionOf(expr.l, ctx, { to: expr.l.type }, false)
  const r = conditionOf(expr.r, ctx, { to: expr.r.type }, false)
  // A fallible right operand puts the left test in a term-mode `if` (`boolLogic`'s `conditionalBinding`), where Lean
  // elaborates a bare `match` (a number's or a union's truthiness) against `Prop` and fails `Decidable (match …)`: the
  // ascription keeps it the `Bool` it is (review F1). An `&&` / `||` of two terms needs none (its arguments are `Bool`).
  const left: TestEmission = r.bindings.length === 0 ? l : { bindings: l.bindings, doc: decided(raw(`(${render(l.doc)} : Bool)`)) }
  return boolLogic(expr.op, left, r, ctx)
}

/** Is `a && b` an `a` of another Lean type than the result, whose one falsy value is its nil, which the result holds as its own
 * (`o && [1]`, of an option of a record, a list or a map; T-P6-334)? */
export function yieldsNilOnly(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope): boolean {
  if (expr.op !== "and" || logicLeftFlows(expr) || sameText(expr.l.type, expr.type, ctx)) return false
  const types = declResolver(declsOf(ctx))
  const [from, into] = [types.resolve(heldAs(expr.l, expr.l.type, ctx)), types.resolve(heldAs(expr, expr.type, ctx))]
  return from.k === "option" && into.k === "option" && from.none === into.none && truthiness("v", from.some, ctx) === "true"
}

/** Does the `&&` / `||` `expr` hold one that {@link yieldsNilOnly}, itself included? */
const holdsNilOnly = (expr: TsirExpr, ctx: DeclarationScope): boolean =>
  expr.k === "logic" && expr.op !== "nullish" && (yieldsNilOnly(expr, ctx) || holdsNilOnly(expr.l, ctx) || holdsNilOnly(expr.r, ctx))

/** `a || b` / `a && b` over boolean operands, a boolean too, from the operands' emissions: `b` runs only on the path that reaches it. */
export function boolLogic(op: "and" | "or", l: TestEmission, r: TestEmission, ctx: DeclarationScope): TestEmission {
  if (r.bindings.length === 0) {
    return { bindings: l.bindings, doc: decided(paren(binop(op === "and" ? "&&" : "||", l.doc, r.doc))) }
  }
  const bound = bindMonadic(op, "", ctx)
  const rLines = [...r.bindings, `pure ${arg(r.doc)}`]
  const [thenLines, elseLines] = op === "and" ? [rLines, ["pure false"]] : [["pure true"], rLines]
  return { bindings: [...l.bindings, ...conditionalBinding(bound, l.doc, thenLines, elseLines)], doc: decided(ident(bound.name)) }
}
