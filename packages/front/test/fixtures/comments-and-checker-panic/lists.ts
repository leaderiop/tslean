/** An empty list beside an array, and beside what is no array (T-P6-326). */
export function counted(s: string): number { return (s.match(/a/g) ?? []).length }
export function byOr(s: string): number { return (s.match(/a/g) || []).length }
export function nullable(x: RegExpMatchArray | null): number { return (x ?? []).length }
export function parenthesized(s: string): number { return ((s.match(/a/g)) ?? ([])).length }
export function neverList(s: string): readonly string[] { return s.match(/a/g) ?? [] }
export function written(x: number[] | []): number { return x.length }
export function writtenNever(x: never[] | number[]): number { return x.length }
export function optional(x: readonly number[] | [] | undefined): number { return x === undefined ? -1 : x.length }
export function besideText(x: string | string[] | []): number { return x.length }

export function onlyEmpty(x: []): number { return x.length }
export function returned(): [] { return [] }
export function besideTuple(x: [string] | null): number { return (x ?? []).length }
export function besideRecord(x: { a: number } | []): boolean { return x === undefined }
export function besideTwoArrays(x: number[] | string[] | []): number { return x.length }
interface List extends Array<string> { extra?: number }
export function besideSubclass(x: List | []): number { return x.length }
export function twoEmpty(x: never[] | []): number { return x.length }
export function besidePair(x: [number, number] | number[]): number { return x.length }
export function besideRefused(x: { inner: { orphan: number }; none: [] }[] | []): number { return x.length }
