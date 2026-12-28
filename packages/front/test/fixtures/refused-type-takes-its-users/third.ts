interface A<T> { readonly b: B<T> | undefined; readonly c: C<T> | undefined }
interface B<T> { readonly a: A<T> | undefined }
interface C<T> { readonly s: any; readonly t: T }
export const f = (x: A<number>): number => 1
export const g = (n: number): number => n
