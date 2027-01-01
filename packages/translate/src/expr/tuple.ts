import type { TsirExpr } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { NARROW_FAIL } from "../convert.ts"
import { arg, bindMonadic, declsOf, render, tyOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { ident, raw } from "../leandoc.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { tupleTerm } from "../tuple-forms.ts"
import { readsCarrierElement, tupleReadNarrows } from "../types.ts"
import { carrierAt, emitAbsentableRead, withNilsOf } from "./absentable.ts"
import { bothOption, chainPayload, tupleOf } from "./declared-types.ts"
import type { TupleType } from "./declared-types.ts"
import { presentNarrowed } from "./narrowing.ts"
import { emitOperand } from "./operand.ts"
import { chainOption } from "./optional-chain.ts"

/* Tuples: a tuple is a Lean product, or a structure when it is too large for one (`tuple-forms.ts`): both have `.1` and `.2`. */

/** The component `i` of `n` of a right-nested product `A × B × C` (a one-component tuple is its component):
 * `p.1`, `p.2.1`, `p.2.2`. */
export function tupleProjection(term: string, i: number, n: number): string {
  if (n === 1) return term
  return `${term}${".2".repeat(i)}${i === n - 1 ? "" : ".1"}`
}

/** `t[k]` on a tuple (T-CHK-06 audit rows 1, 2): the projection of the product, for a literal in-range `k`. A tuple's
 * members have their own types, so a computed index has no single element type: it is refused. The read is pure and cannot
 * miss, so it binds only through its receiver; one through an optional chain is absent where the tuple is
 * ({@link emitChainedTupleRead}). */
export function emitTupleRead(expr: Extract<TsirExpr, { readonly k: "index" }>, tuple: TupleType, ctx: DeclarationScope, unwrap: boolean): Emission {
  const k = expr.index.k === "lit" && typeof expr.index.value === "number" ? expr.index.value : undefined
  if (k === undefined || !Number.isInteger(k)) {
    return refuse("TSL-E500", "a tuple read at a computed index (`t[i]`) has no emission: the members have different types, so the read has no single element type (a literal index reads a member)")
  }
  if (k < 0 || k >= tuple.elems.length) return refuse("TSL-E500", `a tuple read at index ${k} is outside the ${tuple.elems.length} members of the tuple`)
  const arr = emitOperand(expr.arr, ctx)
  if (chainPayload(expr.arr.type, declResolver(declsOf(ctx))) !== undefined) return emitChainedTupleRead(expr, arr, tuple, k, ctx, unwrap)
  const read = raw(tupleProjection(arg(arr.doc), Object.is(k, -0) ? 0 : k, tuple.elems.length))
  if (readsCarrierElement(expr, declsOf(ctx))) return carrierAt({ bindings: arr.bindings, doc: read }, expr.type, ctx)
  if (!tupleReadNarrows(expr, declsOf(ctx))) return presentNarrowed(expr, { bindings: arr.bindings, doc: read }, ctx)
  // A `T | null | undefined` member (`TsLean.Nilable`, T-P6-56, review F1) read where the checker narrowed away one nil:
  // the option of the other, as for a local (`narrow`) or a record field.
  const both = bothOption(tuple.elems[Object.is(k, -0) ? 0 : k]!, ctx) !== undefined
  const narrowedTo = declResolver(declsOf(ctx)).resolve(expr.type)
  if (both && narrowedTo.k === "option") {
    const narrowing = narrowedTo.none === "null" ? "notUndef?" : "notNull?"
    const some = bindMonadic("tup_some", `(TsLean.Nilable.${narrowing} ${arg(read)}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [...arr.bindings, some.binding], doc: ident(some.name) }
  }
  // An optional member read at its value type: the checker narrowed it; unwrap like a narrowed local (a wrong
  // narrowing is a model failure, never a wrong value). A `T | null | undefined` member's payload is its `val?`.
  const some = bindMonadic("tup_some", `${both ? `(TsLean.Nilable.val? ${arg(read)})` : arg(read)}.getDM (${NARROW_FAIL})`, ctx)
  return presentNarrowed(expr, { bindings: [...arr.bindings, some.binding], doc: ident(some.name) }, ctx)
}

/** `t?.[k]` (T-P6-216), `arr` the value of a receiver that may be `undefined`, `null` or both: the projection of the payload,
 * as for a field of a record (`o?.f`), and `undefined` at either nil. The `undefined` of an optional member and the one of an
 * absent tuple are one value, so such a member is bound. A member that may be `null` keeps it apart from the chain's `undefined`: the
 * read is a `TsLean.Nilable`, as of an element (T-P6-792). A member that is only `null` is refused. */
function emitChainedTupleRead(expr: Extract<TsirExpr, { readonly k: "index" }>, arr: Emission, tuple: TupleType, k: number, ctx: DeclarationScope, unwrap: boolean): Emission {
  const types = declResolver(declsOf(ctx))
  const member = types.resolve(tuple.elems[k]!)
  if (member.k === "null") {
    return refuse("TSL-E500", `a read \`t?.[${k}]\` of a member that is only \`null\` has no emission: \`null\` and the \`undefined\` of an absent tuple would become one value`)
  }
  const present = chainOption(arr, expr.arr.type, types)
  const component = tupleProjection("o", k, tuple.elems.length)
  if (member.k === "option" && member.none !== "undef") {
    const held = raw(`(_root_.Option.elim ${arg(present.doc)} TsLean.Nilable.undef (fun o => ${member.none === "both" ? component : `TsLean.Nilable.ofNullOption ${component}`}))`)
    return emitAbsentableRead(expr, withNilsOf({ bindings: present.bindings, doc: held }, member, expr.type, !unwrap, types, ctx), ctx, unwrap)
  }
  const projection = `(fun o => ${component})`
  const read = member.k === "option" ? `(_root_.Option.bind ${arg(present.doc)} ${projection})` : `(_root_.Option.map ${projection} ${arg(present.doc)})`
  return emitAbsentableRead(expr, { bindings: present.bindings, doc: raw(read) }, ctx, unwrap)
}

/** A tuple literal `[a, b]` whose contextual type is a tuple: `(a, b)`, or `⟨a, b⟩` of a structure (a one-member tuple is the member).
 * Each member is converted at its own flow site by `emitExpr`; a spread member has no fixed arity and is refused. */
export function emitTupleLiteral(expr: Extract<TsirExpr, { readonly k: "array" }>, ctx: DeclarationScope): Emission {
  const tuple = tupleOf(expr.type, ctx)!
  if (expr.items.some((item) => item.k === "spread")) return refuse("TSL-E500", "a spread inside a tuple literal (`[...xs, y]`) has no emission: the arity of the product is not fixed")
  if (expr.items.length !== tuple.elems.length || expr.items.length === 0) {
    return refuse("TSL-E500", `a tuple literal of ${expr.items.length} members at a tuple of ${tuple.elems.length} has no emission`)
  }
  const members = expr.items.map((item) => ctx.emit.expr(item.value, ctx))
  const bindings = members.flatMap((m) => m.bindings)
  return { bindings, doc: raw(members.length === 1 ? arg(members[0]!.doc) : tupleTerm(tuple, members.map((m) => render(m.doc)), declsOf(ctx), (type) => tyOf(type, ctx))) }
}
