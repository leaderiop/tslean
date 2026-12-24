// T-P6-109: string and number literals, with or without `string & {}`, beside one record.
export interface Style {
  readonly date: string
  readonly time?: string
}
export interface OtherStyle {
  readonly date?: string
  readonly time: string
}
declare enum Shade {
  Dark = "dark",
  Light = "light",
}
export type Named = "full" | "long"
export type Format = Named | (string & {}) | Style

// Literals of one kind.
export const texts = (x: Named | Style): boolean => typeof x === "string"
export const oneText = (x: Style | "auto"): boolean => typeof x === "string"
export const numbers = (x: 1 | -1 | Style): number => (typeof x === "number" ? -x : 0)
export const oneNumber = (x: 1 | Style): boolean => typeof x === "number"
// Literals of two kinds.
export const twoKinds = (x: "auto" | "none" | 0 | 1 | Style): boolean => typeof x === "string"
export const withDate = (x: "now" | Date | Style): boolean => x instanceof Date
// With `string & {}`.
export const open = (x: Format): string => (typeof x === "string" ? x : x.date)
export const openAbsent = (x?: Format | null): boolean => typeof x === "string"
export const openRecord = (x: (string & {}) | Style): boolean => typeof x === "string"
export const openNumbers = (x: "auto" | (string & {}) | 0 | 1 | Style): boolean => typeof x === "number"
export const openAndNumber = (x: "auto" | (string & {}) | number): boolean => typeof x === "string"
export const openTexts = (x: Named | (string & {})): number => x.length
export const openAlone = (x: string & {}): number => x.length

// Refused.
/** tempo's `Format`: its two records have no tag. */
export const twoRecords = (x: Named | (string & {}) | Style | OtherStyle): boolean => typeof x === "string"
export const besideArray = (x: Named | string[] | Style): boolean => typeof x === "string"
export const besideEnum = (x: Shade | Style): boolean => typeof x === "string"
export const besideMap = (x: Named | Map<string, number>): boolean => typeof x === "string"
export const besideFunction = (x: Named | (() => number)): boolean => typeof x === "string"
export const textFlows = (x: Named | { readonly length: number }): boolean => typeof x === "string"
export const openFlows = (x: (string & {}) | { readonly length: number }): boolean => typeof x === "string"
export const numberFlows = (x: 1 | 2 | { toFixed(digits?: number): string }): boolean => typeof x === "number"
export const bigints = (x: 1n | 2n | Style): boolean => typeof x === "bigint"
export const noRecord = (x: "auto" | 1 | 2): boolean => typeof x === "string"
export const enumOrOpen = (x: Shade | (string & {})): string => x
export const templateOrOpen = (x: `a${string}` | (string & {})): string => x
export const numberAndEmpty = (x: number & {}): number => x
export const literalTest = (x: Format): boolean => x === "full"
interface Nothing {}
interface Nil {}
export const emptyRecords = (x: "full" | (Nothing & Nil)): boolean => typeof x === "string"
declare const brand: unique symbol
export const besideBrand = (x: "full" | (string & { readonly [brand]: "Id" })): string => x
export const genericMember = <T>(x: string & T): string => x
export const callsGeneric = (s: string): string => genericMember<unknown>(s)
