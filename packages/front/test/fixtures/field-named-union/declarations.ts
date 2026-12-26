/** Fields named as an interface, an enum, a class and an alias of a record. */
export interface Face { readonly z: number }
export enum Kind { One = "one", Two = "two" }
export class Counter {
  readonly count: number
  constructor(count: number) {
    this.count = count
  }
}
export type Plain = { readonly w: string }
export type Named = {
  readonly Face: { readonly k: "p" } | { readonly k: "q" }
  readonly Kind: { readonly k: "p"; readonly m: number } | { readonly k: "q" }
  readonly Counter: { readonly k: "p"; readonly t: string } | { readonly k: "q" }
  readonly Plain: { readonly k: "p"; readonly b: boolean } | { readonly k: "q" }
}
export const face = (x: Face): number => x.z
export const kind = (x: Kind): string => x
export const counter = (x: Counter): number => x.count
export const plain = (x: Plain): string => x.w
export const named = (x: Named): boolean => x.Face.k === "p" && x.Kind.k === "p" && x.Counter.k === "p" && x.Plain.k === "p"
