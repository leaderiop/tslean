export interface Pair { readonly a: number; readonly b: number }
export interface Outer { readonly first: Pair; readonly second: Pair }
// What Node runs of `orders.ts`: each shows the order that the caller wrote the keys in.
export const firstKey = (p: Pair): string => Object.keys(p)[0]!
export const sameText = (p: Pair, q: Pair): boolean => JSON.stringify([p.a, p.b]) === JSON.stringify([q.a, q.b]) && Object.keys(p).join() === Object.keys(q).join()
export const sameInside = (o: Outer): boolean => o.first.a === o.second.a && o.first.b === o.second.b && Object.keys(o.first).join() === Object.keys(o.second).join()
/** Agrees in every order. */
export const sum = (p: Pair): number => p.a + p.b
export const swap = (p: Pair): Pair => ({ a: p.b, b: p.a })
