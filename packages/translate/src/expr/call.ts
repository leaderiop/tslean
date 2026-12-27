import type { Place, TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { backwardCallee, postTerm, writeBacksOf } from "../backward-mode.ts"
import { NARROW_FAIL } from "../convert.ts"
import { isEffectScope } from "../effect-types.ts"
import { effectCallLift } from "../effect.ts"
import { arg, bindMonadic, declsOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { isUnplaced } from "../held-types.ts"
import { ident } from "../leandoc.ts"
import { assignPlace } from "../place-text.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { atDeclaredError, emitArgs } from "./arguments.ts"
import { claimedResult } from "./claims.ts"
import { bothOption, localType, moduleFunctionSig, presentType } from "./declared-types.ts"
import { holdsCarrier } from "./fallible.ts"
import { optionRef } from "./narrowing.ts"
import { claimsAnotherKind, refuseKind } from "./type-relations.ts"

/** The call of a function of the program, or of a function value. */
export function emitCall(expr: Extract<TsirExpr, { readonly k: "call" }>, ctx: DeclarationScope): Emission {
  const callee = String(expr.callee)
  const name = ctx.lean.local(callee)
  // The callee is no expression of its own: a value of another kind that a type predicate claims is a function is refused here (T-P6-251).
  const stored = localType(callee, ctx)
  const [value, called] = [stored === undefined ? undefined : presentType(stored, ctx), { k: "fn", params: [], result: expr.type, throws: null } as const]
  if (value !== undefined && claimsAnotherKind(value, called, ctx)) return refuseKind(value, called, ctx)
  if (isUnplaced(expr)) return refuse("TSL-E500", `the call of \`${name}\` has no emission: a type predicate or a type claims that it takes its arguments in another way than it is declared, and they have no place in the parameters it declares`)
  // A local callee (`l:f`, a lambda bound in the body) is never a module
  // function, even when one has the same spelling (T-P0-54).
  const { bindings, argDocs } = emitArgs(expr.args, ctx)
  // A callee of an `Option` type (an optional function parameter, a local read from an index, `Map#get`, `find`
  // or a property, a `for…of` binding, a module constant) is applied only once the checker narrowed it to the
  // function (`g === undefined ? -1 : g(n)`), and Lean's `Option` does not follow narrowing: it is unwrapped like
  // a narrowed variable, so a wrong narrowing is a model failure, never a skipped call or a default (T-FLOW-17).
  // The arguments are evaluated first: JavaScript evaluates them before it finds that the callee is not callable.
  // A callee declared `F | null | undefined` (`TsLean.Nilable`, T-P6-56) is unwrapped through `val?` (either nil a
  // narrowing failure, as for an `Option`).
  const calleeDeclared = localType(callee, ctx)
  // No constructor of the carrier holds a function to apply (T-P6-198: a name a type predicate claims is one).
  if (holdsCarrier(callee, ctx)) return refuse("TSL-E500", `a call of \`${name}\`, which holds an \`unknown\` value, has no emission: the carrier holds no function`)
  const calleeRef = calleeDeclared !== undefined && bothOption(calleeDeclared, ctx) !== undefined ? `(TsLean.Nilable.val? ${optionRef(callee, ctx)})` : optionRef(callee, ctx)
  const unwrapped = optionCallee(callee, ctx) ? bindMonadic(`${name}_some`, `${calleeRef}.getDM (${NARROW_FAIL})`, ctx) : undefined
  assertCalleeApplicable(callee, unwrapped !== undefined, ctx)
  const calleeBindings = unwrapped === undefined ? [] : [unwrapped.binding]
  // A callee that a local or a module constant holds is a function VALUE: with no argument it is applied to `()`
  // (a module function of no parameter is a `def` with no binder, called as it is; T-P2-38, T-P6-259).
  // A trailing parameter the call omits is passed as its absent value (T-FLOW-27, `omittedArguments`): the
  // Lean function takes every declared parameter, and a short application is a partial one Lean rejects.
  const omitted = omittedArguments(callee, expr.args.length, ctx)
  // Inside an Effect computation a JavaScript exception is a defect (EL-COMP-011 §2): the call is lifted, or refused
  // when its exception could not be routed there (`effect.ts`, T-P5-03b).
  const effectLift = isEffectScope(ctx) ? effectCallLift(callee, ctx) : null
  if (isEffectScope(ctx) && backwardCallee(callee, ctx.program) !== undefined) {
    return refuse("TSL-E500", `a call of the backward function \`${callee}\` inside an Effect computation has no emission (its written-back parameters cannot ride the effect's channels)`)
  }
  const unit = expr.args.length === 0 && omitted.length === 0 && calleeDeclared !== undefined ? ["()"] : []
  const applied = [unwrapped === undefined ? ctx.lean.ref(callee) : unwrapped.name, ...clockArgument(callee, ctx), ...argDocs.map(arg), ...omitted, ...unit].join(" ")
  // A callee emitted in backward mode returns its mutated parameters: settle the call, write them back (T-OUT-03).
  if (backwardCallee(callee, ctx.program) !== undefined) {
    return emitSettledCall(applied, name, [...bindings, ...calleeBindings], writeBacksOf(expr, ctx.program), ctx)
  }
  // Inside a backward function a forward call at an error type of its own carries the function's post-state on its throw.
  // The refusal of a lambda built before a write asks the same (`backward-mode.ts#throwsWithPost`).
  const lifted = ctx.backward !== null && ctx.program.fixedError(callee)
  // A function held by a local, or whose error type is fixed, runs at an error type of its own already.
  const own = callee.startsWith("l:") || ctx.program.fixedError(callee)
  const bound = bindMonadic(name, lifted ? `TsLean.Backward.lift (${applied}) ${postTerm(ctx.backward!, ctx)}` : effectLift !== null ? effectLift(applied) : own ? applied : atDeclaredError(expr, applied, ctx), ctx)
  const result = claimedResult(expr, ctx)?.(bound.name)
  const checked = result === undefined ? undefined : bindMonadic(`${name}_result`, result, ctx)
  return { bindings: [...bindings, ...calleeBindings, bound.binding, ...(checked === undefined ? [] : [checked.binding])], doc: ident((checked ?? bound).name) }
}

/** The clock argument of a call: the reads below the call's own site for a callee that reads the clock (its first
 * parameter), nothing for any other. Taken after the arguments are emitted: they are evaluated first. */
function clockArgument(callee: string, ctx: DeclarationScope): readonly string[] {
  if (!ctx.program.clockReaders.has(callee)) return []
  if (ctx.clock === null) throw new Error(`ts-lean internal error: a call of \`${callee}\`, which reads the clock, in a declaration with no clock`)
  return [`(TsLean.JsDate.Clock.sub ${ctx.clock.name} ${ctx.clock.site()})`]
}

/** Does a call of `id` apply a value of an `Option` type (aliases followed)? Keyed by the DECLARED type of the callee,
 * never by how it was initialised (T-FLOW-17): the type is what Lean elaborates. */
function optionCallee(id: string, ctx: DeclarationScope): boolean {
  const declared = localType(id, ctx)
  return declared !== undefined && declResolver(declsOf(ctx)).resolve(declared).k === "option"
}

/** The invariant of the class (T-FLOW-17): no emitted application has an `Option` head. The head is the callee's
 * declared type, unwrapped one layer when {@link optionCallee} bound the payload; whatever is still an option here
 * (the unwrap was not applied, or the callee is an option of an option) would be `Function expected` in Lean, accepted
 * at translate time and rejected only by `lake env lean`. */
function assertCalleeApplicable(id: string, unwrapped: boolean, ctx: DeclarationScope): void {
  const declared = localType(id, ctx)
  if (declared === undefined) return
  const types = declResolver(declsOf(ctx))
  const resolved = types.resolve(declared)
  const head = unwrapped && resolved.k === "option" ? types.resolve(resolved.some) : resolved
  if (head.k === "option") {
    throw new Error(`ts-lean internal error: the call of ${id} applies a value of an Option type${unwrapped ? " (an option of an option)" : " without unwrapping it"}`)
  }
}

/** The declared parameter types of a program callee: a module function's signature, or the `fn` type of a local or a
 * module constant (unwrapped one layer when it is an `Option`, the callee {@link optionCallee} unwraps). `undefined`
 * when the callee's declared type is not a function type the translator can read. */
function calleeParams(id: string, ctx: DeclarationScope): readonly TsirType[] | undefined {
  const sig = moduleFunctionSig(id, ctx)
  if (sig !== undefined) return sig.params
  const declared = localType(id, ctx)
  if (declared === undefined) return undefined
  const types = declResolver(declsOf(ctx))
  const resolved = types.resolve(declared)
  const fn = resolved.k === "option" ? types.resolve(resolved.some) : resolved
  return fn.k === "fn" ? fn.params : undefined
}

/** The arguments a program call omits (T-FLOW-27, C01.21; D-02 Decision 6: padded from the callee's declared
 * signature, nothing left to Lean's unification). TypeScript lets a call omit trailing optional parameters and trailing
 * required ones of type `void`, whose value is `undefined`: each is the absent value `none` of its `Option` type, or the
 * one value of a type that holds only `undefined` (`x?: undefined`, `x?: void`: no option, T-P6-155, T-P6-165; a required
 * `x: void`, T-P6-199). A rest parameter is never omitted (the front packs the trailing arguments into its list, possibly
 * empty). An omitted parameter of any other type (type-checked TypeScript has none) is refused rather than emitted as a
 * short (partial) application. */
function omittedArguments(callee: string, given: number, ctx: DeclarationScope): readonly string[] {
  const params = calleeParams(callee, ctx)
  if (params === undefined || given >= params.length) return []
  const types = declResolver(declsOf(ctx))
  return params.slice(given).map((type, k) => {
    const resolved = types.resolve(type)
    if (resolved.k === "undef" || resolved.k === "void") return "()"
    if (resolved.k !== "option") {
      return refuse("TSL-E500", `the call of \`${ctx.lean.local(callee)}\` omits its parameter ${given + k + 1} of ${params.length}, which is not optional (a non-optional parameter has no absent value to pass)`)
    }
    // `x?: T | null` (T-P6-56): the omitted argument is the carrier's own `undefined`.
    return resolved.none === "both" ? "TsLean.Nilable.undef" : "none"
  })
}

/** A call of a backward function (T-OUT-03, `backward-mode.ts`): `TsLean.Backward.settle` turns its completion and its
 * JavaScript throw into values carrying the callee's post-state, which is written back into each argument that is a
 * place (a fresh allocation or a literal is not one: nobody can observe its update). Then the call continues with the
 * result, or rethrows the error: in a backward caller with the caller's own post-state (`throwJs (e, post)`). */
function emitSettledCall(applied: string, base: string, argumentBindings: readonly string[], writes: readonly (Place | null)[], ctx: DeclarationScope): Emission {
  const settled = ctx.names.fresh("out")
  const result = ctx.names.fresh(base)
  const value = ctx.names.fresh("res")
  const error = ctx.names.fresh("err")
  const pattern = (): string => {
    const names = writes.map((place) => (place === null ? "_" : ctx.names.fresh("post")))
    return names.length === 1 ? names[0]! : `(${names.join(", ")})`
  }
  const arm = (constructor: string, first: string, post: string, last: string): readonly string[] => {
    const names = post.startsWith("(") ? post.slice(1, -1).split(", ") : [post]
    const written = writes.flatMap((place, i) => (place === null ? [] : [assignPlace(place, names[i]!, ctx)]))
    return [`  | ${constructor} (${first}, ${post}) => do`, ...[...written, last].map((l) => `      ${l}`)]
  }
  const okPost = pattern()
  const errPost = pattern()
  const rethrow = ctx.backward === null ? `throwJs ${error}` : `throwJs (${error}, ${postTerm(ctx.backward, ctx)})`
  const binding = [
    `let ${settled} ← TsLean.Backward.settle (${applied})`,
    `let ${result} ← match ${settled} with`,
    ...arm(".ok", value, okPost, `pure ${value}`),
    ...arm(".error", error, errPost, rethrow),
  ].join("\n")
  return { bindings: [...argumentBindings, binding], doc: ident(result) }
}
