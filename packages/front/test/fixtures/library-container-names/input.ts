// Types of the module that share a name with a type of the library (T-P6-206): each is the record the module declares.
import type { Map as OtherMap, Record, Set as OtherSet } from "./other.ts"
import type { Names } from "./other.ts"

interface Set<T> { readonly size: number; readonly v: T }
interface Map<K, V> { readonly size: number; readonly k: K; readonly v: V }
interface ReadonlySet<T> { readonly size: number; readonly v: T }
type ReadonlyMap<K, V> = { readonly size: number; readonly k: K; readonly v: V }
interface ReadonlyArray<T> { readonly length: number; readonly v: T }
interface Array<T> { readonly length: number; readonly v: T }
interface Promise<T> { readonly now: T }
interface Iterable<T> { readonly first: T }
interface Date { readonly year: number }
interface RegExp { readonly source: string }
interface RegExpMatchArray { readonly index: number }

export function setSize(x: Set<string>): boolean { return x.size >= 0 }
export function mapSize(x: Map<string, number>): boolean { return x.size >= 0 }
export function readonlySetSize(x: ReadonlySet<string>): boolean { return x.size >= 0 }
export function readonlyMapSize(x: ReadonlyMap<string, number>): boolean { return x.size >= 0 }
export function arrayLength(x: Array<string>): boolean { return x.length >= 0 }
export function readonlyArrayLength(x: ReadonlyArray<string>): boolean { return x.length >= 0 }
export function promiseNow(x: Promise<number>): number { return x.now }
export function iterableFirst(x: Iterable<number>): number { return x.first }
export function dateYear(x: Date): number { return x.year }
export function regExpSource(x: RegExp): string { return x.source }

export function promiseResult(n: number): Promise<number> { return { now: n } }

// A field, an element, an alias, an option, a nested instantiation, a result, a member of a union.
interface Holder { readonly s: Set<string>; readonly m: Map<string, number> }
type SetAlias = Set<string>
type MapAlias = Map<string, number>
export function setField(h: Holder): number { return h.s.size }
export function mapField(h: Holder): number { return h.m.size }
export function setElement(xs: readonly Set<string>[]): number { let n = 0; for (const x of xs) n += x.size; return n }
export function setAlias(x: SetAlias): number { return x.size }
export function mapAlias(x: MapAlias): number { return x.size }
export function setOption(x: Set<string> | undefined): number { return x === undefined ? 0 : x.size }
export function setNested(x: Set<Map<string, number>>): number { return x.v.v }
export function setResult(n: number): Set<number> { return { size: n, v: n } }
export function dateUnion(x: string | Date): number { return typeof x === "string" ? 0 : x.year }
export function matchUnion(x: string | RegExpMatchArray): number { return typeof x === "string" ? 0 : x.index }

// Types of another module.
type OtherAlias = OtherSet<string>
export function otherSet(x: OtherSet<string>): boolean { return x.size >= 0 }
export function otherMap(x: OtherMap<string, number>): boolean { return x.size >= 0 }
export function otherRecord(x: Record<string, number>): string { return x.key }
export function otherAlias(x: OtherAlias): boolean { return x.size >= 0 }
export function otherNested(x: Names.Set<string>): boolean { return x.size >= 0 }

// The library's own, beside them.
export function librarySet(x: globalThis.Set<string>): number { return x.size }
export function libraryMap(x: globalThis.Map<string, Set<number>>): number { return x.size }
export function libraryRecord(x: globalThis.Record<string, number>): number { return x["a"] ?? 0 }
export function libraryArray(x: globalThis.ReadonlyArray<string>): number { return x.length }
export function libraryMutableArray(x: string[]): number { return x.length }
export function libraryDate(x: globalThis.Date): number { return x.getTime() }
export function libraryDateUnion(x: string | globalThis.Date): number { return typeof x === "string" ? 0 : 1 }
export function libraryIterator(x: string[]): IterableIterator<string> { return x.values() }
async function later(n: number): globalThis.Promise<number> { return n }
export function libraryPromise(n: number): globalThis.Promise<number> { return later(n) }
// The empty list an async function returns is of the type its result declares, beside the library's promises of it alone.
export async function returned(): globalThis.Promise<number[]> { return [] }
export async function satisfied(): globalThis.Promise<number[]> { return [] satisfies number[] | globalThis.Promise<number[]> }
// A member-less type is opaque, whoever declares it.
interface Handle<T> {}
export function handled(x: Handle<string>): number { return 1 }
