/** The classes of `input.ts` used from another module (T-P6-102): `readImported` and `noHolders` name the type, `countShelves`
 * reaches it only through `Shelf`, `countInline` through an anonymous record, `countStored` through a variant of a union and
 * `countMerged` and `countMixed` through a class merged with an interface (the class half of `Mixed` is refused in any run). */
import { Gauge, Holder } from "./input.ts"
import type { Shelf } from "./shelf.ts"

export interface Full {
  readonly _tag: "full"
  readonly held: Holder
}

export interface Empty {
  readonly _tag: "empty"
}

export type Stored = Full | Empty

export interface Merged {
  readonly inner: Holder
}

export class Merged {
  readonly own: number
  constructor(own: number) {
    this.own = own
  }
}

export interface Mixed {
  readonly inside: Holder
}

export class Mixed {
  count = 0
}

export const buildImported = (n: number): number => new Holder(n).n

export const readImported = (holder: Holder): number => holder.n

export const noHolders: readonly Holder[] = []

export const countShelves = (shelves: readonly Shelf[]): number => shelves.length

export const countInline = (boxes: readonly { readonly held: Holder }[]): number => boxes.length

export const countStored = (stored: readonly Stored[]): number => stored.length

export const countMerged = (merged: readonly Merged[]): number => merged.length

export const countMixed = (mixed: readonly Mixed[]): number => mixed.length

export const callImportedTop = (): number => Gauge.top()

export const apartToo = (n: number): number => n * 2
