import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import type { TypeResolver } from "@ts-lean/tsir/builtins"
import { rebindingRow, takenElementFn } from "../builders.ts"
import type { Rebinding } from "../builders.ts"
import { arg, bindMonadic, declsOf, indentBlock, render, tyOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import type { FacadeEmission } from "../facade.ts"
import { ident, raw } from "../leandoc.ts"
import type { LeanDoc } from "../leandoc.ts"
import { listItem, listTerm } from "../literal-size.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { emitArgs } from "./arguments.ts"
import { chainPayload, isBothNils, localType } from "./declared-types.ts"
import { chainOption, flattenOption } from "./optional-chain.ts"

/* A call that updates an owned local is that local's rebinding (`builders.ts`). */

/** A local builder's update (T-P2-31, `builders.ts`): the local's updated value, which the rebinding statement
 * (`rebindStatements`) assigns to it. The receiver is the local's current value; the arguments are evaluated first, in
 * order, each converted at its flow site (an element, a key, a value of the receiver's type: the catalogue's value
 * flows); a fallible update (a numeric key) is bound with `←`. A local that may be nil (`xs?.push(x)`) is updated
 * through its payload ({@link emitNilableRebinding}). The value is assigned to the local, so its carrier is the one of the
 * local's DECLARED type: a receiver the checker narrowed (`const d: Date | null | undefined = new Date(t); d?.setTime(4)`)
 * is recorded at less than that. */
export function emitRebinding(expr: Extract<TsirExpr, { readonly k: "extCall" | "libCall" }>, rebinding: Rebinding, ctx: DeclarationScope): Emission {
  const row = rebindingRow(rebinding.owner, rebinding.member)
  if (row === undefined || expr.receiver === undefined || expr.receiver === null) return refuse("TSL-E500", `the update \`${rebinding.owner}#${rebinding.member}\` of a local builder has no emission`)
  const { bindings, argDocs } = emitArgs(expr.args, ctx, "library")
  const types = declResolver(declsOf(ctx))
  const bothNils = isBothNils(localType(rebinding.local, ctx) ?? expr.receiver.type, types)
  const payload = chainPayload(expr.receiver.type, types)
  const type = payload ?? types.resolve(expr.receiver.type)
  const update = (value: string): FacadeEmission => row({ receiver: value, args: argDocs.map(arg), list: (from) => listTerm(expr.args.slice(from).map((a, i) => listItem(a, render(argDocs[from + i]!))), ctx.cutsLists), type, leanType: tyOf(type, ctx) })
  if (payload !== undefined) return emitNilableRebinding(ctx.lean.ref(rebinding.local), bothNils, bindings, update, ctx)
  const receiver = ctx.emit.expr(expr.receiver, ctx)
  const emitted = update(arg(receiver.doc))
  const applied = emitted.args.length === 0 ? emitted.fn : `(${[emitted.fn, ...emitted.args].join(" ")})`
  const all = [...receiver.bindings, ...bindings]
  // Lean coerces a value into an `Option` local by itself, not into a `Nilable` one.
  const stored = (value: LeanDoc): LeanDoc => (bothNils ? raw(`(TsLean.Nilable.val ${arg(value)})`) : value)
  if (!emitted.monadic) return { bindings: all, doc: stored(raw(applied)) }
  const bound = bindMonadic(emitted.fn.split(".").pop() ?? "update", applied.slice(1, -1), ctx)
  return { bindings: [...all, bound.binding], doc: stored(ident(bound.name)) }
}

/** The update of a local whose type holds a nil, written through `?.` (`d?.setTime(4)`, T-P6-127, ECMA-262 §13.3.9): a
 * present value is updated in its carrier (`Option`, or `TsLean.Nilable` for `T | null | undefined`), and a nil stays the
 * nil it is, the arguments not evaluated. A pure update with pure arguments is the carrier's `map`; anything else runs in
 * the present branch. `local` is the Lean name of the local, read as declared. */
function emitNilableRebinding(local: string, bothNils: boolean, argumentBindings: readonly string[], update: (value: string) => FacadeEmission, ctx: DeclarationScope): Emission {
  const name = ctx.names.fresh("v")
  const { fn, monadic, args } = update(name)
  // `clear()` does not read the value it empties.
  const payload = args.includes(name) ? name : "_"
  const applied = [fn, ...args].join(" ")
  const term = args.length === 0 ? fn : `(${applied})`
  if (!monadic && argumentBindings.length === 0) {
    return { bindings: [], doc: raw(`(${bothNils ? "TsLean.Nilable.map" : "_root_.Option.map"} (fun ${payload} => ${term}) ${local})`) }
  }
  const present = bothNils ? "TsLean.Nilable.val" : "some"
  const bound = bindMonadic("update", "", ctx)
  const value = ctx.names.fresh("res")
  const nil = ctx.names.fresh("nil")
  return {
    bindings: [
      `${bound.binding}match ${local} with`,
      `  | ${present} ${payload} => do`,
      ...indentBlock([...argumentBindings, ...(monadic ? [`let ${value} ← ${applied}`] : []), `pure (${present} ${monadic ? value : term})`], 4),
      `  | ${nil} => pure ${nil}`,
    ],
    doc: ident(bound.name),
  }
}

/** The element a taking call hands out (T-P0-79, `builders.ts#TAKEN_ELEMENTS`), read from the builder's current value:
 * `List.getLast? stack` for `stack.pop()`, `List.head? stack` for `stack.shift()`. A nil builder (`stack?.pop()`,
 * T-P6-127) hands out `undefined`. An element that may be nil is joined with the absent one ({@link joinTaken}). The
 * rebinding that removes the element follows (`rebindStatements`). */
export function emitTakenRead(expr: Extract<TsirExpr, { readonly k: "extCall" }>, rebinding: Rebinding, ctx: DeclarationScope): Emission {
  const fn = takenElementFn(rebinding.owner, rebinding.member)
  if (fn === undefined || expr.receiver === undefined || expr.args.length !== 0) return refuse("TSL-E500", `the element \`${rebinding.owner}#${rebinding.member}\` takes out of a local builder has no emission`)
  const receiver = ctx.emit.expr(expr.receiver, ctx)
  const types = declResolver(declsOf(ctx))
  if (chainPayload(expr.receiver.type, types) !== undefined) {
    const option = chainOption(receiver, expr.receiver.type, types)
    return { bindings: option.bindings, doc: joinTaken(raw(`(_root_.Option.bind ${arg(option.doc)} ${fn})`), expr.receiver.type, types) }
  }
  return { bindings: receiver.bindings, doc: joinTaken(raw(`(${fn} ${arg(receiver.doc)})`), expr.receiver.type, types) }
}

/** `taken`, the `Option` of an element a taking call reads from a builder of type `builder`, in the carrier of the call's
 * value (T-P6-138). An empty builder hands out `undefined`, the same value as an element `undefined`: over elements
 * `W | undefined` the `Option` is joined ({@link flattenOption}), over elements that are only `undefined` the value is `()`.
 * An element `null` is another value: over elements `W | null` or `W | null | undefined` the call's value is
 * `W | null | undefined`, a `TsLean.Nilable`. */
function joinTaken(taken: LeanDoc, builder: TsirType, types: TypeResolver): LeanDoc {
  const array = chainPayload(builder, types) ?? types.resolve(builder)
  const element = array.k === "array" ? types.resolve(array.elem) : undefined
  if (element === undefined) return refuse("TSL-E500", `an element taken out of a \`${array.k}\` has no emission`)
  if (element.k === "undef") return raw("()")
  if (element.k !== "option") return taken
  if (element.none === "undef") return flattenOption(taken, element)
  if (element.none === "both") return raw(`(_root_.Option.getD ${arg(taken)} TsLean.Nilable.undef)`)
  return raw(`(_root_.Option.elim ${arg(taken)} TsLean.Nilable.undef TsLean.Nilable.ofNullOption)`)
}
