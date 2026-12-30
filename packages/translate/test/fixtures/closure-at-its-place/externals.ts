// T-P6-722: a library function that the translator has as an external is handed the name of one that gives closures.
type F = () => number
interface Many { readonly all: readonly F[] }
const later = (n: number): F => () => n
const many = (n: number): readonly F[] => [() => n, () => n + 1]
const sum = (fs: readonly F[]): number => {
  let t = 0
  for (const f of fs) t = t * 10 + f()
  return t
}
const flatMapped = (ns: readonly number[]): Many => ({ all: ns.flatMap(many) })
const from = (ns: readonly number[]): Many => ({ all: Array.from(ns, later) })
export const flatMappedRead = (n: number): number => sum(flatMapped([n, 1]).all)
export const fromRead = (n: number): number => sum(from([n, 4]).all)
