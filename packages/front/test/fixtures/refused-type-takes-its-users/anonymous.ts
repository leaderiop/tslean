interface A<T> { readonly b: { readonly a: A<T> | undefined; readonly p: number } | undefined; readonly s: symbol }
export const f = (x: A<number>): number => 1
export const g = (n: number): number => n
