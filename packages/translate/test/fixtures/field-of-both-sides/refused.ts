// T-P6-347: what stays refused (TSL-E305): some way through the literal leaves the field to the value spread first.
interface N { readonly n: number }
interface P { readonly ok: boolean }
interface Q { readonly ok?: boolean }
interface R { readonly n: number; readonly ok?: boolean }
export function oneSide(o: N, x: boolean): R { return { ...o, ...(x ? { ok: x } : {}) } }
export function behindATest(o: N, x: boolean): R { return { ...o, ...(x && { ok: x }) } }
export function optionalField(o: N, x: boolean): R { const q: Q = x ? { ok: true } : {}; return { ...o, ...q } }
export function optionalSide(o: N, x: boolean): R { const q: Q = x ? { ok: true } : {}; return { ...o, ...(x ? q : { ok: false }) } }
/** The first spread is admitted; the later value is any `P`, whose own excess keys would replace what is before it. */
export function parameter(o: N, p: P): R { return { ...o, ...p } }
interface M { readonly message: string }
/** An instance of an error class holds `message` where a spread does not copy it. */
export function message(o: N, x: boolean): N & M { const m: M = { message: x ? "a" : "b" }; return { ...o, ...m } }
/** An optional field of the later value, which the first one may have as an excess key. */
interface O { readonly ok: boolean; readonly m?: string }
export function otherField(o: N, x: boolean): N & O { const p: O = { ok: x }; return { ...o, ...p } }
/** A cast claims the field of a value that does not have it. */
export function claimed(o: N): R { const q: Q = {}; const p = q as P; return { ...o, ...p } }
