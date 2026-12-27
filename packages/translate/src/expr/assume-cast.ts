import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { raw } from "../leandoc.ts"
import type { LeanDoc } from "../leandoc.ts"
import type { DeclarationScope } from "../scope.ts"
import { declsOf, render, tyOf } from "./emission.ts"
import type { Emission } from "./emission.ts"
import { emitExpr } from "./emit.ts"

/** A cast or an assertion: `x as T`, `x!`. */
export function emitAssumeCast(expr: Extract<TsirExpr, { readonly k: "assumeCast" }>, ctx: DeclarationScope): Emission {
  // The cast is an ASSUMED input-domain fact: emit the value unchanged
  // and carry the assumption id as a comment marker on the binding.
  // The value keeps its meaning at the cast's type: its flow site converts it
  // (a variant record cast to its union takes the union's constructor,
  // T-P2-39), and an assertion of either kind (`x!`, `x as T`: one construct in
  // the model, CCR-EL-225) unwraps the `Option` it asserts away (`a[xs[0]!]`,
  // `a[xs[0] as number]` index with a `JsNum`; `none` is a model failure, the
  // ASSUMED fact violated; T-FLOW-05, T-FLOW-16).
  const a = emitExpr(expr.arg, ctx, { assumed: String(expr.assumption) })
  return { bindings: [...a.bindings, `-- assumeCast ${expr.assumption}`], doc: typedNone(a.doc, expr.type, ctx) }
}

/** The literal `undefined` / `null` cast to an option type (`undefined as {n: number} | undefined`): the bare `none`
 * names no payload type, so where it is a receiver (`(undefined as R | undefined)?.n` maps a projection over it, and a
 * `const` bound to it is read the same way) Lean cannot elaborate the field or the implicit argument (C03.43). It is
 * ascribed with the CAST's type, the receiver's own (never the chain's result type). Any other value, an `opaque` payload
 * and every typed receiver (a parameter, a call result) are unchanged (T-BLT-34). */
function typedNone(doc: LeanDoc, type: TsirType, ctx: DeclarationScope): LeanDoc {
  if (render(doc) !== "none") return doc
  const resolved = declResolver(declsOf(ctx)).resolve(type)
  if (resolved.k !== "option") return doc
  const payload = declResolver(declsOf(ctx)).resolve(resolved.some)
  // TSIR has no `unknown` / `never` type: a payload the front could not type is `opaque`, and stays unascribed
  if (payload.k === "opaque") return doc
  return raw(`(none : ${tyOf(resolved, ctx)})`)
}
