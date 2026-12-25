// Calls of functions the program does not contain, each with a type of the program that shares a name with a type of the library
// and holds what its type arguments do not say. `tag` keeps the type mapper from reading it.
interface Len { readonly length: number }

declare namespace Elements { interface Set<T> { readonly items: Len; readonly tag?: symbol } }
declare function takesElements(x: Elements.Set<number>): void
export const elements = (i: { readonly items: readonly number[] }) => takesElements(i)

declare namespace Entries {
  interface Map<K, V> { entries(): IterableIterator<Len>; [Symbol.iterator](): Iterator<readonly number[]> }
}
declare function takesLens(x: Iterable<Len>): void
export const entries = (m: Entries.Map<string, Len>) => takesLens(m)
export const libraryEntries = (m: Map<string, Promise<number>>) => takesLens(m)

declare namespace Target { interface ReadonlyMap<K, V> { readonly forEach: Len; readonly tag?: symbol } }
declare function takesTarget(x: Target.ReadonlyMap<string, number>): void
export const target = (m: ReadonlyMap<string, Promise<number>>) => takesTarget(m)

declare namespace Keyed {
  interface Map<K, V> { readonly [key: string]: Promise<readonly number[]> }
  interface ReadonlyMap<K, V> { readonly [key: string]: PromiseLike<Len> }
}
declare function takesKeyed(x: Keyed.ReadonlyMap<string, number>): void
export const keyed = (m: Keyed.Map<string, number>) => takesKeyed(m)

// An index signature is what the values of the program's `Map` are read from, whatever its type arguments say, and each of them may
// land at any key of the parameter, as for an object type of any other name.
declare namespace Values {
  interface Map<K, V> { readonly [key: string]: Promise<readonly number[]> }
  interface ReadonlyMap<K, V> { readonly [key: string]: unknown; readonly a?: Promise<Len> }
}
declare function takesValues(x: { readonly [key: string]: Promise<Len> }): void
export const values = (m: Values.Map<string, Promise<Len>>) => takesValues(m)
declare function takesProperty(x: Values.ReadonlyMap<string, Promise<Len>>): void
export const property = (m: Values.Map<string, Promise<Len>>) => takesProperty(m)

declare function takesLibraryMap(x: ReadonlyMap<string, Promise<Len>>): void
export const libraryMap = (m: Map<string, Promise<readonly number[]>>) => takesLibraryMap(m)
export const libraryMapSafe = (m: Map<string, Promise<Len>>) => takesLibraryMap(m)
