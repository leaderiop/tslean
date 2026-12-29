// T-P6-642: `flat()` keeps an element that is no list, and takes apart one that is.
export interface Point { readonly x: number; readonly length: number }
export type Name = string
export type Row = readonly number[]
export type Shape = { readonly kind: "dot"; readonly at: number } | { readonly kind: "none" }
export interface Holder { readonly xs?: readonly number[] | undefined }

export const numbers = (): number[] => [1, 2.5, -3].flat()
export const texts = (): readonly string[] => ["a", ""].flat()
export const literals = (): ("a" | "b")[] => { const xs: ("a" | "b")[] = ["b", "a"]; return xs.flat() }
export const booleans = (): boolean[] => [true, false].flat()
export const aliased = (): Name[] => { const xs: Name[] = ["n"]; return xs.flat() }
export const records = (): readonly Point[] => { const xs: readonly Point[] = [{ x: 1, length: 2 }, { x: 3, length: 0 }]; return xs.flat() }
export const unions = (): readonly Shape[] => { const xs: readonly Shape[] = [{ kind: "none" }, { kind: "dot", at: 1 }]; return xs.flat() }
export const primitives = (): (string | number)[] => { const xs: (string | number)[] = [1, "a"]; return xs.flat() }
export const options = (): (number | undefined)[] => { const xs: (number | undefined)[] = [1, undefined]; return xs.flat() }
export const maps = (): number => { const xs: readonly ReadonlyMap<string, number>[] = [new Map([["a", 1]]), new Map<string, number>()]; return xs.flat().length }
export const dates = (): number => { const xs: readonly Date[] = [new Date(5)]; return xs.flat().length }
const inc = (n: number): number => n + 1
export const functions = (): number => { const xs: readonly ((n: number) => number)[] = [inc, inc]; return xs.flat().length }
export const noElement = (): number => { const xs: number[] = []; return xs.flat().length }
export const optional = (): number[] | undefined => { const o: Holder = { xs: [4, 5] }; return o.xs?.flat() }
export const absent = (): number[] | undefined => { const o: Holder = {}; return o.xs?.flat() }
export const constant = [1, 2].flat()
export const read = (): number => constant.length
export const chained = (): number[] => [3, 1, 2].filter((n) => n > 1).flat().map((n) => n + 1)
export const twice = (): number[] => { const rows: Row[] = [[1], [2, 3]]; return rows.flat().flat() }

export const rows = (): number[] => { const xs: Row[] = [[1], [], [2, 3]]; return xs.flat() }
export const deep = (): readonly Row[] => { const xs: readonly (readonly Row[])[] = [[[1], [2]], [[3]]]; return xs.flat() }
