import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { flatLadderFits } from "../elaboration.ts"
import { arg, bindMonadic, conditionalBinding, declsOf, ifThen, indentBlock, pure, render, tyOf } from "../emission.ts"
import type { Emission, TestEmission } from "../emission.ts"
import { ident, leanIf, paren, raw } from "../leandoc.ts"
import type { DeclarationScope } from "../scope.ts"
import { carrierGuard, readsNarrowed, withMatched } from "../unknown-match.ts"
import type { CarrierGuard } from "../unknown-match.ts"
import { emitTest } from "./conditions.ts"
import { FLAT_CHAIN_MIN, flatChains, thunkList, writesLocal } from "./flat-chains.ts"
import { heldAs } from "./held.ts"
import { landsUnchanged } from "./landing.ts"
import type { Conditional } from "./landing.ts"

/* The conditional `? :`, and a chain of them. */

/** The conditional `? :`. */
export function emitCond(expr: Extract<TsirExpr, { readonly k: "cond" }>, ctx: DeclarationScope): Emission {
  const chain = conditionalRungs(expr, ctx)
  // A constructor test of an `unknown` local whose `then` arm reads it at that kind: a match (T-P0-76).
  const guard = chain === undefined ? carrierGuard(expr.test, ctx) : undefined
  if (guard !== undefined && readsNarrowed(expr.then, guard.id, guard.extractor)) return matchedConditional(expr, guard, ctx)
  // Each branch is a value of the conditional's type: its flow site converts it (`emitExpr`).
  const rungs = (chain ?? [expr]).map((rung) => ({ test: emitTest(rung.test, ctx), then: ctx.emit.expr(rung.then, ctx) }))
  const otherwise = ctx.emit.expr((chain?.at(-1) ?? expr).else, ctx)
  if ([...rungs.slice(1).map((rung) => rung.test), ...rungs.map((rung) => rung.then), otherwise].some((e) => e.bindings.length > 0)) ctx.chosenByStep.add(expr)
  return (chain === undefined ? undefined : flatConditional(expr, rungs, otherwise, ctx)) ?? rungs.reduceRight((rest, rung) => conditional(rung.test, rung.then, rest, expr.type, ctx), otherwise)
}

/** `test ? a : b` where `test` is the constructor test `guard` of an `unknown` local (T-P0-76): a match on the carrier,
 * `a` in the arm of the constructor (where a read of the local at its kind is the payload), `b` in the wildcard arm. With
 * no bindings in either arm it is the term `(match v with | .str s => a | _ => b)`; otherwise a monadic match bound like
 * {@link conditionalBinding}'s `if`. */
function matchedConditional(expr: Extract<TsirExpr, { readonly k: "cond" }>, guard: CarrierGuard, ctx: DeclarationScope): Emission {
  const { pattern, value: a } = withMatched(guard, ctx, () => ctx.emit.expr(expr.then, ctx))
  const b = ctx.emit.expr(expr.else, ctx)
  const subject = ctx.lean.ref(guard.id)
  if (a.bindings.length === 0 && b.bindings.length === 0) {
    return pure(raw(`(match ${subject} with | ${pattern} => ${arg(a.doc)} | _ => ${arg(b.doc)})`))
  }
  ctx.chosenByStep.add(expr)
  const bound = bindMonadic("cond", "", ctx)
  const branch = (e: Emission): string[] => [...e.bindings, `pure ${arg(e.doc)}`]
  return {
    bindings: [`${bound.binding}match ${subject} with`, `  | ${pattern} => do`, ...indentBlock(branch(a), 4), "  | _ => do", ...indentBlock(branch(b), 4)],
    doc: ident(bound.name),
  }
}

/** A conditional from its emissions: `then` and `otherwise` run only on the path that reaches them. */
function conditional(test: TestEmission, then: Emission, otherwise: Emission, type: TsirType, ctx: DeclarationScope): Emission {
  // A conditional whose arms are both the absent value (`cb?.()` over a callback that returns `void`: the present
  // arm's value converts to `none` too) leaves the payload type of its `Option` to nothing: Lean cannot infer it, so
  // the result type is ascribed (T-FLOW-17). Any other conditional has an arm that fixes the type, and is unchanged.
  const absent = [then, otherwise].every((e) => render(e.doc) === "none") && declResolver(declsOf(ctx)).resolve(type).k === "option"
  const [a, b] = absent ? [then, otherwise].map((e) => ({ bindings: e.bindings, doc: raw(`(none : ${tyOf(type, ctx)})`) })) as [Emission, Emission] : [then, otherwise]
  if (a.bindings.length === 0 && b.bindings.length === 0) return { bindings: test.bindings, doc: paren(leanIf(test.doc, a.doc, b.doc)) }
  const bound = bindMonadic("cond", "", ctx)
  const branch = (e: Emission): string[] => [...e.bindings, `pure ${arg(e.doc)}`]
  return { bindings: [...test.bindings, ...conditionalBinding(bound, test.doc, branch(a), branch(b))], doc: ident(bound.name) }
}

interface EmittedConditional {
  readonly test: TestEmission
  readonly then: Emission
}

/** T-P6-234: `a ? x : b ? y : … : z`, flat. Nested, each `if` sits in the `else` of the one before it, and Lean fails at about 100 of
 * them, at about 40 when a term is fallible.
 *  - Terms that are all pure are one term: the first value present in the list of `if a then some x else none`, else `z`. Evaluating
 *    each of them gives the same value as stopping at the first.
 *  - Otherwise it is the flat form of an `else if` ladder (T-OUT-23, `stmt.ts`): the tests are thunks run in order up to the first true
 *    one, and one `match` on its index runs the value it selects.
 *  - `undefined`, and the conditionals are nested, when a test after the first writes a local ({@link writesLocal}), or when the form is
 *    more than Lean compiles ({@link flatLadderFits}): the nested one is then refused for its depth. */
function flatConditional(expr: Conditional, rungs: readonly EmittedConditional[], otherwise: Emission, ctx: DeclarationScope): Emission | undefined {
  const [first, ...later] = rungs.map((rung) => rung.test)
  const values = [...rungs.map((rung) => rung.then), otherwise]
  const lean = tyOf(heldAs(expr, expr.type, ctx), ctx)
  if ([...later, ...values].every((e) => e.bindings.length === 0)) {
    const items = rungs.map(({ test, then }) => render(leanIf(test.doc, raw(`some ${arg(then.doc)}`), ident("none"))))
    return { bindings: first!.bindings, doc: raw(`((_root_.List.findSome? (fun o => o) [${items.join(", ")}] : _root_.Option ${lean}).getD ${arg(otherwise.doc)})`) }
  }
  const arms = values.map((e) => [...e.bindings, `pure (${render(e.doc)} : ${lean})`])
  if (later.some((test) => writesLocal(test.bindings)) || !flatLadderFits(arms)) return undefined
  const selected = bindMonadic("sel", "", ctx)
  const bound = bindMonadic("cond", "", ctx)
  const tests = rungs.map(({ test }, k) => ({ bindings: k === 0 ? [] : test.bindings, value: `(${ifThen(test.doc)} some ${k} else none)` }))
  return {
    bindings: [
      ...first!.bindings,
      ...thunkList(`${selected.binding}_root_.List.findSomeM? (fun x => x ())`, tests),
      `${bound.binding}match ${selected.name} with`,
      ...arms.flatMap((lines, k) => [`  | ${k < rungs.length ? `some ${k}` : "_"} => do`, ...indentBlock(lines, 4)]),
    ],
    doc: ident(bound.name),
  }
}

/** The conditionals of `a ? x : b ? y : … : z`, when they are at least {@link FLAT_CHAIN_MIN}. A conditional joins the chain when it
 * lands in the one before it as it is. */
function conditionalRungs(expr: Conditional, ctx: DeclarationScope): readonly Conditional[] | undefined {
  if (!flatChains.enabled) return undefined
  const rungs = [expr]
  for (let next = expr.else; next.k === "cond" && landsUnchanged(next, ctx); next = next.else) rungs.push(next)
  return rungs.length >= FLAT_CHAIN_MIN ? rungs : undefined
}
