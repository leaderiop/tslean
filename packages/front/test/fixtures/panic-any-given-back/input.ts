// T-P6-487: a callback that gives back a type with an `any` somewhere in it, where the place of the call decides another. A read of the
// checker that is lost on the way to the `any` must never accept the call: each of the first eight is refused, whatever read is lost.
type Nums = readonly number[]
function member<T>(t: T): { readonly a: T } | null { return { a: t } }
export function inUnion(v: unknown): readonly { readonly m: { readonly a: unknown } | null; readonly k: Nums }[] { return Array.isArray(v) ? v.map((x) => ({ m: member(x), k: [] })) : [] }
function part<T>(t: T): { readonly a: T } & { readonly b: number } { return { a: t, b: 1 } }
export function inIntersection(v: unknown): readonly { readonly m: { readonly a: unknown; readonly b: number }; readonly k: Nums }[] { return Array.isArray(v) ? v.map((x) => ({ m: part(x), k: [] })) : [] }
function keyed<T>(t: T): ReadonlyMap<string, T> { return new Map([["a", t]]) }
export function inArgument(v: unknown): readonly { readonly m: ReadonlyMap<string, unknown>; readonly k: Nums }[] { return Array.isArray(v) ? v.map((x) => ({ m: keyed(x), k: [] })) : [] }
function values<T>(t: T): { readonly [key: string]: T } { return { a: t } }
export function inValues(v: unknown): readonly { readonly m: { readonly [key: string]: unknown }; readonly k: Nums }[] { return Array.isArray(v) ? v.map((x) => ({ m: values(x), k: [] })) : [] }
export function inResult(v: unknown): readonly { readonly g: () => unknown; readonly k: Nums }[] { return Array.isArray(v) ? v.map((x) => ({ g: () => x, k: [] })) : [] }
function taker<T>(_: T): (a: T) => number { return () => 1 }
export function inParameter(v: unknown): readonly { readonly m: (a: unknown) => number; readonly k: Nums }[] { return Array.isArray(v) ? v.map((x) => ({ m: taker(x), k: [] })) : [] }
class Meth { readonly n: number = 1; go(a: any): number { return 1 } }
export function inMethod(v: readonly { readonly o: unknown; readonly e: Meth }[]): readonly { readonly m: unknown; readonly e: Meth; readonly k: Nums }[] { return v.map((q) => ({ m: q.o, e: q.e, k: [] })) }
export function inList(v: unknown): readonly (readonly unknown[])[] { return Array.isArray(v) ? v.map((x) => [x]) : [] }
// Without an `any`, and accepted.
export function typed(v: unknown): readonly { readonly x: string; readonly k: Nums }[] { return Array.isArray(v) ? v.map((x: string) => ({ x, k: [] })) : [] }
