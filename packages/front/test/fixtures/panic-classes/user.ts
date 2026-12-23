/** The classes of `input.ts` used from another module (T-P6-102): `readImported`, `noHolders` and `Shelf` name the type alone,
 * `readShelf` reaches it through `Shelf`, and `readInline` through an anonymous record. */
import { Gauge, Holder } from "./input.ts"

export interface Shelf {
  readonly first: Holder
}

export const buildImported = (n: number): number => new Holder(n).n

export const readImported = (holder: Holder): number => holder.n

export const readShelf = (shelf: Shelf): number => shelf.first.n

export const readInline = (box: { readonly held: Holder }): number => box.held.n

export const noHolders: readonly Holder[] = []

export const callImportedTop = (): number => Gauge.top()

export const apartToo = (n: number): number => n * 2
