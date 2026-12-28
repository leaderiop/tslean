interface A<T> { readonly b: B<T> | undefined; readonly g: A<readonly T[]> | undefined }
interface B<T> { readonly a: A<T> | undefined }
export const f = (x: A<number>): number => 1
export const g = (n: number): number => n
