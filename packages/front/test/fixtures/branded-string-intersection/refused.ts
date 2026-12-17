// T-P6-71: an intersection of a string with anything but a brand keeps TSL-E108.
import * as Brand from "effect/Brand"

declare const tag: unique symbol
/** A local interface spelled like Effect's: a brand only by its origin, so this one is an ordinary object member. */
interface LocalBrand<K extends string> {
  readonly "~effect/Brand": { readonly [k in K]: K }
}

export const withField = (s: string & { x: number }): string => s
export const withStringKey = (s: string & { readonly brand: "Id" }): string => s
export const numberBrand = (n: number & Brand.Brand<"Count">): number => n
export const mixedMembers = (s: string & Brand.Brand<"A"> & { x: number }): string => s
export const symbolAndField = (s: string & { readonly [tag]: "Id"; readonly y: number }): string => s
export const callableBrand = (s: string & { (): void; readonly [tag]: "Id" }): string => s
export const indexedBrand = (s: string & { readonly [tag]: "Id"; readonly [key: number]: string }): string => s
export const localBrand = (s: string & LocalBrand<"Id">): string => s
