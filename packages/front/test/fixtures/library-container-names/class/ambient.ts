// A class of a script merges with an interface the library declares alone (T-P6-206): the program makes its values, whose `size`
// is what the program gives it.
declare class ReadonlySet<T> { readonly own: T }
declare class ReadonlyMap<K, V> { readonly own: V }
declare class PromiseLike<T> { readonly own: T }
declare class ReadonlyArray<T> { readonly own: T }
// A value of the program makes no value of the type that shares its name.
declare const Iterable: number
