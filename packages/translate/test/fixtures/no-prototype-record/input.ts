/* A group by a union of names is a record without a prototype (T-P6-421): Node answers `false` for each of these. */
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
