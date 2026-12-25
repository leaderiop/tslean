// T-P6-204, with `noUncheckedIndexedAccess` off: an element that is no `unknown` value may be absent, which its type does not say.

function box(b: { readonly v: unknown }): string { return typeof b.v }
export function other(xs: string[]): string { return box({ v: xs[0] }) }
