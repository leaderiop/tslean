interface Exact { readonly n?: number; readonly m: number }
interface Base { readonly n: number }

/* With `exactOptionalPropertyTypes` off `n?: number` admits a present `undefined`, so its spread has no meaning in the model. */
//@ exact a
//@ exact b
export function merged(a: Base, b: Exact): { readonly n: number; readonly m: number } { return { ...a, ...b } as { readonly n: number; readonly m: number } }
export function read(x: Exact): number { return x.n ?? -1 }
export function same(x: Exact): Exact { return x }
