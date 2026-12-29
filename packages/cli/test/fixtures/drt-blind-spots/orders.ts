export interface Pair { readonly a: number; readonly b: number }
export interface Outer { readonly first: Pair; readonly second: Pair }
/** What the model says of each: the keys of a record are in the order of its type. */
export const firstKey = (p: Pair): string => (p.a === p.b ? "a" : "a")
export const sameText = (p: Pair, q: Pair): boolean => p.a === q.a && p.b === q.b
export const sameInside = (o: Outer): boolean => o.first.a === o.second.a && o.first.b === o.second.b
/** Agrees in every order. */
export const sum = (p: Pair): number => p.a + p.b
export const swap = (p: Pair): Pair => ({ a: p.b, b: p.a })
