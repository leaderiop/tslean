// Without `noUncheckedIndexedAccess`: the checker types a read as the value, the front end as the value or `undefined`.
type Bag = Record<string, number>

export function bound(o: Bag, k: string): number {
  const v = o[k]
  return v === undefined ? 0 : v + 1
}

export const A: Bag = { q: 2 }
export const called = bound(A, "q")
export const calledAbsent = bound(A, "z")
export const orElse = A["z"] ?? 7
export const isAbsent = A.z === undefined
export const texts: Record<string, string> = { a: "x" }
export const sameText = texts["a"] === "x"
