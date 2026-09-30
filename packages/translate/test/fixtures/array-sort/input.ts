// T-P2-29 probes: `Array#sort` lowers to the TsLean facade (EL-COMP-014 §7).
// Every receiver is a fresh temporary, so the in-place update is the whole
// effect (receiver-mutation.ts). The expected values are computed by running
// this very module in Node (packages/translate/test/array-sort.test.ts).

// Comparator-less, over strings (UTF-16 code-unit order) and numbers
// (`String(x)` keys: [10, 9, 1] sorts to [1, 10, 9]).
export const sortStrs = (xs: readonly string[]): string[] => [...xs].sort()
export const sortNums = (xs: readonly number[]): number[] => [...xs].sort()
export const sortedUnion = (a: readonly string[], b: readonly string[]): string[] => [...new Set([...a, ...b])].sort()

// With a comparator: an arrow, a named module function, a key with ties
// (stability), records, and a receiver made fresh by `slice()`.
export const sortAsc = (xs: readonly number[]): number[] => [...xs].sort((a, b) => a - b)
export const sortDesc = (xs: number[]): number[] => xs.slice().sort((a, b) => b - a)
const byMod3 = (a: number, b: number): number => (a % 3) - (b % 3)
export const sortByMod3 = (xs: readonly number[]): number[] => [...xs].sort(byMod3)
export const sortByLength = (xs: readonly string[]): string[] => [...xs].sort((a, b) => a.length - b.length)
export const sortRecords = (xs: readonly number[]): number[] =>
  xs.map((n) => ({ key: n % 3, n })).sort((a, b) => a.key - b.key).map((r) => r.n)

// A comparator that throws on one element: JavaScript throws when the engine
// compares it, which the specification does not fix; the model fails.
export const sortThrowing = (xs: readonly number[]): number[] =>
  [...xs].sort((a, b) => {
    if (a === 99 || b === 99) throw "cmp"
    return a - b
  })
