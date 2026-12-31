/** T-P6-327: generics that call themselves, called by two modules with a record of one name. In this module the two instances have the same type arguments. */
type Kind<T> = T extends string ? "text" : "other"
export function same<A, B>(a: A, b: B, kind: Kind<A>, n: number): number { return n <= 0 ? 0 : same(a, b, kind, n - 1) }
export function few<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : few(a, b, n - 1) }
export function three<P, A, B>(p: P, a: A, b: B, n: number): number { return n <= 0 ? 0 : three<P, A, string>(p, a, "x", n - 1) }
