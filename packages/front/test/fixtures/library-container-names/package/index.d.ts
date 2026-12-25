// A package whose own types share a name with a type of the library, and hold what their type arguments do not say (T-P6-206).
// `tag` keeps the type mapper from reading each one, so a call is judged by the type the checker gives.
export interface Len { readonly length: number }
export interface Set<T> { readonly items: Len; readonly tag?: symbol }
export declare function takesSet(x: Set<number>): number
export interface Iterable<T> { readonly length: number; readonly tag?: symbol }
export declare function takesIterable<T>(x: Iterable<T>): number
export interface Promise<T> { readonly now: number; readonly tag?: symbol }
export declare function later<T>(x: T): Promise<T>
export declare function runs<T>(f: () => Promise<T>): number

export declare function takesLibrarySet(x: globalThis.ReadonlySet<Len>): number
export declare function takesLibraryIterable<T>(x: globalThis.Iterable<T>): number
export declare function laterLibrary<T>(x: T): globalThis.Promise<T>
export declare function runsLibrary<T>(f: () => globalThis.Promise<T>): number
