import type { TsirType } from "@ts-lean/tsir"
import type { TypeResolver } from "@ts-lean/tsir/builtins"
import { NARROW_FAIL } from "../convert.ts"
import { arg, bindMonadic, indentBlock, render } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { app, ident, raw } from "../leandoc.ts"
import type { LeanDoc } from "../leandoc.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { assertNoNestedOption, isBothNils } from "./declared-types.ts"
import type { NarrowingStep } from "./element-narrowing.ts"

/* The links of an optional chain: the option a receiver is, and a call on it. */

/** The value of an optional-chain receiver as the `Option` the rest of the chain is placed in: a `T | null | undefined` (the
 * carrier `TsLean.Nilable`, T-P6-105) through `val?`, since either nil skips the rest; any other receiver is that option (or,
 * with no nil, that value) already. The one place a chain reads the carrier: a field, an element, a property of a plain
 * object, a tag and a call all go through it (T-P6-207). */
export function chainOption(receiver: Emission, type: TsirType, types: TypeResolver): Emission {
  if (!isBothNils(type, types)) return receiver
  return { bindings: receiver.bindings, doc: raw(`(TsLean.Nilable.val? ${arg(receiver.doc)})`) }
}

/** A member that returns `null` (`o?.xs.reduce<number | null>(…)`) makes the chain's value `T | null | undefined`: its two
 * nils come from different branches and the chain's `Option` has one. Refused, as for a field (`o?.f`, T-P6-56). */
export function refuseChainOfBothNils(result: TsirType, construct: string): void {
  if (result.k === "option" && result.none === "both") {
    refuse("TSL-E500", `${construct} on an optional-chain receiver whose value is \`T | null | undefined\` (the member returns \`null\`) has no emission`)
  }
}

/** A call on the value of an optional chain (T-BLT-12, ECMA-262 §13.3.9): `o?.a.f(x)` evaluates `o`; when it is
 * `null` or `undefined` the whole chain, the evaluation of `x` included, is skipped and the value is `undefined`;
 * otherwise it is the plain call `o.a.f(x)`. So the arguments' bindings and the call are placed inside the `some`
 * branch, never before the test.
 *
 * `receiver` is the chain's value, an `Option` ({@link chainOption}; of the right depth, never re-wrapped); `payload` is
 * the name the unwrapped value goes by, which `call` already mentions (the row is applied to it, so an argument layout that reads the
 * receiver, `slice`'s absent end or a set's key kind, reads the value). `result` is the call's relation to the chain's
 * value: `wrap` (the call returns `U`, the chain `some U`), `flatten` (the call already returns the chain's `Option`:
 * `undefined` from the call and from the short-circuit are one value, `none`) or `unit` (the chain's value is
 * `undefined`, `()`). A pure call with pure arguments that wraps is `Option.map`; anything else binds in the effect
 * monad, once, here, for both `libCall` and `extCall`. */
export function emitOptionalChainCall(
  receiver: Emission,
  argumentBindings: readonly string[],
  /** `run`: the application as the block binds it, where that is not as written ({@link atDeclaredError}). */
  call: { readonly fn: string; readonly monadic: boolean; readonly args: readonly string[]; readonly run?: (applied: string) => string },
  payload: string,
  result: "wrap" | "flatten" | "unit",
  ctx: DeclarationScope,
  /** The element an element reader reads, where it may be a nil itself: the row's `Option (Option W)` is joined ({@link flattenOption}). */
  element?: ElementOption,
  /** The (monadic) row is a `filter` or `find` by a type predicate: its value is narrowed (T-BLT-34, {@link predicateNarrowing}). */
  narrowing?: NarrowingStep,
  /** The value of a chain that ends at a nil. */
  absent = "none",
): Emission {
  const applied = [call.fn, ...call.args].join(" ")
  const term = call.args.length === 0 ? call.fn : `(${applied})`
  if (!call.monadic && argumentBindings.length === 0 && result === "wrap") {
    // Lean core name, `_root_`-qualified (T-P2-55). A pure row that already returns an option (no such row today) takes
    // the general form below: `pure` of its application.
    return { bindings: receiver.bindings, doc: raw(`(_root_.Option.map (fun ${payload} => ${term}) ${arg(receiver.doc)})`) }
  }
  const bound = bindMonadic("chain", "", ctx)
  const value = ctx.names.fresh("res")
  const own = call.monadic ? value : term
  const plain = element === undefined ? own : arg(flattenOption(raw(own), element))
  const kept = narrowing !== undefined ? ctx.names.fresh("present") : undefined
  const run = call.monadic ? [`let ${result === "unit" && kept === undefined ? "_" : value} ← ${call.run?.(applied) ?? applied}`, ...(kept !== undefined ? [`let ${kept} ← ${narrowing!(plain)}`] : [])] : []
  const last = result === "unit" ? "pure ()" : result === "wrap" ? `pure (some ${kept ?? plain})` : `pure ${kept ?? plain}`
  return {
    bindings: [
      ...receiver.bindings,
      `${bound.binding}match ${render(receiver.doc)} with`,
      `  | none => pure ${result === "unit" ? "()" : absent}`,
      `  | some ${payload} => do`,
      ...indentBlock([...argumentBindings, ...run, last], 4),
    ],
    doc: ident(bound.name),
  }
}

/** The type of an element that may be `undefined`, `null` or both. */
export type ElementOption = Extract<TsirType, { readonly k: "option" }>

/** T-BLT-15, the ONE place a nested option is decided: the element type of an array receiver, the value type of a map
 * receiver (`Map#get`, T-P2-138), aliases followed and an optional-chain receiver looked through, when it is itself an
 * option, as that option; `undefined` for any other receiver.
 * The decision is made from the TSIR type, never from emitted text. The Lean read of such an element is an `Option` of its carrier, and
 * {@link flattenOption} joins the two. A payload that is an option too is refused, loud: no path may emit a nested option. */
export function elementOptionOf(receiver: TsirType, types: TypeResolver, construct: string): ElementOption | undefined {
  const resolved = types.resolve(receiver)
  const container = resolved.k === "option" ? types.resolve(resolved.some) : resolved
  if (container.k !== "array" && container.k !== "map") return undefined
  const element = types.resolve(container.k === "array" ? container.elem : container.value)
  if (element.k !== "option") return undefined
  assertNoNestedOption(element, types, `${construct} over ${container.k === "array" ? "an array whose elements" : "a map whose values"} are options of options`)
  return element
}

/** The type of a read that gives an `element` or, where there is none, `undefined`. */
export const readOption = (element: ElementOption): ElementOption => (element.none === "undef" ? element : { ...element, none: "both" })

/** `undefined` in the carrier of such a read. */
export const absentElement = (element: ElementOption | undefined): string => (element === undefined || element.none === "undef" ? "none" : "TsLean.Nilable.undef")

/** `read`, the `Option` of an element that may be a nil itself ({@link elementOptionOf}), as one value; the read as it is for any other
 * element. The single place: `emitIndex`, a plain object's property, the element-reader rows (`FacadeRow.elementResult`), the
 * optional-chain helper and `pop` and `shift` of a local builder go through it.
 * JavaScript has one `undefined`: an element `undefined` and one that is not there are the same value, so over `W | undefined` the two
 * options are joined (`_root_.Option.join`, T-P2-55). An element `null` is another value (T-P6-138, T-P6-792): over `W | null` and
 * `W | null | undefined` the read is a `TsLean.Nilable`. */
export function flattenOption(read: LeanDoc, element: ElementOption | undefined): LeanDoc {
  if (element === undefined) return read
  if (element.none === "undef") return app(ident("_root_.Option.join"), read)
  if (element.none === "both") return raw(`(_root_.Option.getD ${arg(read)} TsLean.Nilable.undef)`)
  return raw(`(_root_.Option.elim ${arg(read)} TsLean.Nilable.undef TsLean.Nilable.ofNullOption)`)
}

/** `read`, the joined read of `element`, with the nils that the checker left in `type`. A `TsLean.Nilable` ({@link flattenOption}) becomes an
 * `Option` of the one nil that is left, also at a type that is only that nil; a nil that `type` excludes is a model failure. At a
 * type without a nil the result is an option still, for the caller to unwrap: `none` for either nil, and with `kept` (`const x = xs[0]`,
 * which keeps an absent element) for `undefined` only. Any other read is as it was. */
export function withNilsOf(read: Emission, element: ElementOption | undefined, type: TsirType, kept: boolean, types: TypeResolver, ctx: DeclarationScope): Emission {
  if (element === undefined || element.none === "undef") return read
  const at = types.resolve(type)
  if (at.k === "option" && at.none === "both") return read
  const value = arg(read.doc)
  const nil = at.k === "option" ? at.none : at.k
  if (at.k !== "option" && nil !== "null" && nil !== "undef" && !kept) return { bindings: read.bindings, doc: raw(`(TsLean.Nilable.val? ${value})`) }
  const left = nil === "null" ? "notUndef?" : "notNull?"
  const bound = bindMonadic("elem", `(TsLean.Nilable.${left} ${value}).getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [...read.bindings, bound.binding], doc: ident(bound.name) }
}
