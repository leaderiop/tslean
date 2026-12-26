/** T-P6-253: a read whose claimed type has no shape, and that has no one declared type to keep: refused, as before. */
interface Truth { readonly toBool: boolean }
const isAnyText = (_x: unknown): _x is string & Truth => true
const isText = (x: string | undefined): x is string & Truth => x !== ""
type V = { readonly k: "a"; readonly f: string | undefined } | { readonly k: "b"; readonly f: string }
export function unknownItem(xs: readonly unknown[]): string { return isAnyText(xs[0]) ? xs[0] : "" }
export function unknownBang(x: unknown): string { return isAnyText(x) ? x! : "" }
export function variants(o: V): number { return isText(o.f) ? o.f.length : 0 }
export function keys(a: string | undefined, k: "a" | "b"): number { const o: { readonly a: string | undefined; readonly b: string } = { a, b: "xy" }; return isText(o[k]) ? o[k].length : 0 }
// The option of an option has no emission, whatever the claim leaves out of it.
function orElse<T>(e: T | undefined, d: T): T { return e !== undefined ? e : d }
export function nested(e: string | undefined): string | undefined { return orElse<string | undefined>(e, "d") }
// Both nils of a member read through a chain.
const isTextOrNil = (x: string | null | undefined): x is (string & Truth) | null | undefined => x === undefined || x === null || x.length !== 0
export function chainedNull(t: readonly [string | null, number] | undefined): string | null | undefined { return isTextOrNil(t?.[0]) ? t?.[0] : "" }
