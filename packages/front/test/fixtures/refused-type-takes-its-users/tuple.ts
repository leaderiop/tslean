interface A<T> { readonly b: B<T> | undefined; readonly s: symbol }
interface B<T> { readonly t: readonly [A<T>, number] | undefined }
export const f = (x: A<number>): number => 1
export const g = (n: number): number => n
