interface A<T> { readonly b: U<T> | undefined; readonly s: symbol }
type U<T> = { readonly k: "x"; readonly a: A<T> | undefined } | { readonly k: "y" }
export const f = (x: A<number>): number => 1
export const g = (n: number): number => n
