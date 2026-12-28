interface A<T> { readonly b: U<T> | undefined; readonly v: T }
type U<T> = { readonly k: "x"; readonly c: A<T> | undefined } | { readonly k: "y" }
export const f = (x: U<number>): number => 1
