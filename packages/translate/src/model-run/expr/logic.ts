import { logicLeftFlows, recordOf } from "@ts-lean/tsir"
import type { TsirExpr, TsirType, Walk } from "@ts-lean/tsir"
import { consumedAt } from "../../expr.ts"
import { memberTagOf, typeofUnionOf } from "../../typeof-unions.ts"
import { constantsOf, unionOf } from "../../unions.ts"
import { leanTypeOf, namesOf } from "../questions.ts"
import { ev } from "../evaluation.ts"
import { branch, choose, operates } from "./branches.ts"
import { present, storedType, tagHeld, tagOf } from "../places.ts"
import type { Run } from "../run.ts"
import { isNil } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"
import type { ConversionOverride } from "../../emission.ts"

/** `&&`, `||` and `??`. */

/** Is each operand of the tested `&&` / `||` `e` tested where it is held (`expr/conditions.ts#conditionOf`)? So it is when one is an option
 * of a union of primitive members the checker narrowed (`expr/claims.ts#testsHeldUnion`), and when the value of `e` has no emission. */
function testsHeld(run: Run, e: TsirExpr, scope: Scope): boolean {
  return readsHeldUnion(run, e, scope) || !hasValue(run, e, scope)
}

/** Is an operand of `e`, at any depth, an option of a union of primitive members? */
function readsHeldUnion(run: Run, e: TsirExpr, scope: Scope): boolean {
  if (e.k === "logic") return readsHeldUnion(run, e.l, scope) || readsHeldUnion(run, e.r, scope)
  const stored = storedType(run, e, scope)
  return stored !== undefined && run.types.resolve(e.type).k === "option" && typeofUnionOf(present(run, stored), run.program.facts.types) !== undefined
}

/** Has the VALUE of the operand `e` an emission? An `&&` / `||` has none where its left operand does not land
 * ({@link logicLands}) or its right one does not convert to the result ({@link converts}): the checker types `a || b` with an `a`
 * that is never falsy as `a` alone, whatever `b` is. A read has none where it is narrowed to a {@link mergedMember}. */
function hasValue(run: Run, e: TsirExpr, scope: Scope): boolean {
  if (e.k !== "logic") {
    const stored = storedType(run, e, scope)
    return stored === undefined || !mergedMember(run, present(run, stored), present(run, e.type))
  }
  // A `??` with no value has no emission in a test either (`expr/conditions.ts#conditionOf`): the function is refused before it is run.
  return e.op === "nullish" || (logicLands(run, e) && run.evaluators.converts(e.r.type, e.type, scope.home, run.program, namesOf(run)) && hasValue(run, e.l, scope) && hasValue(run, e.r, scope))
}

/** Is `read` an intersection of a variant of the tagged union `from` with a record the union does not hold? Its value whole has
 * no emission (`expr/narrowing.ts#memberNarrowing`). A record that only spells the variant's constants out has one (`expr/narrowing.ts#classNarrowing`). */
function mergedMember(run: Run, from: TsirType, read: TsirType): boolean {
  const decls = run.program.facts.types
  const union = unionOf(from, decls)
  if (union === undefined) return false
  const tag = tagOf(run, read, union)
  const variant = union.variants.find((v) => v.tag === tag)
  if (variant === undefined) return false
  const constants = constantsOf({ k: "ref", decl: variant.record }, decls)
  if ([...constantsOf(read, decls)].some(([name, said]) => constants.get(name) !== said)) return true
  const fields = (type: TsirType): string[] =>
    recordOf(type, decls)!.fields.filter((f) => constants.get(f.name) === undefined || constants.get(f.name) !== tagHeld(run, type, f.name)).map((f) => `${f.name} ${f.optional} ${leanTypeOf(run, f.type)}`).sort()
  return fields(read).join() !== fields({ k: "ref", decl: variant.record }).join()
}

/** Has the VALUE of the `&&` / `||` `e` an emission? The left operand must be held in the result's Lean type: the rules are
 * those of `expr/logic.ts#valueLogic`, `#landedTest` and `#nilableLogic`, read on the types alone. */
function logicLands(run: Run, e: Extract<TsirExpr, { readonly k: "logic" }>): boolean {
  const decls = run.program.facts.types
  const [from, to] = [e.l.type, e.type]
  const both = (t: TsirType): boolean => {
    const resolved = run.types.resolve(t)
    return resolved.k === "option" && resolved.none === "both"
  }
  // Either nil of a `T | null | undefined` selects the right of an `||`; an `&&` yields it, so its result holds both.
  if (both(from)) return !both(to)
  const same = (a: TsirType, b: TsirType): boolean => leanTypeOf(run, a) === leanTypeOf(run, b)
  // The left of an `&&` is converted to the result only where it is a boolean and the result is not.
  if (!logicLeftFlows(e)) return same(from, to)
  // Held as itself, or as the member of its kind of a union of primitive members.
  const heldAt = (own: TsirType, carrier: TsirType): boolean => {
    if (same(own, carrier)) return true
    const [union, tag] = [typeofUnionOf(carrier, decls), memberTagOf(own, decls)]
    return union !== undefined && tag !== undefined
  }
  // An option on the left of an `||` whose result is none: its present value is the result.
  if (from.k === "option" && to.k !== "option") return heldAt(from.some, to)
  const at = run.types.resolve(to)
  return heldAt(from, to) || (at.k === "option" && heldAt(from, at.some))
}

export function* evalLogic(run: Run, e: Extract<TsirExpr, { readonly k: "logic" }>, scope: Scope, fr: Frame, use: ConversionOverride): Walk<Value> {
  const tested = use.held === true && e.op !== "nullish" && testsHeld(run, e, scope)
  const to = consumedAt(e, run.types)
  const [l, own] = yield* run.apart(ev(run, e.l, scope, fr, { held: tested, lands: false, ...(to === undefined ? {} : { to }) }))
  run.hold(own)
  const evaluateRight = e.op === "and" ? run.test(l) : e.op === "or" ? !run.test(l) : isNil(l)
  if (evaluateRight) return yield* branch(run, e.r, scope, fr, operates(e.r), { held: tested })
  choose(run, own, operates(e.r))
  return l
}
