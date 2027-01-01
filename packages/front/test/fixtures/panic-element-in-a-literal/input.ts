// T-P6-269, with `noUncheckedIndexedAccess` off: an element inside a literal, in the forms that ask the checker about the place of the literal, for the
// sweep of contained checker panics.
interface B { readonly v: string | undefined }
type Tagged = { readonly kind: "a"; readonly v: string | undefined } | { readonly kind: "b"; readonly v: string }
export function inARecord(xs: string[]): B { return { v: xs[0] } }
export function inAUnion(xs: string[]): string { const o: Tagged = { kind: "a", v: xs[0] }; return o.v ?? "none" }
export function inATuple(xs: string[]): readonly [string | undefined, number] { return [xs[0], 1] }
export function inAList(xs: string[]): (string | undefined)[] { return [xs[0], "b"] }
export function inAnArm(xs: string[], b: boolean): string | undefined { return b ? xs[0] : "d" }
