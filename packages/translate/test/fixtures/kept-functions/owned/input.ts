/* `../asked`, but for the question, which the prototype does not decide: a program of its own, as `asked` would refuse it beside it. */
type Groups = Partial<Record<string, readonly number[]>>
export const asked = (xs: readonly number[]): boolean => {
  const fs: (() => Groups)[] = []
  fs.push(() => Object.groupBy(xs, () => "a"))
  const g = fs[0]
  if (g === undefined) return true
  const v: unknown = g()
  return typeof v === "object" && v !== null && Object.hasOwn(v, "toString")
}
