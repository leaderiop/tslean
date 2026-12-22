/** T-P2-138: `Map#get` / `ReadonlyMap#get` over the library's `JsMap.get` (`getM` over number keys). */

interface Rule {
  readonly level: number
}
type Color = "red" | "blue"

export const getStr = (m: ReadonlyMap<string, number>, k: string): number | undefined => m.get(k)
export const getNum = (m: Map<number, string>, k: number): string | undefined => m.get(k)
export const getBool = (m: ReadonlyMap<boolean, number>, k: boolean): number | undefined => m.get(k)
export const getColor = (m: ReadonlyMap<string, number>, k: Color): number | undefined => m.get(k)
export const getLit = (m: ReadonlyMap<string, number>): number | undefined => m.get("k")
export const orZero = (m: ReadonlyMap<string, number>, k: string): number => m.get(k) ?? 0
export const level = (m: ReadonlyMap<string, Rule>, k: string): number | undefined => m.get(k)?.level

/** A stored `undefined` and an absent key are one value. */
export const maybeStr = (m: ReadonlyMap<string, number | undefined>, k: string): number | undefined => m.get(k)
export const maybeNum = (m: ReadonlyMap<number, number | undefined>, k: number): number | undefined => m.get(k)

/** On the value of an optional chain. */
export const chainStr = (o: { readonly m: ReadonlyMap<string, number> } | undefined, k: string): number | undefined => o?.m.get(k)
export const chainNum = (o: { readonly m: ReadonlyMap<number, number> } | undefined, k: number): number | undefined => o?.m.get(k)
export const chainMaybe = (o: { readonly m: ReadonlyMap<string, number | undefined> } | undefined, k: string): number | undefined => o?.m.get(k)

/** The value returned is the stored one, and a builder is read between its writes. */
export const tally = (words: readonly string[]): ReadonlyMap<string, number> => {
  const counts = new Map<string, number>()
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1)
  return counts
}

/** Values that may be `null`: `null` and the absent `undefined` differ, so the call stays an opaque external. */
export const nullable = (m: ReadonlyMap<string, number | null>, k: string): boolean => m.get(k) === undefined
