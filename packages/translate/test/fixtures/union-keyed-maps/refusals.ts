// T-P6-186: what stays outside the map model beside a map keyed by a union of string literals. The alias spelling of a
// `Record` over such a union is no map (its fields are the union's members), and an enum with a number member has no type.
export type AB = "a" | "b"
export enum Level { Low = 1, High = 2 }
export type Fields = Record<AB, number>
export function mixedKey(m: ReadonlyMap<"a" | 1, number>): number { return m.size }
export function optionKey(m: ReadonlyMap<AB | undefined, number>): number { return m.size }
export function numericEnum(m: ReadonlyMap<Level, number>): number { return m.size }
export type PairKeyed = ReadonlyMap<AB | undefined, number>
// The get-then-push rewrite takes a key of a primitive type only (T-P6-195): the push into a stored array stays refused.
export function grouped(xs: readonly (readonly [AB, number])[]): Map<AB, number[]> {
  const m = new Map<AB, number[]>()
  for (const x of xs) {
    const k = x[0]
    const held = m.get(k)
    if (held === undefined) m.set(k, [x[1]])
    else held.push(x[1])
  }
  return m
}
