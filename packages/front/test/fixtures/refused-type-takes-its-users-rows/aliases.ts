interface A<T> { readonly b: B<T> | undefined; readonly s: symbol }
interface B<T> { readonly a: A<T> | undefined }
export interface P { readonly a: A<number> }
export type L = B<number>
export type Ls = readonly L[]
export type Text = string
export type Fn = (x: Text) => number
export type Gen<T> = readonly T[]
export class E1 extends Error {}
export enum Color { Red = "r" }
export type Counts = { readonly [k: string]: number }
