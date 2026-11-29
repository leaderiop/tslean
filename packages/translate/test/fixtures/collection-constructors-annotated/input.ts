// T-BLT-25 (C03.25): the empty constructors `new Map<K, V>()` and `new Set<T>()`, alone and under the copy constructor,
// as the receiver of a member read: nothing around the call names the map's value type, so the emitted term carries
// the Lean type the call's result type names (`(TsLean.JsMap.empty : TsLean.JsMap V)`).
export const emptySize = (): number => new Map<string, number>().size
export const copyEmptySize = (): number => new Map(new Map<string, boolean>()).size
export const setEmptySize = (): number => new Set<string>().size
export const setCopyEmptySize = (): number => new Set(new Set<number>()).size

// C03.24: a Set of a literal union is the one modelled collection keyed by one (its elements are strings).
export type Dir = "up" | "down"
export const literalSetSize = (xs: Dir[]): number => new Set(xs).size
