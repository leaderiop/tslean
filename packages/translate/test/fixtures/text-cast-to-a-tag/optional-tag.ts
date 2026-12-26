/** T-P6-243: the spread of a record whose tag may be absent. No cast, predicate or assertion: the type of the spread is the variant `A` of
 * `U` (`front/src/types/structural.ts#claimantOf` does not ask whether the tag is optional), which the record it copies may not be. */
type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
interface O { readonly _tag?: "A"; readonly v: number }
export const tagOf = (u: U): string => u._tag
export function copied(t: string): string { const o: O = t === "A" ? { _tag: "A", v: 1 } : { v: 1 }; const c: O = { ...o, v: 2 }; return c._tag ?? "none" }
