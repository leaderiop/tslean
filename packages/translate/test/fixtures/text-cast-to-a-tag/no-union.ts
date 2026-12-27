/** T-P6-243: the record `A` of no union, with the forms of `input.ts`. Its type says the tag, so the
 * value given for it is compared as for a variant, whatever unions the program has. */
type A = { readonly _tag: "A"; readonly alone: number }
type Ok = { readonly ok: true; readonly alone: number }
interface OfText { of(t: string): string }
const isTagA = (t: string): t is "A" => t.length === 1
const tagOf = (a: A): string => a._tag
const taken = (t: "A"): string => tagOf({ _tag: t, alone: 1 })
export function inPlace(t: string): string { const a: A = { _tag: t as "A", alone: 1 }; return a._tag }
export function claimed(t: string): string { if (isTagA(t)) { const a: A = { _tag: t, alone: 1 }; return tagOf(a) } return "no" }
export function bivariant(t: string): string { const f: OfText["of"] = taken; return f(t) }
export function spread(t: string): string { const a: A = { _tag: "A", alone: 2 }; const b: A = { ...a, _tag: t as "A" }; return b._tag }
export function bool(t: string): string { const r: Ok = { ok: (t === "A") as true, alone: 1 }; return String(r.ok) }
