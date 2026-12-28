import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { assertsInChain, linkOf } from "../chain-link.ts"
import type { EmittedLink, LinkEmission } from "../chain-link.ts"
import { NARROW_FAIL } from "../convert.ts"
import { arg, declsOf, indentBlock, render, tyOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { ident, raw } from "../leandoc.ts"
import type { LeanDoc } from "../leandoc.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { presentFunction } from "./narrowing.ts"
import { chainOption } from "./optional-chain.ts"

/** `id` is a function of the module, or a constant that holds one by its definition. */
const isThere = (id: string, ctx: DeclarationScope): boolean => presentFunction(id, ctx) !== undefined || ctx.program.declaration(id)?.kind === "function"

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
  if (assertsInChain(expr, declResolver(declsOf(ctx)).resolve(expr.type))) return emitChainAssertion(expr, ctx)
  const a = ctx.emit.expr(expr.arg, ctx, { assumed: String(expr.assumption) })
  // A function of the module is there (T-P6-353), and what it takes and gives is converted where it lands, or refused. So nothing is
  // assumed in this place, and the initialiser of a constant has no place for the marker.
  if (a.bindings.length === 0 && expr.arg.k === "var" && isThere(String(expr.arg.ref), ctx)) return a
  return { bindings: [...a.bindings, `-- assumeCast ${expr.assumption}`], doc: typedNone(a.doc, expr.type, ctx) }
}

/** A `!` inside an optional chain (T-P6-308). The nil of the receiver and the nil under the `!` are one `none` in the value of the chain, so
 * they are told apart where the link reads: a receiver that is nil skips the rest, and with one that is there the assertion is the unwrap it
 * is outside a chain, a model failure on `none`. */
function emitChainAssertion(expr: Extract<TsirExpr, { readonly k: "assumeCast" }>, ctx: DeclarationScope): Emission {
  const found = linkOf<LinkEmission>(expr.arg)
  const link: EmittedLink | undefined = found && { ...found, atAssertion: ctx.operations.here() }
  const read = link && ctx.emit.expr(expr.arg, { ...ctx, link })
  if (link?.held === undefined || read === undefined) return refuse("TSL-E500", "a `!` inside an optional chain has no emission here: the model cannot tell an absent receiver from an absent member")
  const { emission, name } = link.held
  const [value, present] = [ctx.names.fresh("asserted"), ctx.names.fresh("nonNull")]
  const unwrap = [...read.bindings, `let ${present} ← ${arg(read.doc)}.getDM (${NARROW_FAIL})`, `pure (some ${present})`]
  const types = declResolver(declsOf(ctx))
  return {
    bindings: [
      ...emission.bindings,
      `let ${name} := ${render(emission.doc)}`,
      `let ${value} ← match ${render(chainOption({ bindings: [], doc: ident(name) }, link.receiver.type, types).doc)} with`,
      "  | none => pure none",
      "  | some _ => do",
      ...indentBlock(unwrap, 4),
      `-- assumeCast ${expr.assumption}`,
    ],
    doc: ident(value),
  }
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
