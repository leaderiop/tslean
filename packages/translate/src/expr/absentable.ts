import { isUnknownType } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import type { TypeResolver } from "@ts-lean/tsir/builtins"
import { NARROW_FAIL } from "../convert.ts"
import { arg, bindMonadic, declsOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { ident, raw } from "../leandoc.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { isOptionType, readsCarrierElement, isUnitType } from "../types.ts"
import { unknownExtractor } from "../unknown-match.ts"
import { claimedContainer } from "./claims.ts"
import { optionOfNarrowed, presentNarrowed, presentNarrowing } from "./narrowing.ts"
import type { ElementOption } from "./optional-chain.ts"

/* A read whose value may be absent, or is the `unknown` carrier, at the type the checker gives it. */

/** The index read `expr` whose Lean value `read` is an `Option`, `none` where the read is `undefined`: an element out of range,
 * or an element or a member of a receiver that is absent. It is taken to the type of the node; `unwrap` as in {@link emitIndex}. */
export function emitAbsentableRead(expr: Extract<TsirExpr, { readonly k: "index" }>, { bindings, doc: read }: Emission, ctx: DeclarationScope, unwrap: boolean): Emission {
  // An `unknown` element or member (T-P6-100): `undefined` is a value of the carrier, so one that is not there is
  // that value, never an option.
  if (readsCarrierElement(expr, declsOf(ctx))) return carrierAt({ bindings, doc: raw(`(${arg(read)}.getD TsLean.Unknown.undef)`) }, expr.type, ctx)
  if (isOptionType(expr.type) || isUnitType(expr.type)) return { bindings, doc: read }
  if (!unwrap) {
    // The kept option holds the kinds, or the variant, the checker narrowed the element to (T-P6-104, T-P6-113).
    const narrow = presentNarrowing(expr, "kind", ctx)
    if (narrow !== undefined) return optionOfNarrowed({ bindings, doc: read }, narrow, false, "elem", ctx)
    const kept = { ...expr, type: { k: "option", some: expr.type, none: "undef" } } as const
    return claimedContainer(kept, ctx)?.narrow({ bindings, doc: read }) ?? { bindings, doc: read }
  }
  const some = bindMonadic("idx_some", `${arg(read)}.getDM (${NARROW_FAIL})`, ctx)
  return presentNarrowed(expr, { bindings: [...bindings, some.binding], doc: ident(some.name) }, ctx)
}

/** An element, a tuple member, a property or a field that is the `unknown` carrier, at the type it is read: the carrier itself, or the kind the
 * checker narrowed the read to (`typeof xs[0] === "string" ? xs[0].length : 0`), extracted as from a local declared
 * `unknown` (`narrow`), a wrong narrowing a model failure. */
export function carrierAt(read: Emission, useType: TsirType, ctx: DeclarationScope): Emission {
  if (isUnknownType(useType)) return read
  const extractor = unknownExtractor(useType)
  if (extractor === undefined) return refuse("TSL-E500", `an \`unknown\` element read at \`${useType.k}\` has no narrowing of the carrier`)
  const bound = bindMonadic("elem_kind", `(${extractor} ${arg(read.doc)}).getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [...read.bindings, bound.binding], doc: ident(bound.name) }
}

/** `read`, the joined read of `element`, with the nils that the checker left in `type`. A `TsLean.Nilable` (`flattenOption`) becomes an
 * `Option` of the one nil that is left; a nil that `type` excludes is a model failure. At a type that is only a nil it is the `Option`
 * or, over an element that may hold both, the `TsLean.Nilable` itself: `narrowedNil` matches it at the type of the element. At a type
 * without a nil the result is an option still, for the caller to unwrap: `none` for either nil, and with `kept` (`const x = xs[0]`,
 * which keeps an absent element) for `undefined` only. Any other read is as it was. */
export function withNilsOf(read: Emission, element: ElementOption | undefined, type: TsirType, kept: boolean, types: TypeResolver, ctx: DeclarationScope): Emission {
  if (element === undefined || element.none === "undef") return read
  const at = types.resolve(type)
  if (at.k === "option" && at.none === "both") return read
  const nil = at.k === "option" ? at.none : at.k
  if (element.none === "both" && (nil === "null" || nil === "undef") && at.k !== "option") return read
  const value = arg(read.doc)
  if (at.k !== "option" && nil !== "null" && nil !== "undef" && !kept) return { bindings: read.bindings, doc: raw(`(TsLean.Nilable.val? ${value})`) }
  const left = nil === "null" ? "notUndef?" : "notNull?"
  const bound = bindMonadic("elem", `(TsLean.Nilable.${left} ${value}).getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [...read.bindings, bound.binding], doc: ident(bound.name) }
}
