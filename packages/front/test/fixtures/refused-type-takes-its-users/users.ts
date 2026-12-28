export interface A<T> { readonly b: B<T> | undefined; readonly s: symbol }
export interface B<T> { readonly a: A<T> | undefined }
export const f = (x: A<number>): number => 1
export interface P { readonly a: A<number> }
export interface Q { readonly h: B<number> }
export const direct = (x: B<number>): number => 1
export const caller = (x: B<number>): number => direct(x)
export const none: Q | undefined = undefined
export const inside = (): number => {
  const b: B<number> = { a: undefined }
  return b.a === undefined ? 1 : 2
}
export const g = (n: number): number => n
