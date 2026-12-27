import type { TsirType } from "@ts-lean/tsir"
import type { TypeResolver } from "@ts-lean/tsir/builtins"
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
  /** The row's own result is `Option (Option W)` (an element reader over `(W | undefined)[]): joined into the chain's value. */
  joined = false,
  /** The (monadic) row is a `filter` or `find` by a type predicate: its value is narrowed (T-BLT-34, {@link predicateNarrowing}). */
  narrowing?: NarrowingStep,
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
  const plain = joined ? `(_root_.Option.join ${own})` : own
  const kept = narrowing !== undefined ? ctx.names.fresh("present") : undefined
  const run = call.monadic ? [`let ${result === "unit" && kept === undefined ? "_" : value} ← ${call.run?.(applied) ?? applied}`, ...(kept !== undefined ? [`let ${kept} ← ${narrowing!(plain)}`] : [])] : []
  const last = result === "unit" ? "pure ()" : result === "wrap" ? `pure (some ${kept ?? plain})` : `pure ${kept ?? plain}`
  return {
    bindings: [
      ...receiver.bindings,
      `${bound.binding}match ${render(receiver.doc)} with`,
      `  | none => pure ${result === "unit" ? "()" : "none"}`,
      `  | some ${payload} => do`,
      ...indentBlock([...argumentBindings, ...run, last], 4),
    ],
    doc: ident(bound.name),
  }
}

/** T-BLT-15, the ONE place a nested option is decided: the element type of an array receiver, the value type of a map
 * receiver (`Map#get`, T-P2-138), aliases followed and an optional-chain receiver looked through, when it is itself an
 * option, as that option; `undefined` for any other receiver.
 * The decision is made from the TSIR type, never from emitted text.
 *
 * JavaScript has one `undefined`: an element `undefined` and an index out of range (or a `find` that misses) are the same
 * value, so the Lean read of an element, `Option (Option W)`, is joined to `Option W`. That is only sound when the element's
 * own absent value IS `undefined`; an element `W | null` would conflate `null` with the absent index, so it is refused
 * (an element of `W | null` read as `W | null | undefined`, the option of both nils since T-P6-56, is that case). A payload that is an option too is refused, loud:
 * no path may emit a nested option. */
export function elementOptionOf(receiver: TsirType, types: TypeResolver, construct: string): Extract<TsirType, { readonly k: "option" }> | undefined {
  const resolved = types.resolve(receiver)
  const container = resolved.k === "option" ? types.resolve(resolved.some) : resolved
  if (container.k !== "array" && container.k !== "map") return undefined
  const element = types.resolve(container.k === "array" ? container.elem : container.value)
  if (element.k !== "option") return undefined
  const holds = container.k === "array" ? "an array whose elements" : "a map whose values"
  if (element.none !== "undef") {
    return refuse("TSL-E500", `${construct} over ${holds} are \`T | ${element.none === "null" ? "null" : "null | undefined"}\` has no emission: \`null\` and the absent \`undefined\` would become one value`)
  }
  assertNoNestedOption(element, types, `${construct} over ${holds} are options of options`)
  return element
}

/** Join `Option (Option W)` into `Option W` (`_root_.Option.join`, T-P2-55) when the element read is nested
 * ({@link elementOptionOf}); the read as it is otherwise. The single flatten point: `emitIndex`, the element-reader rows
 * (`FacadeRow.elementResult`) and the optional-chain helper all go through it. */
export function flattenOption(read: LeanDoc, elementOption: TsirType | undefined): LeanDoc {
  return elementOption === undefined ? read : app(ident("_root_.Option.join"), read)
}
