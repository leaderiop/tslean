interface A<T> { readonly b: B<T> | undefined }
interface B<T> { readonly m: ReadonlyMap<string, A<T>> }
export const f = (x: A<number>): number => 1
export const g = (n: number): number => n
