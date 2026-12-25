// Module constants with no value Lean computes, and their readers.
import { sorted, sortedCount } from "./sorted.ts"
type Bag = Record<string, number>

export function readAt(o: Bag, k: string): number | undefined { return o[k] }

export const A: Bag = { q: 2 }
export const inherited = A["toString"]
export const inheritedCalled = readAt(A, "__proto__")

export const wide: Bag = { k0: 0, k1: 1, k2: 2, k3: 3, k4: 4, k5: 5, k6: 6, k7: 7, k8: 8, k9: 9, k10: 10, k11: 11, k12: 12, k13: 13, k14: 14, k15: 15 }
export const wideRead = wide["k0"]
export const wideReader = (wideRead ?? 0) + 1
export const longKey: Bag = { kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk: 1 }
export const longRead = longKey["kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk"]
export const longPairs = Object.entries(longKey)
export const longPairsLength = longPairs.length + 1

// `sorted` is a pure term, emitted: its value is a merge sort, which Lean does not unfold.
export const sortedLength = sorted.length + 1
export const again = sorted
export const againLength = again.length + 1
export const pureReader = sorted.length
export const readerOfReader = sortedLength + 1
export const readerElsewhere = sortedCount + 1

export const outside = 0.1 + 0.2
export const pair = [outside, 1]
export const pairLength = pair.length + 1
export const both = sorted.length + outside
export const longText = "                                                                                    ".trim()
export const longTextLength = longText.length + 1

// The `size` of an ES `Map` is its count, never the entry of the key "size".
export function nth(xs: readonly number[], m: ReadonlyMap<string, number>): number { return xs[m.size]! + 1 }
export const M = new Map<string, number>([["size", 5], ["b", 2]])
export const sizeIsEntry = M.size === 5 ? 1 : 0.1 + 0.2
export const sizeIndexOut = nth([1, 2], new Map([["size", 0], ["c", 3]]))
export const longKeys = new Map([["kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkka", 1], ["kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkb", 2]])
export const sizeOfLongKeys = longKeys.size + 1
export const longMembers = new Set(["kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkka", "kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkb"])
export const sizeOfLongMembers = longMembers.size + 1
