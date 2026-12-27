import { Effect } from "effect"
/* A group by a union of names is a record without a prototype (T-P6-423): Node answers `false` for each of these. */
const strIn = (v: unknown): boolean => typeof v === "object" && v !== null && "toString" in v
const age = (x: number): "old" | "new" => (x > 60 ? "old" : "new")

export const toUnknown = (xs: readonly number[]): boolean => {
  const g = Object.groupBy(xs, age)
  return strIn(g)
}
export const toDictionary = (xs: readonly number[]): boolean => {
  const g = Object.groupBy(xs, age)
  const d: Readonly<Record<string, readonly number[] | undefined>> = g
  return strIn(d)
}
/** Read as the record it is. */
export const read = (xs: readonly number[]): number => {
  const g = Object.groupBy(xs, age)
  return g.old?.length ?? 0
}

/* A record from outside, read by key as a dictionary (T-P6-432): its prototype can have the key. */
type Counts = Readonly<Record<string, number>>
export const asDictionary = (r: { readonly k: number }): number => {
  const d: Counts = r
  return d["x"] ?? 0
}
export const throughEffect = (r: { readonly k: number }): Effect.Effect<number> => Effect.map(Effect.succeed(r), (d: Counts) => d["x"] ?? 0)
