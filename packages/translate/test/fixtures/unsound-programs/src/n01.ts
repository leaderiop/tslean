// hole 3 inside an optional chain: a `!` that is false
interface L { readonly b: number }
export function chainIndex(o: { readonly a: readonly L[] } | undefined): number | undefined { return o?.a[0]!.b }
export function chainIndexD(): number | undefined { return chainIndex({ a: [] }) }
export function chainIndexTrueD(): number | undefined { return chainIndex({ a: [{ b: 3 }] }) }
export function chainIndexNilD(): number | undefined { return chainIndex(undefined) }
export function chainFind(o: { readonly a: readonly number[] } | undefined): string | undefined { return o?.a.find((x) => x > 5)!.toString() }
export function chainFindD(): string | undefined { return chainFind({ a: [1] }) }
export function chainFindTrueD(): string | undefined { return chainFind({ a: [7] }) }
export function chainField(o: { readonly a: { readonly c: L | undefined } } | undefined): number | undefined { return o?.a.c!.b }
export function chainFieldD(): number | undefined { return chainField({ a: { c: undefined } }) }
export function plainIndex(o: { readonly a: readonly L[] }): number { return o.a[0]!.b }
export function plainIndexD(): number { return plainIndex({ a: [] }) }
