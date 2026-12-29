// T-P6-642: an element may be a list, and the type does not say which.
export interface Long { readonly length: number }
export interface Loose { readonly a?: number }
export type AtZero = { readonly 0: "a"; readonly n: number } | { readonly 0: "b" }
export const long = (xs: readonly Long[]): number => xs.flat().length
export const loose = (xs: readonly Loose[]): number => xs.flat().length
export const atZero = (xs: readonly AtZero[]): number => xs.flat().length
export const optionalRows = (xs: readonly (readonly number[] | undefined)[]): number => xs.flat().length
export const textOrTexts = (xs: readonly (string | string[])[]): number => xs.flat().length
export const optionalPairs = (xs: readonly (readonly [number, number] | undefined)[]): number => xs.flat().length
export const unknownType = (xs: readonly RegExp[]): number => xs.flat().length
export const afterChain = (o: { readonly xs?: readonly Long[] | undefined }): number | undefined => o.xs?.flat().length
