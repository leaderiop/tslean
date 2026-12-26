// T-P6-204, with `noUncheckedIndexedAccess` off: an element that is no `unknown` value may be absent, which its type
// does not say, nor that of the literal that holds it. At an `unknown` place it is accepted (T-P6-217).

function box(b: { readonly v: unknown }): string { return typeof b.v }
export function other(xs: string[]): string { const o = { v: xs[0] }; return box(o) }
