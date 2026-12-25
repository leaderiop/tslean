// The same from a module, by `declare global`, for every type whose values the library makes. `isEmpty` is a name Lean's own list and
// string types have.
declare global {
  interface ReadonlySet<T> { readonly extra: number }
  interface ReadonlyMap<K, V> { readonly extra: number }
  interface Array<T> { isEmpty: boolean; second(): T }
  interface ReadonlyArray<T> { readonly isEmpty: boolean }
  interface String { readonly isEmpty: boolean }
  interface Number { readonly twice: number }
  interface Boolean { readonly flipped: boolean }
  interface BigInt { readonly half: number }
  interface Object { readonly own: number }
  interface RegExp { readonly marked: boolean }
  interface Date { readonly mark: number }
  interface RegExpMatchArray { readonly marked: boolean }
  interface QueuingStrategyInit { readonly wide: number }
}

interface Rec { readonly a: number }
type Tagged = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly n: number }
class Pt {
  readonly x: number
  constructor(x: number) { this.x = x }
}

export function readonlySetSize(x: ReadonlySet<string>): boolean { return x.size >= 0 }
export function readonlyMapSize(x: ReadonlyMap<string, number>): boolean { return x.size >= 0 }
export function arrayLength(x: number[]): number { return x.length }
export function arrayCall(x: number[]): string { return x.join() }
export function tupleLength(x: readonly [number, string]): number { return x.length }
export function textLength(x: string): number { return x.length }
export function textOption(x: string | undefined): number | undefined { return x?.length }
export function recordField(x: Rec): number { return x.a }
export function recordOption(x: Rec | undefined): number | undefined { return x?.a }
export function taggedField(x: Tagged): number { return x.n }
export function taggedTag(x: Tagged): string { return x.k }
export function instanceField(x: Pt): number { return x.x }
// A record the library declares and the program adds a field to: every field is the record's.
export function libraryRecord(x: QueuingStrategyInit): number { return x.wide }

export function plainField(x: Record<string, number>): number | undefined { return x.a }

// The model holds a regular expression and a match by what the library alone declares (as a `Date`, EL-COMP-007 realm.7).
export function pattern(x: RegExp): number { return 1 }
export function dateUnion(x: string | Date): number { return 1 }
export function matchCount(x: RegExpMatchArray): number { return x.length }

export function readonlySetExtra(x: ReadonlySet<string>): number { return x.extra }
export function readonlyMapExtra(x: ReadonlyMap<string, number>): number { return x.extra }
export function arrayExtra(x: number[]): boolean { return x.isEmpty }
export function arrayOptionExtra(x: readonly number[] | undefined): boolean { return x?.isEmpty ?? false }
export function tupleExtra(x: readonly [number, string]): boolean { return x.isEmpty }
export function textExtra(x: string): boolean { return x.isEmpty }
export function literalExtra(x: "a"): boolean { return x.isEmpty }
export function numberExtra(x: number): number { return x.twice }
export function booleanExtra(x: boolean): boolean { return x.flipped }
export function bigintExtra(x: bigint): number { return x.half }
export function recordExtra(x: Rec): number { return x.own }
export function recordOptionExtra(x: Rec | undefined): number | undefined { return x?.own }
export function taggedExtra(x: Tagged): number { return x.own }
export function instanceExtra(x: Pt): number { return x.own }
export function plainExtra(x: Record<string, number>): number { return x.own }
