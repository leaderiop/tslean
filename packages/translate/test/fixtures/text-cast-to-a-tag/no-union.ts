/** T-P6-243: the record `A` of no union, with the forms of `input.ts`. Its Lean record holds the tag, so nothing answers with the literal, and
 * the value is Node's whatever is claimed. A union of the program that has a variant `_tag: "A"` changes that: the record is made as one. */
type A = { readonly _tag: "A"; readonly v: number }
type Ok = { readonly ok: true; readonly v: number }
interface OfText { of(t: string): string }
const isTagA = (t: string): t is "A" => t.length === 1
const tagOf = (a: A): string => a._tag
const taken = (t: "A"): string => tagOf({ _tag: t, v: 1 })
export function inPlace(t: string): string { const a: A = { _tag: t as "A", v: 1 }; return a._tag }
export function claimed(t: string): string { if (isTagA(t)) { const a: A = { _tag: t, v: 1 }; return tagOf(a) } return "no" }
export function bivariant(t: string): string { const f: OfText["of"] = taken; return f(t) }
export function spread(t: string): string { const a: A = { _tag: "A", v: 2 }; const b: A = { ...a, _tag: t as "A" }; return b._tag }
export function bool(t: string): string { const r: Ok = { ok: (t === "A") as true, v: 1 }; return String(r.ok) }
