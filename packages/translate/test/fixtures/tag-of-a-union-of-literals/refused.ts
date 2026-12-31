/** T-P6-338: the records with several tags that have no conversion into a tagged union. */
type AB = "A" | "B"
type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
type R = { readonly ok: true; readonly v: number } | { readonly ok: false; readonly v: number; readonly w?: string }
/** The value may have a `w` that is no string, and the front end has not looked for it. */
export function gains(b: boolean): boolean { const r: R = { ok: b, v: 1 }; return r.ok }
/** A term inside a list or a record has no place for the failure of a tag that is neither. */
export function listed(k: AB): number { const us: readonly U[] = [{ _tag: k, v: 1 }]; return us.length }
export function inside(k: AB): string { const o: { readonly u: U } = { u: { _tag: k, v: 1 } }; return o.u._tag }
type OK = { readonly ok: true; readonly v: number } | { readonly ok: false; readonly v: number }
type M = { readonly _tag: "A"; readonly m: "x" } | { readonly _tag: "B"; readonly m: "x" }
/** What only a cast claims: a tag that may be absent, a second constant that is any text, a literal that is the tag of no variant. */
export function absent(r: { readonly ok?: boolean; readonly v: number }): string { const u = r as OK; return u.ok ? "y" : "n" }
export function second(k: AB, s: string): string { const u = { _tag: k, m: s } as M; return u.m }
export function another(k: AB | "Q"): string { const u = { _tag: k, v: 1 } as U; return u._tag }
