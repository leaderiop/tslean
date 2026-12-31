/** T-P6-328: `Number.parseInt`, `Number.parseFloat` and `Map#has` over the definitions the library already had. */

type Color = "red" | "blue"

/** The same functions as the global ones (ECMA-262 §21.1.2.12, §21.1.2.13). */
export const decimal = (s: string): number => Number.parseInt(s)
export const inRadix = (s: string, radix: number): number => Number.parseInt(s, radix)
export const floating = (s: string): number => Number.parseFloat(s)
export const hexadecimal = (s: string): number => Number.parseInt(s, 16)

export const safe = (x: number): boolean => Number.isSafeInteger(x)

export const hasStr = (m: ReadonlyMap<string, number>, k: string): boolean => m.has(k)
export const hasNum = (m: Map<number, string>, k: number): boolean => m.has(k)
export const hasBool = (m: ReadonlyMap<boolean, number>, k: boolean): boolean => m.has(k)
export const hasColor = (m: ReadonlyMap<Color, number>, k: Color): boolean => m.has(k)

/** A stored `undefined` or `null` is an entry: `has` tells it from an absent key, where `get` does not. */
export const hasMaybe = (m: ReadonlyMap<string, number | undefined>, k: string): boolean => m.has(k)
export const hasNullable = (m: ReadonlyMap<string, number | null>, k: string): boolean => m.has(k)

/** On the value of an optional chain: the `undefined` is the chain's. */
export const chained = (o: { readonly m: ReadonlyMap<string, number> } | undefined, k: string): boolean | undefined => o?.m.has(k)

/** A key that was set is there. */
export const setThenHas = (k: string, v: number): boolean => {
  const m = new Map<string, number>()
  m.set(k, v)
  return m.has(k)
}
export const copiedThenHas = (from: ReadonlyMap<string, number>, k: string, v: number): boolean => {
  const m = new Map(from)
  m.set(k, v)
  return m.has(k)
}

/** Read between the writes of a builder. */
export const firsts = (words: readonly string[]): ReadonlyMap<string, number> => {
  const seen = new Map<string, number>()
  for (const w of words) if (!seen.has(w)) seen.set(w, words.length)
  return seen
}
