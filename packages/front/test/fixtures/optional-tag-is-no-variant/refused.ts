/** T-P6-337: a record whose tag may be absent, cast to a union it is of no variant of: there is no constructor to choose. */
type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
interface O { readonly _tag?: "A"; readonly v: number }
const tagOf = (u: U): string => u._tag
export function castHeld(t: string): string { const o: O = { v: t.length }; const u = o as U; return u._tag ?? "none" }
export function castPassed(t: string): string { const o: O = { v: t.length }; return tagOf(o as U) ?? "none" }
/** The same with the tag, for control: the variant is chosen by it. */
interface R { readonly _tag: "A"; readonly v: number; readonly w: number }
export function castTagged(t: string): string { const r: R = { _tag: "A", v: t.length, w: 1 }; return tagOf(r as U) }
/** A record told apart by another field has that field's tag, not one in `_tag`, which is any text. */
type K = { readonly kind: "A"; readonly _tag: string; readonly v: number } | { readonly kind: "C"; readonly v: number }
type KA = Extract<K, { readonly kind: "A" }>
export const kindOf = (k: K): string => k.kind
export function castOther(t: string): string { const k: KA = { kind: "A", _tag: t, v: 1 }; return tagOf(k as U) }
