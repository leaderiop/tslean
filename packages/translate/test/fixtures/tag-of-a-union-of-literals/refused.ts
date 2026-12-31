/** T-P6-338: the records with several tags that have no conversion into a tagged union. */
type AB = "A" | "B"
type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
type R = { readonly ok: true; readonly v: number } | { readonly ok: false; readonly v: number; readonly w?: string }
/** The value may have a `w` that is no string, and the front end has not looked for it. */
export function gains(b: boolean): boolean { const r: R = { ok: b, v: 1 }; return r.ok }
/** A term inside a list or a record has no place for the failure of a tag that is neither. */
export function listed(k: AB): number { const us: readonly U[] = [{ _tag: k, v: 1 }]; return us.length }
export function inside(k: AB): string { const o: { readonly u: U } = { u: { _tag: k, v: 1 } }; return o.u._tag }
