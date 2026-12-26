/** Two aliases spell the same members in two orders: the first declares them, and the second changes nothing of it. */
export interface A { readonly k: "a"; readonly n: number }
export interface B { readonly k: "b" }
export type First = A | B
export type Second = B | A
export type Third = B | (A | undefined)
export const first = (x: First): number => (x.k === "a" ? x.n : 0)
export const second = (x: Second): number => first(x)
export const third = (x: Third): number => (x === undefined ? 0 : second(x))
