// T-P2-53 probes: `Array#toSorted` (ECMA-262 §23.1.3.34) lowers to the TsLean
// facade like `sort` (EL-COMP-014 §6.3, §7). `toSorted` copies its receiver, so
// a parameter receiver extracts (no TSL-E313). The expected values are computed
// by running this very module in Node (packages/translate/test/array-to-sorted.test.ts).
import type { Key, Name } from "./alias.ts"
import { Color } from "./alias.ts"

// Comparator-less, over strings (UTF-16 code-unit order) and numbers
// (`String(x)` keys: [10, 9, 1] sorts to [1, 10, 9]).
export const toSortedStrs = (xs: readonly string[]): string[] => xs.toSorted()
export const toSortedNums = (xs: readonly number[]): number[] => xs.toSorted()
// A mutable parameter: `toSorted` never writes its receiver.
export const toSortedMutableParam = (xs: number[]): number[] => xs.toSorted()

// With a comparator: an arrow, a named module function, a key with ties
// (stability), records.
export const toSortedAsc = (xs: readonly number[]): number[] => xs.toSorted((a, b) => a - b)
export const toSortedDesc = (xs: number[]): number[] => xs.toSorted((a, b) => b - a)
const byMod3 = (a: number, b: number): number => (a % 3) - (b % 3)
export const toSortedByMod3 = (xs: readonly number[]): number[] => xs.toSorted(byMod3)
export const toSortedByLength = (xs: readonly string[]): string[] => xs.toSorted((a, b) => a.length - b.length)
export const toSortedRecords = (xs: readonly number[]): number[] =>
  xs.map((n) => ({ key: n % 3, n })).toSorted((a, b) => a.key - b.key).map((r) => r.n)

// A comparator that throws on one element: JavaScript throws when the engine
// compares it, which the specification does not fix; the model fails.
export const toSortedThrowing = (xs: readonly number[]): number[] =>
  xs.toSorted((a, b) => {
    if (a === 99 || b === 99) throw "cmp"
    return a - b
  })

// Element types named in another module (alias.ts): a primitive alias, a
// string-literal union and a string enum reach the comparator-less string row,
// for `toSorted` and for `sort` alike.
export const toSortedNames = (xs: readonly Name[]): Name[] => xs.toSorted()
export const toSortedKeys = (xs: readonly Key[]): Key[] => xs.toSorted()
export const toSortedColors = (xs: readonly Color[]): Color[] => xs.toSorted()
export const sortKeys = (xs: readonly Key[]): Key[] => [...xs].sort()
export const sortColors = (xs: readonly Color[]): Color[] => [...xs].sort()
// The same, declared in this module.
type Local = "y" | "x" | "xy"
export const toSortedLocal = (xs: readonly Local[]): Local[] => xs.toSorted()
// A number-literal union is a number element (the IR's `num`).
export const toSortedDigits = (xs: readonly (1 | 2 | 10)[]): (1 | 2 | 10)[] => xs.toSorted()
