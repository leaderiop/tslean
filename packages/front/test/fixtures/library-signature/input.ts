// T-P6-544: calls of library functions that an overload of the program types, and calls of the same functions that it does not; values
// whose elements an added iterator types.
declare global {
  interface ReadonlyMap<K, V> {
    get(key: K): V
  }
  interface Math {
    trunc(x: number, digits?: number): string
    round(x: number, digits?: number): string
  }
  interface ReadonlyArray<T> {
    [Symbol.iterator](): ArrayIterator<string>
  }
}

export const read = (m: ReadonlyMap<string, number>): number => m.get("x")
export const has = (m: ReadonlyMap<string, number>): boolean => m.has("x")
export const rounded = (n: number, k: "round" | "trunc"): string => Math[k](n)
export const bounded = (n: number, k: "ceil" | "floor"): number => Math[k](n)
export const text = (n: number): string => String(n)
export const list = (s: readonly number[]): readonly string[] => Array.from(s)
export const bound = <T extends readonly number[]>(s: T): readonly string[] => Array.from(s)
export const usesBound = (s: readonly number[]): readonly string[] => bound(s)
export const letters = (s: "ab" | "c"): readonly string[] => [...s]
