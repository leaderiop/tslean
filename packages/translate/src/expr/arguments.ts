import { pushAll } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { localWriteOf } from "../builders.ts"
import type { LeanDoc } from "../leandoc.ts"
import { storesArgument } from "../library-args.ts"
import { handsFunctionOn } from "../open-functions.ts"
import { inSource, refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"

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
