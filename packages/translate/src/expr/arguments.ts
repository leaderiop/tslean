import { pushAll, unaliased } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { localWriteOf } from "../builders.ts"
import type { LeanDoc } from "../leandoc.ts"
import { storesArgument } from "../library-args.ts"
import { handsFunctionOn } from "../open-functions.ts"
import { inSource, refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { undefinedAt } from "../types.ts"

/* What every kind of call shares: its arguments, the error type it runs at, the write of a local it may not drop. */

export function emitArgs(
  args: readonly TsirExpr[],
  ctx: DeclarationScope,
  library?: Extract<TsirExpr, { readonly k: "extCall" | "libCall" }>,
): { readonly bindings: readonly string[]; readonly argDocs: readonly LeanDoc[] } {
  // `calling` is a property of the CALLEE (T-FLOW-06): a same-program callee's declared parameter type is its own
  // Lean parameter type, so a function value is adapted to the target's arity; a library callee's parameter type is
  // the calling type the member passes (`element, index, array`), while the facade applies the callback to what the
  // chosen form passes (`mapM` or `mapIdxM`, `libCall.form`): the callback keeps its own arity, only its parameter
  // and result types are converted. A function that the member stores has the Lean type of its place, as in a program's
  // own list (T-P6-698).
  // Left-to-right binding order is the JS evaluation order (task
  // instruction 1): each argument's bindings land before the next
  // argument's, even when the final term could reorder them.
  const bindings: string[] = []
  const argDocs: LeanDoc[] = []
  args.forEach((a, i) => {
    const emitted = ctx.emit.expr(a, ctx, { calling: library === undefined || storesArgument(library, i) })
    pushAll(bindings, emitted.bindings)
    argDocs.push(emitted.doc)
  })
  return { bindings, argDocs }
}

/** What stands at a parameter of type `type` that is given nothing: `undefined` there. It is at no flow site, so it is no conversion.
 * No value for a type that has none. */
export function absentArgument(type: TsirType, ctx: DeclarationScope): string | undefined {
  return unaliased(type, ctx.program.facts.types).k === "void" ? "TsLean.JsVoid.dropped" : undefinedAt(type, ctx.program.facts.types)
}

/** The arguments that a call of a function with the parameters `params` leaves out, of which it passes the first `given` (T-FLOW-27,
 * C01.21; D-02 Decision 6: padded from the declared signature, nothing left to Lean's unification). TypeScript lets a call omit trailing
 * optional parameters and trailing required ones of type `void`: each is the absent value `none` of its `Option` type, or the one value of
 * a type that has one (`x?: undefined`, `x?: void`: no option, T-P6-155, T-P6-165; a required `x: void`, T-P6-199). A rest parameter is
 * never omitted (the front packs the trailing arguments into its list, possibly empty). An omitted parameter of any other type
 * (type-checked TypeScript has none) is refused rather than emitted as a short (partial) application; `call` names the call. */
export function omittedArguments(params: readonly TsirType[], given: number, call: () => string, ctx: DeclarationScope): readonly string[] {
  return params.slice(given).map((type, k) => absentArgument(type, ctx) ?? refuse("TSL-E500", `${call()} omits its parameter ${given + k + 1} of ${params.length}, which is not optional (a non-optional parameter has no absent value to pass)`))
}

/** The application of `expr`, a call that can fail. In a block of a carrying `try`, whose steps run at the error type
 * `ε × σ`, one that takes a function or gives one back runs at `ε`, the error type every function has, and the block lifts
 * it like any other step (T-P6-190): Lean would otherwise ask for the function at the block's own. An external call has no
 * place in a `try` (TSL-E239). */
export function atDeclaredError(expr: Extract<TsirExpr, { readonly k: "call" | "libCall" }>, applied: string, ctx: DeclarationScope): string {
  return ctx.carrying && handsFunctionOn(expr, ctx) ? `(${applied} : TsLean.JsResult ${ctx.errName} _)` : applied
}

/** A receiver-mutating call on a bare local that is not a rebinding has no emission (T-P2-31): emitted as a library
 * call, its result is the only thing kept and the update of the local vanishes (the silent drop `TSL-E313` exists for).
 * The front end refuses every such call (`TSL-E313`); this is the translator's own line against a program that
 * carries one anyway (a hand-built TSIR, another producer). */
export function refuseDroppedLocalWrite(expr: TsirExpr, ctx: DeclarationScope): void {
  const write = localWriteOf(expr)
  if (write === undefined) return
  refuse("TSL-E500", `\`${write.owner}#${write.member}\` updates the local ${inSource([write.local])} in place, and is not the update of a local builder this function owns (T-P2-31): its emission would drop the update`)
}
