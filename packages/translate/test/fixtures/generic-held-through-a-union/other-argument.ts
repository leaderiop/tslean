interface A<T> { readonly b: U<string> | undefined; readonly v: T }
type U<T> = { readonly k: "x"; readonly c: A<T> | undefined } | { readonly k: "y" }
export const f = (x: A<number>): number => x.v
