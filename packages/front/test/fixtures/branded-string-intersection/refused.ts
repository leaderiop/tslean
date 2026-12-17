// T-P6-71: an intersection of a string with anything but a brand keeps TSL-E108.
import * as Effect from "effect/Brand"

declare const tag: unique symbol
const stringKey = "brand"
/** A local interface named and spelled like Effect's: a brand only by its origin, so this one is an ordinary object member. */
interface Brand<K extends string> {
  readonly "~effect/Brand": { readonly [k in K]: K }
}

export const withField = (s: string & { x: number }): string => s
export const withStringKey = (s: string & { readonly brand: "Id" }): string => s
export const withComputedStringKey = (s: string & { readonly [stringKey]: "Id" }): string => s
export const numberBrand = (n: number & Effect.Brand<"Count">): number => n
export const mixedMembers = (s: string & Effect.Brand<"A"> & { x: number }): string => s
export const symbolAndField = (s: string & { readonly [tag]: "Id"; readonly y: number }): string => s
export const callableBrand = (s: string & { (): void; readonly [tag]: "Id" }): string => s
export const constructibleBrand = (s: string & { new (): object; readonly [tag]: "Id" }): string => s
export const indexedBrand = (s: string & { readonly [tag]: "Id"; readonly [key: number]: string }): string => s
export const localBrand = (s: string & Brand<"Id">): string => s
export const emptyObject = (s: string & {}): string => s
export const mappedField = (s: string & { [K in "x"]: number }): string => s
export const brandConstructor = (s: string & Effect.Constructor<string & Effect.Brand<"X">>): string => s
