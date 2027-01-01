import type { TsirType } from "@ts-lean/tsir"

/** The library model of `Effect<A, E, R>` (EL-COMP-011 §10). */
export const EFFECT_MODEL = "pkg:effect/Effect#Effect"

/** The library model of an `Option` of Effect: an object in JavaScript, and Lean's `Option` (EL-COMP-011 §10). */
export const OPTION_MODEL = "pkg:effect/Option#Option"
/** The library model of a `never` channel (EL-COMP-011 §10). */
export const NEVER_MODEL = "lib:ts/never#type"

/** Is `type` the `never` of an Effect channel? */
export const isNeverType = (type: TsirType): boolean => type.k === "lib" && type.model === NEVER_MODEL

export const RESULT_MODEL = "pkg:effect/Result#Result"

/** The Lean type constructor of an Effect adapter type with its arguments in Lean's order (T-P5-03b, EL-COMP-011 §2, §4, §10); `undefined` for another
 * library type. No service is `Unit`, and a `never` anywhere else is the empty type. */
export function effectLeanType({ model, args }: Extract<TsirType, { readonly k: "lib" }>): { readonly name: string; readonly parts: readonly TsirType[] } | undefined {
  if (model === EFFECT_MODEL && args.length === 3) return { name: "TsLean.Lib.Effect.EffM", parts: [isNeverType(args[2]!) ? UNDEF : args[2]!, args[1]!, args[0]!] }
  if (model === RESULT_MODEL && args.length === 2) return { name: "TsLean.Lib.Effect.Either", parts: [args[1]!, args[0]!] }
  if (model === OPTION_MODEL && args.length === 1) return { name: "Option", parts: args }
  return undefined
}

const UNDEF: TsirType = { k: "undef" }

/** The types whose Lean text stands in the Lean text of `type`, in its order: `leanType` (`types.ts`) writes these and no others, and whoever counts what Lean
 * is given counts them (`tuple-forms.ts`), so types that are one Lean type have one size (T-P6-450). What a function throws, the key of a map, the
 * elements of a set and the arguments of a library's type without a model stand in no text. A function of no parameter is one of `Unit`, as the
 * lambda `fun () => do …` that builds one is (T-P2-38): a bare `JsResult` would be computed where the function is created. */
export function partsInLean(type: TsirType): readonly TsirType[] {
  switch (type.k) {
    case "array": return [type.elem]
    case "tuple": return type.elems
    case "option": return [type.some]
    case "map": return [type.value]
    case "fn": return [...(type.params.length === 0 ? [UNDEF] : type.params), type.result]
    case "lib": return effectLeanType(type)?.parts ?? []
    default: return []
  }
}
